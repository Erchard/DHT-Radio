use futures::StreamExt;
use libp2p::{
    gossipsub, identify, kad, mdns, noise,
    swarm::{NetworkBehaviour, SwarmEvent},
    tcp, yamux, Multiaddr, PeerId,
};
use serde::{Deserialize, Serialize};
use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::sync::mpsc;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RadioBeacon {
    pub peer_id: String,
    pub callsign: String,
    pub band_id: String,
    pub freq_khz: f64,
    pub mode: String,
    pub transmitting: bool,
    pub ts_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WebRtcSignalMsg {
    pub from_peer: String,
    pub to_peer: String,
    pub kind: String,
    pub payload: String,
}

#[derive(Debug)]
pub enum DhtCommand {
    BroadcastBeacon(RadioBeacon),
    SendSignal(WebRtcSignalMsg),
    DialPeer(String),
}

#[derive(NetworkBehaviour)]
struct RadioBehaviour {
    kad: kad::Behaviour<kad::store::MemoryStore>,
    mdns: mdns::tokio::Behaviour,
    gossipsub: gossipsub::Behaviour,
    identify: identify::Behaviour,
}

pub async fn run_dht_node(
    app: AppHandle,
    mut cmd_rx: mpsc::Receiver<DhtCommand>,
    bootstrap_peers: Vec<String>,
) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let mut swarm = libp2p::SwarmBuilder::with_new_identity()
        .with_tokio()
        .with_tcp(
            tcp::Config::default(),
            noise::Config::new,
            yamux::Config::default,
        )?
        .with_quic()
        .with_dns()?
        .with_behaviour(|key| {
            let local_peer_id = PeerId::from(key.public());
            let store = kad::store::MemoryStore::new(local_peer_id);
            let mut kad_cfg = kad::Config::default();
            kad_cfg.set_query_timeout(Duration::from_secs(30));
            let kad = kad::Behaviour::with_config(local_peer_id, store, kad_cfg);

            let mdns = mdns::tokio::Behaviour::new(mdns::Config::default(), local_peer_id)?;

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
                .build()?;

            let gossipsub = gossipsub::Behaviour::new(
                gossipsub::MessageAuthenticity::Signed(key.clone()),
                gossipsub_cfg,
            )?;

            let identify = identify::Behaviour::new(identify::Config::new(
                "/axycode-dht/1.0.0".to_string(),
                key.public(),
            ));

            Ok(RadioBehaviour {
                kad,
                mdns,
                gossipsub,
                identify,
            })
        })?
        .with_swarm_config(|c| c.with_idle_connection_timeout(Duration::from_secs(60)))
        .build();

    swarm.listen_on("/ip4/0.0.0.0/udp/0/quic-v1".parse()?)?;
    swarm.listen_on("/ip4/0.0.0.0/tcp/0".parse()?)?;

    let beacon_topic = gossipsub::IdentTopic::new("axycode-dht-beacons-v1");
    let signal_topic = gossipsub::IdentTopic::new("axycode-dht-webrtc-sig-v1");
    swarm.behaviour_mut().gossipsub.subscribe(&beacon_topic)?;
    swarm.behaviour_mut().gossipsub.subscribe(&signal_topic)?;

    for addr_str in bootstrap_peers {
        if let Ok(addr) = addr_str.parse::<Multiaddr>() {
            let _ = swarm.dial(addr);
        }
    }

    let local_peer = swarm.local_peer_id().to_string();
    let _ = app.emit("dht:ready", local_peer);

    loop {
        tokio::select! {
            Some(cmd) = cmd_rx.recv() => {
                match cmd {
                    DhtCommand::BroadcastBeacon(beacon) => {
                        if let Ok(bytes) = serde_json::to_vec(&beacon) {
                            let _ = swarm.behaviour_mut().gossipsub.publish(beacon_topic.clone(), bytes);
                        }
                        let key = kad::RecordKey::new(&format!("/axycode/freq/{}/{}", beacon.band_id, beacon.freq_khz.round() as u64));
                        if let Ok(val) = serde_json::to_vec(&beacon) {
                            let record = kad::Record::new(key, val);
                            let _ = swarm.behaviour_mut().kad.put_record(record, kad::Quorum::One);
                        }
                    }
                    DhtCommand::SendSignal(sig) => {
                        if let Ok(bytes) = serde_json::to_vec(&sig) {
                            let _ = swarm.behaviour_mut().gossipsub.publish(signal_topic.clone(), bytes);
                        }
                    }
                    DhtCommand::DialPeer(addr_str) => {
                        if let Ok(addr) = addr_str.parse::<Multiaddr>() {
                            let _ = swarm.dial(addr);
                        }
                    }
                }
            }
            event = swarm.select_next_some() => {
                match event {
                    SwarmEvent::Behaviour(RadioBehaviourEvent::Mdns(mdns::Event::Discovered(list))) => {
                        for (peer_id, multiaddr) in list {
                            swarm.behaviour_mut().kad.add_address(&peer_id, multiaddr.clone());
                            swarm.behaviour_mut().gossipsub.add_explicit_peer(&peer_id);
                            let _ = swarm.dial(multiaddr);
                        }
                    }
                    SwarmEvent::Behaviour(RadioBehaviourEvent::Gossipsub(gossipsub::Event::Message { message, .. })) => {
                        if message.topic == beacon_topic.hash() {
                            if let Ok(beacon) = serde_json::from_slice::<RadioBeacon>(&message.data) {
                                let _ = app.emit("dht:beacon", beacon);
                            }
                        } else if message.topic == signal_topic.hash() {
                            if let Ok(sig) = serde_json::from_slice::<WebRtcSignalMsg>(&message.data) {
                                let _ = app.emit("dht:signal", sig);
                            }
                        }
                    }
                    SwarmEvent::NewListenAddr { address, .. } => {
                        let _ = app.emit("dht:listen_addr", address.to_string());
                    }
                    _ => {}
                }
            }
        }
    }
}
