import { canonicalJson, parsePublicKey, sign, verify, type Identity, type PublicKeyRecord } from './identity.js';

export type Role = 'cmem' | 'taimoorkhan';

export type HelloPacket = {
  type: 'hello';
  version: 1;
  role: Role;
  room: string;
  publicKey: PublicKeyRecord;
  ephemeralPublicKey: string;
  nonce: string;
  timestampMs: number;
  signature: string;
};

const HANDSHAKE_WINDOW_MS = 300_000;

function isRole(value: unknown): value is Role {
  return value === 'cmem' || value === 'taimoorkhan';
}

function signedPayload(hello: Omit<HelloPacket, 'signature'>): Buffer {
  return canonicalJson({
    version: hello.version,
    type: hello.type,
    role: hello.role,
    room: hello.room,
    publicKey: hello.publicKey,
    ephemeralPublicKey: hello.ephemeralPublicKey,
    nonce: hello.nonce,
    timestampMs: hello.timestampMs,
  });
}

export function createHello(
  identity: Identity,
  role: Role,
  room: string,
  ephemeralPublicKey: Uint8Array,
  nonce: Uint8Array,
  timestampMs: number,
): HelloPacket {
  const unsigned: Omit<HelloPacket, 'signature'> = {
    type: 'hello',
    version: 1,
    role,
    room,
    publicKey: { type: 'ed25519', publicKey: identity.publicKeyBase64 },
    ephemeralPublicKey: Buffer.from(ephemeralPublicKey).toString('base64'),
    nonce: Buffer.from(nonce).toString('base64'),
    timestampMs,
  };
  return { ...unsigned, signature: sign(identity, signedPayload(unsigned)) };
}

export function verifyHello(hello: HelloPacket, nowMs: number, expectedRoom?: string): boolean {
  try {
    if (
      hello.type !== 'hello' ||
      hello.version !== 1 ||
      !isRole(hello.role) ||
      typeof hello.room !== 'string' ||
      hello.room.length === 0 ||
      (expectedRoom !== undefined && hello.room !== expectedRoom) ||
      typeof hello.ephemeralPublicKey !== 'string' ||
      typeof hello.nonce !== 'string' ||
      typeof hello.timestampMs !== 'number' ||
      !Number.isFinite(hello.timestampMs) ||
      typeof hello.signature !== 'string'
    ) {
      return false;
    }
    if (Buffer.from(hello.ephemeralPublicKey, 'base64').length !== 32) return false;
    if (Buffer.from(hello.nonce, 'base64').length !== 32) return false;
    if (Math.abs(nowMs - hello.timestampMs) > HANDSHAKE_WINDOW_MS) return false;
    const publicKey = parsePublicKey(hello.publicKey);
    const unsigned: Omit<HelloPacket, 'signature'> = { ...hello, publicKey };
    return verify(publicKey, signedPayload(unsigned), hello.signature);
  } catch {
    return false;
  }
}
