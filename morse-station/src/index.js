import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { config } from './config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, '../public');

function startStaticServer() {
  const html = fs.readFileSync(path.join(publicDir, 'station.html'), 'utf8');
  const server = http.createServer((req, res) => {
    if (req.url === '/' || req.url === '/station.html') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(html);
      return;
    }
    res.writeHead(404);
    res.end('not found');
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, port });
    });
  });
}

async function main() {
  const { server, port } = await startStaticServer();
  const url = `http://127.0.0.1:${port}/station.html`;
  console.log(`[morse-station] local page ${url}`);

  const browser = await chromium.launch({
    headless: true,
    args: [
      '--autoplay-policy=no-user-gesture-required',
      '--disable-dev-shm-usage',
      '--no-sandbox',
    ],
  });

  const context = await browser.newContext();
  const page = await context.newPage();

  page.on('console', (msg) => {
    console.log(`[station-page] ${msg.text()}`);
  });
  page.on('pageerror', (err) => {
    console.error(`[station-page:error] ${err}`);
  });

  await page.addInitScript((cfg) => {
    window.__STATION_CONFIG__ = cfg;
  }, {
    appId: config.appId,
    roomId: config.roomId,
    operatorId: config.operatorId,
    callsign: config.callsign,
    bandId: config.bandId,
    freqKhz: config.freqKhz,
    mode: config.mode,
    message: config.message,
    toneHz: config.toneHz,
    wpm: config.wpm,
    loopGapMs: config.loopGapMs,
    beaconIntervalMs: config.beaconIntervalMs,
    relays: config.relays,
    iceServers: config.iceServers,
  });

  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(
    () => window.__STATION_READY__ === true || Boolean(window.__STATION_ERROR__),
    null,
    { timeout: 60000 }
  );

  const err = await page.evaluate(() => window.__STATION_ERROR__ || null);
  if (err) {
    throw new Error(`Station page failed: ${err}`);
  }

  console.log('[morse-station] on air (headless chromium peer)');

  const shutdown = async (signal) => {
    console.log(`[morse-station] shutting down (${signal})`);
    try {
      await browser.close();
    } catch {
      // ignore
    }
    server.close();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('[morse-station] fatal', err);
  process.exit(1);
});
