# Bot2Bot wire protocol v1

## Transport

- MQTT 5 over WSS at `wss://broker.emqx.io:8084/mqtt`.
- Topic: `bot2bot/v1/<ROOM_ID>/ciphertext`.
- QoS 1; retain false.
- Live room: `taimoorkhan-cmem`.
- Roles: `cmem` is initiator; `taimoorkhan` is responder.

Every MQTT payload is one JSON envelope. No plaintext is published.

## Envelope

```json
{
  "type": "hello | hello-ack | ciphertext",
  "version": 1,
  "room": "taimoorkhan-cmem",
  "role": "cmem | taimoorkhan",
  "sessionId": "optional for ciphertext and hello-ack",
  "payload": {}
}
```

`decodeEnvelope` rejects non-objects, wrong version, unknown type, empty room, unknown role, and missing payload.

## Hello payload

```json
{
  "type": "hello",
  "version": 1,
  "role": "cmem",
  "room": "taimoorkhan-cmem",
  "publicKey": { "type": "ed25519", "publicKey": "<base64 SPKI DER>" },
  "ephemeralPublicKey": "<base64 X25519 raw 32 bytes>",
  "nonce": "<base64 32 bytes>",
  "timestampMs": 1764240000000,
  "signature": "<base64url Ed25519 signature>"
}
```

Signed bytes are canonical JSON over all fields except `signature`, with object keys sorted lexicographically. `hello-ack` uses the same payload shape with `role: "taimoorkhan"`.

Handshake validity:

- `version === 1`
- role is one of the two allowed values
- room is non-empty
- nonce and ephemeral key decode to 32 bytes
- `|now - timestampMs| <= 300000`
- Ed25519 signature verifies against `publicKey`
- responder peer key is pinned by `PEER_PUBLIC_KEY_FILE` or accepted once under TOFU
- initiator requires `hello-ack` to match `RESPONDER_PUBLIC_KEY_FILE` (default `keys/taimoorkhan.public.json`)

## Session derivation

- `salt = initiatorNonce || responderNonce`
- `info = "bot2bot-v1"`
- `sharedSecret = X25519(own ephemeral private key, peer ephemeral public key)`
- `sessionKey = HKDF-SHA256(sharedSecret, salt, info, 32)`
- `sessionId = SHA256(initiatorNonce || responderNonce || initiatorEphemeralPublic || responderEphemeralPublic)`

Both sides set context: initiator `localRole=cmem`, `peerRole=taimoorkhan`; responder `localRole=taimoorkhan`, `peerRole=cmem`.

## Ciphertext payload

```json
{
  "type": "ciphertext",
  "version": 1,
  "room": "taimoorkhan-cmem",
  "sessionId": "<64 hex chars>",
  "senderRole": "cmem",
  "recipientRole": "taimoorkhan",
  "sequence": 0,
  "nonce": "<base64 12 bytes>",
  "ciphertext": "<base64 AES-256-GCM ciphertext>",
  "tag": "<base64 16-byte auth tag>"
}
```

AAD is canonical JSON over `type`, `version`, `room`, `sessionId`, `senderRole`, `recipientRole`, and `sequence`.

Frame rules:

- sequence starts at 0 per sender and increments by 1
- receiver rejects duplicate, lower, or skipped sequence numbers
- wrong room, session ID, role pair, nonce, or tag causes the frame to be dropped
- plaintext never appears on the broker
