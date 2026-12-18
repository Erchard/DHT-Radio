import WebSocket from 'ws';

function probe(url) {
  return new Promise((resolve) => {
    const ws = new WebSocket(url);
    const t = setTimeout(() => {
      console.log(url, 'TIMEOUT');
      try {
        ws.close();
      } catch {
        // ignore
      }
      resolve();
    }, 6000);
    ws.on('open', () => {
      console.log(url, 'OPEN');
      ws.send(JSON.stringify(['REQ', 'x', { kinds: [1], limit: 1 }]));
    });
    ws.on('message', (d) => {
      console.log(url, 'MSG', String(d).slice(0, 100));
      clearTimeout(t);
      ws.close();
      resolve();
    });
    ws.on('error', (e) => {
      console.log(url, 'ERR', e.message);
      clearTimeout(t);
      resolve();
    });
  });
}

await probe('ws://127.0.0.1:7777');
await probe('wss://axygate.com/nostr');
await probe('wss://nos.lol');
