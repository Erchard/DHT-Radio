#!/usr/bin/env python3
from pathlib import Path

path = Path("/etc/nginx/sites-enabled/axycode-radio")
text = path.read_text()
if "location /nostr" in text:
    print("already patched")
    raise SystemExit(0)

snippet = """
    location /nostr {
        proxy_pass http://127.0.0.1:7777;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 86400s;
        proxy_send_timeout 86400s;
    }

"""
needle = "    location /assets/ {"
if needle not in text:
    raise SystemExit("needle missing in nginx config")
path.write_text(text.replace(needle, snippet + needle, 1))
print("patched ok")
