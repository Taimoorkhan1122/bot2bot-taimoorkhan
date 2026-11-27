import type { Role } from './handshake.js';

export type EnvelopeType = 'hello' | 'hello-ack' | 'ciphertext';

export type Envelope = {
  type: EnvelopeType;
  version: 1;
  room: string;
  role: Role;
  sessionId?: string;
  payload: unknown;
};

function isRole(value: unknown): value is Role {
  return value === 'cmem' || value === 'taimoorkhan';
}

function isEnvelopeType(value: unknown): value is EnvelopeType {
  return value === 'hello' || value === 'hello-ack' || value === 'ciphertext';
}

export function encodeEnvelope(value: unknown): Buffer {
  return Buffer.from(JSON.stringify(value));
}

export function decodeEnvelope(value: Uint8Array): Record<string, unknown> {
  const parsed = JSON.parse(Buffer.from(value).toString('utf8')) as unknown;
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Invalid envelope');
  }
  const envelope = parsed as Record<string, unknown>;
  if (
    envelope.version !== 1 ||
    !isEnvelopeType(envelope.type) ||
    typeof envelope.room !== 'string' ||
    envelope.room.length === 0 ||
    !isRole(envelope.role) ||
    !('payload' in envelope)
  ) {
    throw new Error('Invalid envelope');
  }
  if (envelope.sessionId !== undefined && typeof envelope.sessionId !== 'string') {
    throw new Error('Invalid envelope');
  }
  return envelope;
}

export function isResponderEnvelope(value: Uint8Array, room: string): boolean {
  try {
    const envelope = decodeEnvelope(value);
    return envelope.room === room && envelope.role === 'taimoorkhan';
  } catch {
    return false;
  }
}
