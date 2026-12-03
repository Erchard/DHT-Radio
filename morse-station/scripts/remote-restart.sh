#!/usr/bin/env bash
set -euo pipefail
export NVM_DIR="$HOME/.nvm"
# shellcheck disable=SC1091
. "$NVM_DIR/nvm.sh"
NODE_BIN="$(command -v node)"
cd "$HOME/apps/DHT-Radio/morse-station"
# Install OS deps for Chromium if possible
npx playwright install-deps chromium || true
sed "s|ExecStart=.*|ExecStart=${NODE_BIN} src/index.js|" systemd/axycode-morse-station.service > /tmp/axycode-morse-station.service
sudo cp /tmp/axycode-morse-station.service /etc/systemd/system/axycode-morse-station.service
sudo systemctl daemon-reload
sudo systemctl restart axycode-morse-station.service
sleep 6
sudo systemctl status axycode-morse-station.service --no-pager || true
sudo journalctl -u axycode-morse-station.service -n 80 --no-pager || true
