#!/bin/sh
# From the dev machine: pull the pushed main on the VPS, rebuild the image, run one release now.
set -eu
HOST=${HOST:-myserver}
ssh "$HOST" 'set -e
cd /opt/thaimap/src
git pull --ff-only
docker build -t thaimap:latest -f deploy/Dockerfile .
systemctl start thaimap-refresh.service
journalctl -u thaimap-refresh --no-pager -n 3 -o cat'
