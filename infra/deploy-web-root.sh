#!/usr/bin/env bash
set -euo pipefail
sudo rsync -a /tmp/axy-deploy/root/index.html /var/www/axycode-radio/index.html
sudo rsync -a --delete /tmp/axy-deploy/root/assets/ /var/www/axycode-radio/assets/
sudo rsync -a /tmp/axy-deploy/free/index.html /var/www/axycode-radio/free/index.html
sudo mkdir -p /var/www/axycode-radio/free/assets
sudo rsync -a --delete /tmp/axy-deploy/free/assets/ /var/www/axycode-radio/free/assets/
sudo chown -R www-data:www-data /var/www/axycode-radio
echo 'deployed'
ls /var/www/axycode-radio
ls /var/www/axycode-radio/assets
grep -oE 'kv84-dht-radio-v1|axycode-commercial-radio-v1|ether-global-mesh|commercial-moderated-mesh' /var/www/axycode-radio/assets/*.js /var/www/axycode-radio/free/assets/*.js | sort | uniq -c
