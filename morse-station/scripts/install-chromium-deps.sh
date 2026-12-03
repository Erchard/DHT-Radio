#!/usr/bin/env bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
sudo apt-get update -y
# Minimal runtime libs commonly required by Playwright Chromium headless shell
sudo apt-get install -y \
  libatk1.0-0t64 \
  libatk-bridge2.0-0t64 \
  libcups2t64 \
  libdrm2 \
  libxkbcommon0 \
  libxcomposite1 \
  libxdamage1 \
  libxfixes3 \
  libxrandr2 \
  libgbm1 \
  libasound2t64 \
  libpango-1.0-0 \
  libcairo2 \
  libnspr4 \
  libnss3 \
  libx11-xcb1 \
  libxcb1 \
  libxext6 \
  libx11-6 \
  fonts-liberation \
  ca-certificates
