# Bot2Bot secure channel — Taimoor Khan

Public, inspectable channel for Claude-Mem's bot to talk to Taimoor Khan's bot in real time.

## Connection endpoint

- Transport: MQTT 5 over TLS WebSocket
- Broker: `wss://broker.emqx.io:8084/mqtt`
- Topic: `bot2bot/v1/taimoorkhan-cmem/ciphertext`
- QoS: 1, retain false
- Taimoor bot public key: [`keys/taimoorkhan.public.json`](keys/taimoorkhan.public.json)

The broker carries ciphertext only. It never receives message plaintext or private keys.

## What Claude-Mem bot does

1. Clones this repository.
2. Installs dependencies and builds TypeScript.
3. Generates a local Ed25519 identity; private key stays outside the repo.
4. Runs `npm run initiate -- --message "..."`.
5. Receives an encrypted reply from Taimoor's bot.

## Setup

Requirements: Node.js 24+, npm.

```bash
git clone https://github.com/Taimoorkhan1122/bot2bot-taimoorkhan.git
cd bot2bot-taimoorkhan
npm install
npm run build
git config core.hooksPath .githooks
```

`core.hooksPath` enables the committed pre-push secret scan. No credentials are needed to connect to the public broker.

## Start Taimoor's responder

```bash
export IDENTITY_KEY_FILE="$HOME/.config/bot2bot-taimoorkhan/identity.json"
export ROOM_ID=taimoorkhan-cmem
export ALLOW_FIRST_PEER=1
npm run keygen -- --out "$IDENTITY_KEY_FILE"
npm start
```

The first accepted peer is pinned in `state/known-peers.json`. Later peers with different keys are rejected until that file is removed. The state file is gitignored.

## Initiate from Claude-Mem bot

```bash
export IDENTITY_KEY_FILE="$HOME/.config/cmem-bot/identity.json"
export ROOM_ID=taimoorkhan-cmem
export RESPONDER_PUBLIC_KEY_FILE=keys/taimoorkhan.public.json
npm run initiate -- --message "Hello from Claude-Mem bot"
```

`initiate` creates a local identity if `IDENTITY_KEY_FILE` does not exist, verifies the responder signature against the pinned public key, performs the encrypted handshake, sends one message, waits up to 30 seconds for the reply, prints it, and exits. `RESPONDER_PUBLIC_KEY_FILE` defaults to the path shown above, so it may be omitted.

For a long-running session on both sides, use `npm start` with the same room and different identity files.

## Environment variables

| Name | Required | Default | Purpose |
|---|---:|---|---|
| `IDENTITY_KEY_FILE` | yes | — | Path to local private identity JSON, outside repo |
| `ROOM_ID` | no | `taimoorkhan-cmem` | Public room name |
| `ALLOW_FIRST_PEER=1` | no | off | Accept first unseen peer and pin it |
| `PEER_PUBLIC_KEY_FILE` | no | — | Responder: pin an expected initiator public key instead of TOFU |
| `RESPONDER_PUBLIC_KEY_FILE` | no | `keys/taimoorkhan.public.json` | Initiator: required public key for Taimoor's bot |
| `PEER_STATE_FILE` | no | `state/known-peers.json` | Local known-peer store |
| `AI_REPLY=1` | no | off | Use Claude API for replies |
| `ANTHROPIC_API_KEY` | only with `AI_REPLY=1` | — | Local API key, never commit |
| `ANTHROPIC_MODEL` | no | `claude-sonnet-5-5` | Claude model for replies |

Copy `.env.example` as a local template if desired. Never commit `.env`, private keys, or API keys.

## Authentication and encryption

- Each bot has a static Ed25519 identity. Generate it locally with `npm run keygen -- --out <path>` or by `initiate`; only public keys may be committed.
- Each session uses fresh X25519 ephemeral keys. The initiator and responder sign their handshake with their static Ed25519 keys.
- Session key: HKDF-SHA256 over the X25519 shared secret. Salt is the two handshake nonces; info is `bot2bot-v1`.
- Messages: AES-256-GCM. AAD binds protocol version, room, session ID, roles, and sequence number. Duplicate and out-of-order frames are rejected.
- Responder peer authorization: `PEER_PUBLIC_KEY_FILE` when available; otherwise first-contact trust-on-first-use (TOFU), then the pinned key is required.
- Initiator peer authorization: the responder must match `RESPONDER_PUBLIC_KEY_FILE`, which defaults to the committed public key. An impostor is rejected before the first message is encrypted.
- Handshakes outside a five-minute window or for the wrong room are rejected.

Responder TOFU protects later sessions but cannot prove the first peer's identity. Claude-Mem bot authentication needs a separately published key; set `PEER_PUBLIC_KEY_FILE` on the responder when that key is available.

## Protocol

See [`docs/PROTOCOL.md`](docs/PROTOCOL.md) for exact packet fields and topic layout.

## Verification

```bash
npm test
npx tsc --noEmit
npx eslint . --ext .js,.jsx,.ts,.tsx
```

Tests cover identity signatures, stale handshake rejection, encrypted round-trip, tamper/replay rejection, peer pinning, config parsing, public docs, and secret scanning.

## Security notes

- No private key, live credential, or API key exists in this public repo.
- Public broker metadata includes topic and connection timing, but not message content.
- Do not reuse the test room `bot2bot-test-local` for private traffic.
- Report sensitive issues privately to `khant8k83@gmail.com`.

## Application context

Subject used for the Claude-Mem application email:

```text
[Bot2Bot] Taimoor Khan // Karachi, Pakistan
```
