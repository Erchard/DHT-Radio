#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod dht_node;

use dht_node::{run_dht_node, DhtCommand, RadioBeacon, WebRtcSignalMsg};
use tauri::State;
use tokio::sync::mpsc;

struct AppDhtState {
    tx: mpsc::Sender<DhtCommand>,
}

#[tauri::command]
async fn dht_broadcast_beacon(
    state: State<'_, AppDhtState>,
    beacon: RadioBeacon,
) -> Result<(), String> {
    state
        .tx
        .send(DhtCommand::BroadcastBeacon(beacon))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn dht_send_webrtc_signal(
    state: State<'_, AppDhtState>,
    signal: WebRtcSignalMsg,
) -> Result<(), String> {
    state
        .tx
        .send(DhtCommand::SendSignal(signal))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn dht_dial_multiaddr(
    state: State<'_, AppDhtState>,
    multiaddr: String,
) -> Result<(), String> {
    state
        .tx
        .send(DhtCommand::DialPeer(multiaddr))
        .await
        .map_err(|e| e.to_string())
}

fn default_bootstrap_peers() -> Vec<String> {
    if let Ok(raw) = std::env::var("DHT_BOOTSTRAP") {
        return raw
            .split(',')
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect();
    }
    // Public AXYGATE libp2p bootstrap (TCP + QUIC). PeerId is stable via
    // services/dht-bootstrap/data/identity.key on the VPS.
    include_str!("../bootstrap_peers.txt")
        .lines()
        .map(|s| s.trim())
        .filter(|s| !s.is_empty() && !s.starts_with('#'))
        .map(|s| s.to_string())
        .collect()
}

fn main() {
    let (tx, rx) = mpsc::channel::<DhtCommand>(64);

    tauri::Builder::default()
        .manage(AppDhtState { tx })
        .setup(|app| {
            let handle = app.handle().clone();
            let bootstrap = default_bootstrap_peers();
            tauri::async_runtime::spawn(async move {
                let _ = run_dht_node(handle, rx, bootstrap).await;
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            dht_broadcast_beacon,
            dht_send_webrtc_signal,
            dht_dial_multiaddr
        ])
        .run(tauri::generate_context!())
        .expect("error while running AXYCODE DHT Radio");
}
