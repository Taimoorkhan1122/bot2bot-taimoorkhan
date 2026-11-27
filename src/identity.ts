import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign as cryptoSign,
  verify as cryptoVerify,
} from 'node:crypto';
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export type PublicKeyRecord = {
  type: 'ed25519';
  publicKey: string;
};

export type Identity = {
  privateKeyBase64: string;
  publicKeyBase64: string;
};

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Expected JSON object');
  }
  return value as UnknownRecord;
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`Invalid ${field}`);
  }
  return value;
}

export function canonicalJson(value: unknown): Buffer {
  if (Array.isArray(value)) {
    return Buffer.from(`[${value.map((item) => canonicalJson(item).toString('utf8')).join(',')}]`);
  }
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value as UnknownRecord)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item).toString('utf8')}`);
    return Buffer.from(`{${entries.join(',')}}`);
  }
  return Buffer.from(JSON.stringify(value));
}

export function generateIdentity(): Identity {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  return {
    privateKeyBase64: privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64'),
    publicKeyBase64: publicKey.export({ format: 'der', type: 'spki' }).toString('base64'),
  };
}

export function loadIdentity(path: string): Identity {
  const parsed = asRecord(JSON.parse(readFileSync(path, 'utf8')) as unknown);
  return {
    privateKeyBase64: requireString(parsed.privateKeyBase64, 'privateKeyBase64'),
    publicKeyBase64: requireString(parsed.publicKeyBase64, 'publicKeyBase64'),
  };
}

export function saveIdentity(path: string, identity: Identity): void {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeFileSync(path, `${JSON.stringify(identity, null, 2)}\n`, { mode: 0o600 });
  chmodSync(path, 0o600);
}

export function publicKeyJson(identity: Identity): PublicKeyRecord {
  return { type: 'ed25519', publicKey: identity.publicKeyBase64 };
}

export function parsePublicKey(value: unknown): PublicKeyRecord {
  const parsed = asRecord(value);
  if (parsed.type !== 'ed25519') {
    throw new Error('Unsupported key type');
  }
  const publicKey = requireString(parsed.publicKey, 'publicKey');
  createPublicKey({ key: Buffer.from(publicKey, 'base64'), format: 'der', type: 'spki' });
  return { type: 'ed25519', publicKey };
}

export function sign(identity: Identity, payload: Uint8Array): string {
  const privateKey = createPrivateKey({
    key: Buffer.from(identity.privateKeyBase64, 'base64'),
    format: 'der',
    type: 'pkcs8',
  });
  return cryptoSign(null, payload, privateKey).toString('base64url');
}

export function verify(publicKey: PublicKeyRecord, payload: Uint8Array, signature: string): boolean {
  try {
    const key = createPublicKey({
      key: Buffer.from(publicKey.publicKey, 'base64'),
      format: 'der',
      type: 'spki',
    });
    return cryptoVerify(null, payload, key, Buffer.from(signature, 'base64url'));
  } catch {
    return false;
  }
}
