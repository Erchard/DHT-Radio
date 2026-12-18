use futures::StreamExt;
use libp2p::{
    gossipsub, identify, identity, kad,
    multiaddr::Protocol,
    swarm::{NetworkBehaviour, SwarmEvent},
    PeerId,
};
use std::{
    collections::hash_map::DefaultHasher,
    env,
    fs,
    hash::{Hash, Hasher},
    path::PathBuf,
    time::Duration,
};

#[derive(NetworkBehaviour)]
struct BootstrapBehaviour {
    kad: kad::Behaviour<kad::store::MemoryStore>,
    gossipsub: gossipsub::Behaviour,
    identify: identify::Behaviour,
}

fn identity_path() -> PathBuf {
    env::var("DHT_IDENTITY_PATH")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("data/identity.key"))
}

fn load_or_create_identity(path: &PathBuf) -> identity::Keypair {
    if let Ok(bytes) = fs::read(path) {
        if let Ok(kp) = identity::Keypair::from_protobuf_encoding(&bytes) {
            return kp;
        }
        eprintln!("[dht-bootstrap] identity file unreadable, regenerating: {}", path.display());
    }
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let kp = identity::Keypair::generate_ed25519();
    if let Ok(bytes) = kp.to_protobuf_encoding() {
        if let Err(err) = fs::write(path, bytes) {
            eprintln!("[dht-bootstrap] failed to persist identity: {err}");
        } else {
            eprintln!("[dht-bootstrap] wrote new identity: {}", path.display());
        }
    }
    kp
}

fn public_host() -> String {
    env::var("DHT_PUBLIC_HOST").unwrap_or_else(|_| "axygate.com".into())
}

fn listen_port() -> u16 {
    env::var("DHT_LISTEN_PORT")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(4001)
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let keypair = load_or_create_identity(&identity_path());
    let local_peer_id = PeerId::from(keypair.public());
    let port = listen_port();
    let host = public_host();

    let mut swarm = libp2p::SwarmBuilder::with_existing_identity(keypair)
        .with_tokio()
        .with_tcp(
            libp2p::tcp::Config::default(),
            libp2p::noise::Config::new,
            libp2p::yamux::Config::default,
        )?
        .with_quic()
        .with_dns()?
        .with_behaviour(|key| {
            let peer_id = PeerId::from(key.public());
            let store = kad::store::MemoryStore::new(peer_id);
            let mut kad_cfg = kad::Config::default();
            kad_cfg.set_query_timeout(Duration::from_secs(60));
            let mut kad = kad::Behaviour::with_config(peer_id, store, kad_cfg);
            kad.set_mode(Some(kad::Mode::Server));

            let message_id_fn = |message: &gossipsub::Message| {
                let mut s = DefaultHasher::new();
                message.data.hash(&mut s);
                message.source.hash(&mut s);
                gossipsub::MessageId::from(s.finish().to_string())
            };
            let gossipsub_cfg = gossipsub::ConfigBuilder::default()
                .heartbeat_interval(Duration::from_secs(2))
                .validation_mode(gossipsub::ValidationMode::Permissive)
                .message_id_fn(message_id_fn)
                .build()
                .expect("gossipsub config");
            let mut gossipsub = gossipsub::Behaviour::new(
                gossipsub::MessageAuthenticity::Signed(key.clone()),
                gossipsub_cfg,
            )
            .expect("gossipsub");

            let beacon_topic = gossipsub::IdentTopic::new("axycode-dht-beacons-v1");
            let signal_topic = gossipsub::IdentTopic::new("axycode-dht-webrtc-sig-v1");
            let _ = gossipsub.subscribe(&beacon_topic);
            let _ = gossipsub.subscribe(&signal_topic);

            let identify = identify::Behaviour::new(identify::Config::new(
                "/axycode-dht/1.0.0".to_string(),
                key.public(),
            ));

            Ok(BootstrapBehaviour {
                kad,
                gossipsub,
                identify,
            })
        })?
        .with_swarm_config(|c| c.with_idle_connection_timeout(Duration::from_secs(300)))
        .build();

    swarm.listen_on(format!("/ip4/0.0.0.0/tcp/{port}").parse()?)?;
    swarm.listen_on(format!("/ip4/0.0.0.0/udp/{port}/quic-v1").parse()?)?;

    println!("[dht-bootstrap] peer_id={local_peer_id}");
    println!(
        "[dht-bootstrap] advertise tcp=/ip4/{host}/tcp/{port}/p2p/{local_peer_id}"
    );
    println!(
        "[dht-bootstrap] advertise quic=/ip4/{host}/udp/{port}/quic-v1/p2p/{local_peer_id}"
    );

    loop {
        match swarm.select_next_some().await {
            SwarmEvent::NewListenAddr { address, .. } => {
                println!("[dht-bootstrap] listening on {address}");
            }
            SwarmEvent::ConnectionEstablished { peer_id, endpoint, .. } => {
                println!("[dht-bootstrap] connected peer={peer_id}");
                let addr = match endpoint {
                    libp2p::core::ConnectedPoint::Dialer { address, .. } => address,
                    libp2p::core::ConnectedPoint::Listener { send_back_addr, .. } => {
                        send_back_addr
                    }
                };
                swarm.behaviour_mut().kad.add_address(&peer_id, addr);
                swarm.behaviour_mut().gossipsub.add_explicit_peer(&peer_id);
            }
            SwarmEvent::Behaviour(BootstrapBehaviourEvent::Identify(
                identify::Event::Received { peer_id, info, .. },
            )) => {
                for addr in info.listen_addrs {
                    if addr.iter().any(|p| matches!(p, Protocol::Ip4(ip) if !ip.is_loopback()))
                        || addr.iter().any(|p| matches!(p, Protocol::Ip6(ip) if !ip.is_loopback()))
                    {
                        swarm.behaviour_mut().kad.add_address(&peer_id, addr.clone());
                        swarm.behaviour_mut().gossipsub.add_explicit_peer(&peer_id);
                    }
                }
            }
            SwarmEvent::Behaviour(BootstrapBehaviourEvent::Kad(ev)) => {
                if let kad::Event::RoutingUpdated { peer, .. } = ev {
                    println!("[dht-bootstrap] kad routing updated peer={peer}");
                }
            }
            SwarmEvent::OutgoingConnectionError { peer_id, error, .. } => {
                eprintln!("[dht-bootstrap] dial error peer={peer_id:?}: {error}");
            }
            SwarmEvent::IncomingConnectionError { error, .. } => {
                eprintln!("[dht-bootstrap] incoming error: {error}");
            }
            _ => {}
        }
    }
}
