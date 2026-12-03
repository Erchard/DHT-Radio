import JSZip from 'jszip';
import cargoToml from '../../../rust-desktop/Cargo.toml?raw';
import buildRs from '../../../rust-desktop/build.rs?raw';
import tauriConf from '../../../rust-desktop/tauri.conf.json?raw';
import mainRs from '../../../rust-desktop/src/main.rs?raw';
import dhtNodeRs from '../../../rust-desktop/src/dht_node.rs?raw';
import readmeMd from '../../../rust-desktop/README.md?raw';

export async function downloadRustDesktopZip(): Promise<void> {
  const zip = new JSZip();
  const root = zip.folder('rust-desktop');
  if (!root) return;

  root.file('Cargo.toml', cargoToml);
  root.file('build.rs', buildRs);
  root.file('tauri.conf.json', tauriConf);
  root.file('README.md', readmeMd);
  const src = root.folder('src');
  if (src) {
    src.file('main.rs', mainRs);
    src.file('dht_node.rs', dhtNodeRs);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'axycode-dht-rust-desktop.zip';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const RUST_DHT_PREVIEW = dhtNodeRs;
