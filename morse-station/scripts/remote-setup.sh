#!/usr/bin/env bash
set -euo pipefail

export NVM_DIR="$HOME/.nvm"
# shellcheck disable=SC1091
. "$NVM_DIR/nvm.sh"

NODE_BIN="$(command -v node)"
echo "Using node: $NODE_BIN ($("$NODE_BIN" -v))"

cd "$HOME/apps/DHT-Radio/morse-station"
rm -rf node_modules package-lock.json
npm install
npx playwright install --with-deps chromium

SERVICE_SRC="$HOME/apps/DHT-Radio/morse-station/systemd/axycode-morse-station.service"
SERVICE_OUT="/tmp/axycode-morse-station.service"
sed "s|ExecStart=.*|ExecStart=${NODE_BIN} src/index.js|" "$SERVICE_SRC" > "$SERVICE_OUT"

sudo cp "$SERVICE_OUT" /etc/systemd/system/axycode-morse-station.service
sudo systemctl daemon-reload
sudo systemctl enable axycode-morse-station.service
sudo systemctl restart axycode-morse-station.service
sleep 4
sudo systemctl status axycode-morse-station.service --no-pager || true
sudo journalctl -u axycode-morse-station.service -n 80 --no-pager || true
