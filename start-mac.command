#!/bin/bash
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
URL="http://127.0.0.1:8765/"

echo "Starting WireFoot (KMS4-WF WebHID Tool) at ${URL}"
echo "按 Ctrl+C 可停止本地服务"

(
  sleep 0.6
  if [ -d "/Applications/Google Chrome.app" ]; then
    open -a "Google Chrome" "${URL}"
  elif [ -d "/Applications/Microsoft Edge.app" ]; then
    open -a "Microsoft Edge" "${URL}"
  else
    open "${URL}"
  fi
) &

exec python3 -m http.server 8765 --bind 127.0.0.1 -d "${DIR}/web"
