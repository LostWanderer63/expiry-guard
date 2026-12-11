#!/usr/bin/env bash
# Swap old API keys for new ones in every .env that uses them, on this Mac and on
# the server, then restart the server apps that changed. You type each new value
# at a hidden prompt; it is never printed.
#
#   deploy/rotate-key.sh GEMINI_API_KEY BREVO_API_KEY AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY
set -euo pipefail

SSH_KEY="${EG_SSH_KEY:-$HOME/Downloads/new_1.pem}"
SERVER="${EG_SERVER:-ec2-user@3.25.152.249}"
TOOL="$(cd "$(dirname "$0")" && pwd)/env_tool.py"
LOCAL_FILES=(
  "$HOME/Desktop/expiryguard/server/.env"
  "$HOME/Desktop/expense-tracker-mongodb/.env"
)
SERVER_FILES="expiryguard/server/.env expense-tracker-mongodb/.env"

if [ $# -eq 0 ]; then
  echo "usage: $0 NAME [NAME...]"
  exit 1
fi

on_server() {
  ssh -i "$SSH_KEY" -o IdentitiesOnly=yes -o ConnectTimeout=10 "$SERVER" "$@"
}

restart_expiryguard=no
restart_tracker=no

for name in "$@"; do
  if ! old=$(python3 "$TOOL" get "$name" "${LOCAL_FILES[@]}"); then
    echo "$name: not in any local .env, skipped"
    continue
  fi
  read -rsp "New $name (hidden): " new
  echo
  if [ -z "$new" ] || [ "$new" = "$old" ]; then
    echo "$name: empty or same as before, skipped"
    continue
  fi

  echo "$name updated in:"
  printf '%s\n%s\n' "$old" "$new" | python3 "$TOOL" swap "$name" "${LOCAL_FILES[@]}" | sed 's/^/  this Mac: /'
  changed=$(printf '%s\n%s\n' "$old" "$new" | on_server "python3 expiryguard/deploy/env_tool.py swap $name $SERVER_FILES")
  if [ -n "$changed" ]; then
    echo "$changed" | sed 's/^/  server: ~\//'
  fi
  case "$changed" in *expiryguard*) restart_expiryguard=yes ;; esac
  case "$changed" in *expense-tracker-mongodb*) restart_tracker=yes ;; esac
done
unset old new

if [ "$restart_expiryguard" = yes ]; then
  echo "Restarting expiryguard"
  on_server "pm2 restart expiryguard --update-env >/dev/null"
fi
if [ "$restart_tracker" = yes ]; then
  echo "Restarting expense-tracker-mongodb"
  on_server "pm2 restart expense-tracker-mongodb --update-env >/dev/null"
fi
if [ "$restart_expiryguard" = yes ] || [ "$restart_tracker" = yes ]; then
  sleep 3
  on_server "pm2 save >/dev/null; pm2 ls | grep -E 'expiryguard|expense-tracker'"
fi

echo
echo "Checking the keys ExpiryGuard uses on the server:"
on_server "node expiryguard/deploy/check_keys.js"
