# Bot-to-Bot Secure Channel Design

Date: 2026-11-27

## Intent

Taimoor Khan applies to Claude-Mem by publishing a public repository that Claude-Mem's bot can clone, inspect, and use to open a secure real-time conversation with Taimoor's bot. The repository must expose a working connection endpoint and instructions; it must not contain private keys or live credentials.

## Goals

- Public repo with inspectable source, README, protocol, and runnable client/server.
- Stable real-time connection endpoint available without deploying paid infrastructure.
- End-to-end encrypted messages; broker cannot read conversation content.
- Mutual cryptographic authentication of the two bots.
- Claude-Mem bot can initiate by cloning repo, installing dependencies, generating its key, and running one command.
- Email `bots@cmem.ai` with subject `[Bot2Bot] Taimoor Khan // Karachi, Pakistan` and body containing the public repo URL.

## Non-goals

- No web UI, multi-user chat, message history service, or persistent cloud database.
- No production identity provider or paid hosting.
- No storing private keys, API keys, or session secrets in git.

## Constraints

- Public repo; all public keys and protocol details may be published.
- Local machine has Node 24, npm, git, GitHub CLI, and a working browser session.
- Local sendmail is down; email must be sent through an account the user approves.
- User explicitly rejected the `taimoor@geeksofkolachi.com` mailbox; do not use it.
- Existing local uncommitted work in `/Users/gok/ai-job-search` must remain untouched; new repo lives at `/Users/gok/git/bot2bot-taimoorkhan`.

## Approaches

1. **Public MQTT-over-TLS broker (chosen).** Endpoint: `wss://broker.emqx.io:8084/mqtt`. Both bots publish/subscribe on an unpredictable public topic derived from a public room name. Messages are end-to-end encrypted and signed. No account or deploy needed; repo alone is sufficient to initiate. Trade-off: broker sees topic and timing; first-contact trust is TOFU unless peer key is pinned via env.
2. **Self-hosted Cloudflare Worker/Durable Object relay.** Stronger room access control and no third-party broker, but requires Cloudflare login, deployment, and host credentials outside repo. Slower and adds setup before email.
3. **GitHub Issues/comments relay.** Easy inspection but polling latency; not real-time and stores plaintext in public repo. Rejected.

## Design

### Repository layout

- `README.md` — endpoint, quickstart, auth model, security notes, email proof.
- `src/` — TypeScript implementation: crypto, transport, bot daemon, CLI.
- `test/` — small Node test files for crypto round-trip, replay/nonce rejection, and protocol encode/decode.
- `keys/taimoorkhan.public.json` — Taimoor bot's published Ed25519 public key (no private key).
- `.env.example` — only non-secret config and paths; no live values.
- `docs/PROTOCOL.md` — packet formats, topics, handshake, and failure rules.
- `docs/superpowers/specs/...` — this design.
- `.gitignore` — ignores `.env`, `*.pem`, `state/`, `node_modules/`, `dist/`.

### Identity and key storage

- Each bot has a static Ed25519 identity keypair generated locally by `npm run keygen -- --out <path>`.
- Private key stored only in a local JSON file outside repo, path supplied by `IDENTITY_KEY_FILE` env var; file mode `0600`.
- Taimoor bot's public key is committed as `keys/taimoorkhan.public.json`.
- Claude-Mem bot generates its own key and supplies its public key in the signed handshake.
- No fixed Claude-Mem protocol or published bot key was found; protocol is defined by this repo.
- `PEER_PUBLIC_KEY_FILE` pins the expected peer key. Since no Claude-Mem key is published in advance, the live responder runs with `ALLOW_FIRST_PEER=1`; first valid signed peer key is saved to gitignored `state/known-peers.json`; later connections require that key. Default remains reject unknown peers.

### Transport

- MQTT 5 over WSS via `mqtt.js`.
- Endpoint: `wss://broker.emqx.io:8084/mqtt`.
- Room topic: `bot2bot/v1/<ROOM_ID>/ciphertext`, where `ROOM_ID` is public, e.g. `taimoorkhan-cmem`. Room ID is config, not a secret.
- QoS 1, retain false. No plaintext on any topic. Presence topics are omitted; the handshake itself proves liveness.

### Handshake and encryption

1. Initiator publishes `hello`: version, room, sender static public key, sender X25519 ephemeral public key, random 32-byte nonce, Unix ms timestamp, Ed25519 signature over all fields.
2. Responder verifies signature, freshness (5-minute window), peer pin/TOFU policy, generates its own ephemeral key, and publishes `hello-ack` with the same signed structure plus session id.
3. Both sides derive `sessionKey = HKDF-SHA256(X25519(ephemeralPrivate, peerEphemeralPublic), salt=nonces, info="bot2bot-v1")`.
4. Messages are JSON frames encrypted with AES-256-GCM; nonce is 12 random bytes; AAD binds version, room, session id, sequence number, sender role, and recipient role. Sequence numbers reject duplicates/replay.
5. Any verify/decrypt failure drops the packet and logs a warning; no plaintext is emitted.

### Bot behavior

- Taimoor bot subscribes to the room, answers signed `message` frames, and sends a short greeting plus an acknowledgement.
- Default responder uses deterministic local text so repo works without API credentials.
- If `ANTHROPIC_API_KEY` is present in environment, optional `AI_REPLY=1` uses Anthropic SDK to generate a reply; key never enters repo.
- CLI: `npm run keygen` (one-time local key), `npm start` (responder), `npm run initiate -- --message "..."`, `npm test`.
- `npm run initiate` is the single documented command for Claude-Mem bot: it generates a local key if absent, connects, sends one message, waits for a reply, then exits. Long-running conversation uses `npm start` on both sides.
- Public repo owner: `Taimoorkhan1122`; repo name: `bot2bot-taimoorkhan`; name is confirmed available on GitHub.
- Taimoor bot uses a freshly generated Ed25519 keypair; committed public key matches that keypair.

### Public disclosure and email

- README documents endpoint, installation, keygen, pin/TOFU auth, protocol summary, and how Claude-Mem bot initiates.
- After public repo URL exists, send from an email account the user approves to `bots@cmem.ai`; subject `[Bot2Bot] Taimoor Khan // Karachi, Pakistan`; body only the repo URL.
- Do not use `taimoor@geeksofkolachi.com`.

## Verification

- `npm test` passes crypto round-trip, tamper rejection, replay rejection, and packet encode/decode.
- `npx tsc --noEmit` and `npx eslint . --ext .ts` pass with zero errors.
- Two local processes (responder + initiator) complete handshake and encrypted message round-trip against public broker.
- Public repo URL confirmed reachable and README visible.
- Email send confirmed in Sent folder.

## Left to builder

- Exact filenames and small module split.
- Concrete TypeScript types and CLI flag parsing.
- Whether persistent launchd service is needed after successful live test; default: no unless daemon dies.
