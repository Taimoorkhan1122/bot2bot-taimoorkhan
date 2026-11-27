import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createPrivateKey,
  createPublicKey,
  diffieHellman,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
  type KeyObject,
} from 'node:crypto';

import { canonicalJson } from './identity.js';
import type { Role } from './handshake.js';

export type EphemeralKeyPair = {
  publicKey: Uint8Array;
  privateKey: Uint8Array;
};

export type PlainFrame = {
  type: 'message';
  text: string;
  sequence: number;
};

export type EncryptedFrame = {
  type: 'ciphertext';
  version: 1;
  room: string;
  sessionId: string;
  senderRole: Role;
  recipientRole: Role;
  sequence: number;
  nonce: Uint8Array;
  ciphertext: Uint8Array;
  tag: Uint8Array;
};

export type SessionKeys = {
  key: Uint8Array;
  sessionId: string;
  room: string;
  localRole: Role;
  peerRole: Role;
  nextSequence: number;
  seenSequences: Record<Role, number>;
};

const X25519_PRIVATE_PREFIX = Buffer.from('302e020100300506032b656e04220420', 'hex');
const X25519_PUBLIC_PREFIX = Buffer.from('302a300506032b656e032100', 'hex');

function rawKey(value: Uint8Array, field: string): Buffer {
  const key = Buffer.from(value);
  if (key.length !== 32) throw new Error(`Invalid ${field}`);
  return key;
}

function toPrivateKey(value: Uint8Array): KeyObject {
  return createPrivateKey({
    key: Buffer.concat([X25519_PRIVATE_PREFIX, rawKey(value, 'private key')]),
    format: 'der',
    type: 'pkcs8',
  });
}

function toPublicKey(value: Uint8Array): KeyObject {
  return createPublicKey({
    key: Buffer.concat([X25519_PUBLIC_PREFIX, rawKey(value, 'public key')]),
    format: 'der',
    type: 'spki',
  });
}

export function createEphemeral(): EphemeralKeyPair {
  const { privateKey, publicKey } = generateKeyPairSync('x25519');
  const privateDer = Buffer.from(privateKey.export({ format: 'der', type: 'pkcs8' }));
  const publicDer = Buffer.from(publicKey.export({ format: 'der', type: 'spki' }));
  return {
    privateKey: new Uint8Array(privateDer.subarray(privateDer.length - 32)),
    publicKey: new Uint8Array(publicDer.subarray(publicDer.length - 32)),
  };
}

export function deriveSession(
  initiatorNonce: Uint8Array,
  responderNonce: Uint8Array,
  initiatorEphemeral: Uint8Array,
  responderEphemeral: Uint8Array,
  privateKey: Uint8Array,
): SessionKeys {
  const nonceA = rawKey(initiatorNonce, 'initiator nonce');
  const nonceB = rawKey(responderNonce, 'responder nonce');
  const publicA = rawKey(initiatorEphemeral, 'initiator ephemeral key');
  const publicB = rawKey(responderEphemeral, 'responder ephemeral key');
  const ownPrivateKey = toPrivateKey(privateKey);
  const ownPublicRaw = Buffer.from(
    createPublicKey(ownPrivateKey).export({ format: 'der', type: 'spki' }),
  ).subarray(-32);
  const sharedSecret = diffieHellman({
    privateKey: ownPrivateKey,
    publicKey: toPublicKey(ownPublicRaw.equals(publicA) ? publicB : publicA),
  });
  const salt = Buffer.concat([nonceA, nonceB]);
  const key = Buffer.from(hkdfSync('sha256', sharedSecret, salt, 'bot2bot-v1', 32));
  const sessionId = createHash('sha256')
    .update(Buffer.concat([nonceA, nonceB, publicA, publicB]))
    .digest('hex');
  return {
    key,
    sessionId,
    room: '',
    localRole: 'cmem',
    peerRole: 'taimoorkhan',
    nextSequence: 0,
    seenSequences: { cmem: -1, taimoorkhan: -1 },
  };
}

export function setSessionContext(
  session: SessionKeys,
  localRole: Role,
  peerRole: Role,
  room: string,
): void {
  session.localRole = localRole;
  session.peerRole = peerRole;
  session.room = room;
}

function aad(frame: Pick<EncryptedFrame, 'type' | 'version' | 'room' | 'sessionId' | 'senderRole' | 'recipientRole' | 'sequence'>): Buffer {
  return canonicalJson({
    type: frame.type,
    version: frame.version,
    room: frame.room,
    sessionId: frame.sessionId,
    senderRole: frame.senderRole,
    recipientRole: frame.recipientRole,
    sequence: frame.sequence,
  });
}

export function encryptFrame(session: SessionKeys, frame: PlainFrame): EncryptedFrame {
  if (frame.type !== 'message' || frame.sequence !== session.nextSequence) {
    throw new Error('Invalid output sequence');
  }
  const nonce = randomBytes(12);
  const metadata = {
    type: 'ciphertext' as const,
    version: 1 as const,
    room: session.room,
    sessionId: session.sessionId,
    senderRole: session.localRole,
    recipientRole: session.peerRole,
    sequence: frame.sequence,
  };
  const cipher = createCipheriv('aes-256-gcm', session.key, nonce);
  cipher.setAAD(aad(metadata));
  const ciphertext = Buffer.concat([cipher.update(frame.text, 'utf8'), cipher.final()]);
  session.nextSequence += 1;
  return {
    ...metadata,
    nonce,
    ciphertext,
    tag: cipher.getAuthTag(),
  };
}

export function decryptFrame(session: SessionKeys, envelope: EncryptedFrame): PlainFrame {
  if (
    envelope.type !== 'ciphertext' ||
    envelope.version !== 1 ||
    envelope.room !== session.room ||
    envelope.sessionId !== session.sessionId ||
    envelope.senderRole !== session.peerRole ||
    envelope.recipientRole !== session.localRole ||
    envelope.sequence !== session.seenSequences[envelope.senderRole] + 1
  ) {
    throw new Error('Rejected frame');
  }
  const decipher = createDecipheriv('aes-256-gcm', session.key, envelope.nonce);
  decipher.setAAD(aad(envelope));
  decipher.setAuthTag(envelope.tag);
  const text = Buffer.concat([
    decipher.update(Buffer.from(envelope.ciphertext)),
    decipher.final(),
  ]).toString('utf8');
  session.seenSequences[envelope.senderRole] = envelope.sequence;
  return { type: 'message', text, sequence: envelope.sequence };
}
