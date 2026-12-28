# Veridoc

Digitally signed academic letters for STMIK IKMI Cirebon, checkable by anyone through a QR code. Terms are defined in [GLOSSARY.md](GLOSSARY.md), and the main design decisions in [docs/adr](docs/adr).

| Folder | What it is | Used by |
|---|---|---|
| `apps/api` | Node API, PostgreSQL, PDF signing and verification | |
| `apps/web` | React web app | Everyone, including Mahasiswa |
| `apps/mobile` | Expo app | Mahasiswa only |

## Run everything with Docker

Needs only Docker. Create the settings file once:

```sh
cp .env.example .env
```

Open `.env` and set two values:

- `MASTER_KEY`: the output of `openssl rand -hex 32`. Keep it safe, because existing signing keys cannot be opened without it.
- `HOST_IP`: this computer's Wi-Fi address, such as `192.168.1.10`, so phones can connect. It is printed in every QR code.

Then start it, and add demo accounts the first time:

```sh
docker compose up -d --build
docker compose exec api npm run seed
```

| What | Address |
|---|---|
| Web app | `http://HOST_IP:5173` |
| Phone app, in Expo Go | `exp://HOST_IP:8081` |
| Phone app, in a browser | `http://localhost:8081` |

The demo accounts are `admin`, `baak`, `kaprodi.ti` (also `rpl`, `si`, `mi`, `ka`), `wk1`, `41230001` (active student) and `41220001` (graduate), all with password `veridoc123`. Never add them to a real server.

Stop with `docker compose down`. The data stays in a Docker volume; `docker compose down -v` deletes it. After changing code or `HOST_IP`, run `docker compose up -d --build` again. Letters issued earlier keep the old address.

## Develop without Docker

Needs Node 22, plus the database from Docker. Run `npm install` in each folder under `apps`, copy `apps/api/.env.example` to `apps/api/.env` and set its `MASTER_KEY`. Then stop the containers that use the same ports and start each part in its own terminal:

```sh
docker compose stop web mobile && docker compose up -d postgres
cd apps/api && npm start
cd apps/web && npm run dev
cd apps/mobile && npx expo start
```

## Tests

```sh
cd apps/api && npm test      # needs the Docker database; uses its own temporary database
```

## Before real use

- Use one permanent HTTPS address for `PUBLIC_WEB_URL`, and leave the phone app server (`mobile`) out.
- Put HTTPS in front of the web container. Set `TRUST_PROXY` to the number of proxies the API sits behind, and make the outermost one set `X-Forwarded-For`.
- Set your own `MASTER_KEY` and `VERIDOC_DB_PASSWORD`. Back up the database and `MASTER_KEY` separately: without the key, no private key can be opened.
- Create the first Admin with `docker compose exec api npm run admin -- <username> "<name>"`. Do not use the demo seed.
- Set `EXPO_PUBLIC_API_URL` for the release build. Push notifications also need an EAS project id.
