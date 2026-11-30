#!/bin/bash
# DREA Control — double-click to open the website on http://127.0.0.1:3000
# The website and the EA run on the VPS (account 4040696, MT5 Fusion).
# This window only opens a secure SSH tunnel so 127.0.0.1:3000 on this Mac shows and controls the VPS bot.
# Old version (Mac-only website for the Mac MT5): START-local-mac-mt5.command.bak
cd "$(dirname "$0")" || exit 1
clear
echo "=============================================="
echo "  DREA Control (VPS) start ho raha hai..."
echo "  Ye window BAND MAT KARNA (band = website band)"
echo "  Website: http://127.0.0.1:3000  ->  VPS bot"
echo "=============================================="

KEY="$HOME/.ssh/drea_vps"
VPS="root@72.62.5.183"

# open the browser once the tunnel is up
( for i in $(seq 1 60); do
    sleep 1
    if curl -s -o /dev/null -H "x-drea: 1" http://127.0.0.1:3000/api/state; then
      open "http://127.0.0.1:3000"; break
    fi
  done ) &

# keep the tunnel up: if it ever drops, connect again after 3 seconds
while true; do
  if lsof -nP -iTCP:3000 -sTCP:LISTEN >/dev/null 2>&1; then
    echo "$(date '+%H:%M:%S') port 3000 pe pehle se kuch chal raha hai - 10 second baad dobara check."
    sleep 10; continue
  fi
  echo "$(date '+%H:%M:%S') VPS se jud raha hai..."
  ssh -i "$KEY" -N -o ExitOnForwardFailure=yes -o ServerAliveInterval=15 -o ServerAliveCountMax=3 \
      -L 127.0.0.1:3000:127.0.0.1:3000 "$VPS"
  echo "$(date '+%H:%M:%S') VPS connection toota - 3 second mein dobara judega."
  sleep 3
done
