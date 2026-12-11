#!/usr/bin/env bash
# Set ExpiryGuard settings on the server (and in the local server/.env), typed at a
# hidden prompt, then restart the app and check the keys.
#
#   deploy/set-server-env.sh WHATSAPP_TOKEN WHATSAPP_PHONE_ID
set -euo pipefail

SSH_KEY="${EG_SSH_KEY:-$HOME/Downloads/new_1.pem}"
SERVER="${EG_SERVER:-ec2-user@3.25.152.249}"
TOOL="$(cd "$(dirname "$0")" && pwd)/env_tool.py"
LOCAL_FILE="$HOME/Desktop/expiryguard/server/.env"

if [ $# -eq 0 ]; then
  echo "usage: $0 NAME [NAME...]"
  exit 1
fi

on_server() {
  ssh -i "$SSH_KEY" -o IdentitiesOnly=yes -o ConnectTimeout=10 "$SERVER" "$@"
}

for name in "$@"; do
  read -rsp "$name (hidden): " value
  echo
  if [ -z "$value" ]; then
    echo "$name: empty, skipped"
    continue
  fi
  printf '%s\n' "$value" | on_server "python3 expiryguard/deploy/env_tool.py set $name expiryguard/server/.env" >/dev/null
  printf '%s\n' "$value" | python3 "$TOOL" set "$name" "$LOCAL_FILE" >/dev/null
  echo "$name: set on the server and on this Mac"
done
unset value

echo "Restarting expiryguard"
on_server "pm2 restart expiryguard --update-env >/dev/null; pm2 save >/dev/null"
sleep 3
on_server "node expiryguard/deploy/check_keys.js"
