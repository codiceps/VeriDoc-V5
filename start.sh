#!/usr/bin/env sh
set -eu

cd "$(dirname "$0")"

detect_ip() {
  if command -v hostname >/dev/null 2>&1; then
    ip=$(hostname -I 2>/dev/null | awk '{print $1}')
    if [ -n "${ip:-}" ]; then
      echo "$ip"
      return
    fi
  fi
  if command -v ipconfig >/dev/null 2>&1; then
    for iface in en0 en1 eth0; do
      ip=$(ipconfig getifaddr "$iface" 2>/dev/null || true)
      if [ -n "$ip" ]; then
        echo "$ip"
        return
      fi
    done
  fi
  echo "localhost"
}

generate_key() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex 32
  else
    head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n'
  fi
}

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created .env from .env.example"
fi

HOST_IP_VAL=$(detect_ip)
TMP_ENV=$(mktemp)
HAS_MASTER=0
HAS_HOST=0

while IFS= read -r line || [ -n "$line" ]; do
  case "$line" in
    MASTER_KEY=*)
      val=${line#MASTER_KEY=}
      if [ -z "$val" ]; then
        val=$(generate_key)
        echo "Generated new MASTER_KEY in .env"
      fi
      echo "MASTER_KEY=$val" >> "$TMP_ENV"
      HAS_MASTER=1
      ;;
    HOST_IP=*)
      echo "HOST_IP=$HOST_IP_VAL" >> "$TMP_ENV"
      HAS_HOST=1
      ;;
    *)
      echo "$line" >> "$TMP_ENV"
      ;;
  esac
done < .env

[ "$HAS_MASTER" -eq 1 ] || echo "MASTER_KEY=$(generate_key)" >> "$TMP_ENV"
[ "$HAS_HOST" -eq 1 ] || echo "HOST_IP=$HOST_IP_VAL" >> "$TMP_ENV"
mv "$TMP_ENV" .env

echo "Starting Veridoc Docker stack (HOST_IP=$HOST_IP_VAL)..."
docker compose up -d --build

echo "Ensuring database is seeded (safe if already seeded)..."
docker compose exec -T api npm run seed

echo ""
echo "Veridoc is ready!"
echo "  Web (local) : http://localhost:5173"
echo "  Web (LAN)   : http://${HOST_IP_VAL}:5173"
echo "  Mobile Expo : exp://${HOST_IP_VAL}:8081"
