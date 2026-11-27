import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';

import type { Config } from './config.js';
import { createHello, verifyHello, type HelloPacket, type Role } from './handshake.js';
import {
  generateIdentity,
  loadIdentity,
  parsePublicKey,
  saveIdentity,
  type Identity,
  type PublicKeyRecord,
} from './identity.js';
import { authorizePeer } from './peer-store.js';
import { decodeEnvelope, isResponderEnvelope, type Envelope } from './protocol.js';
import { reply } from './reply.js';
import {
  createEphemeral,
  decryptFrame,
  deriveSession,
  encryptFrame,
  setSessionContext,
  type EncryptedFrame,
  type SessionKeys,
} from './session.js';
import { connect, publish, type Client } from './transport.js';

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Expected object');
  }
  return value as UnknownRecord;
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string') throw new Error(`Invalid ${field}`);
  return value;
}

function requireRole(value: unknown): Role {
  if (value !== 'cmem' && value !== 'taimoorkhan') throw new Error('Invalid role');
  return value;
}

function parseHello(value: unknown): HelloPacket {
  const record = asRecord(value);
  return {
    type: 'hello',
    version: 1,
    role: requireRole(record.role),
    room: requireString(record.room, 'room'),
    publicKey: parsePublicKey(record.publicKey),
    ephemeralPublicKey: requireString(record.ephemeralPublicKey, 'ephemeralPublicKey'),
    nonce: requireString(record.nonce, 'nonce'),
    timestampMs: Number(record.timestampMs),
    signature: requireString(record.signature, 'signature'),
  };
}

function parseFrame(value: unknown): EncryptedFrame {
  const record = asRecord(value);
  if (record.version !== 1 || record.type !== 'ciphertext' || !Number.isFinite(record.sequence)) {
    throw new Error('Invalid frame');
  }
  return {
    type: 'ciphertext',
    version: 1,
    room: requireString(record.room, 'room'),
    sessionId: requireString(record.sessionId, 'sessionId'),
    senderRole: requireRole(record.senderRole),
    recipientRole: requireRole(record.recipientRole),
    sequence: Number(record.sequence),
    nonce: Buffer.from(requireString(record.nonce, 'nonce'), 'base64'),
    ciphertext: Buffer.from(requireString(record.ciphertext, 'ciphertext'), 'base64'),
    tag: Buffer.from(requireString(record.tag, 'tag'), 'base64'),
  };
}

function serializeFrame(frame: EncryptedFrame): UnknownRecord {
  return {
    ...frame,
    nonce: Buffer.from(frame.nonce).toString('base64'),
    ciphertext: Buffer.from(frame.ciphertext).toString('base64'),
    tag: Buffer.from(frame.tag).toString('base64'),
  };
}

export function ensureIdentity(config: Config): Identity {
  if (existsSync(config.identityKeyFile)) return loadIdentity(config.identityKeyFile);
  const identity = generateIdentity();
  saveIdentity(config.identityKeyFile, identity);
  return identity;
}

async function authorize(config: Config, peer: PublicKeyRecord): Promise<boolean> {
  return (
    (await authorizePeer({
      peer,
      statePath: config.statePath,
      pinnedPath: config.pinnedPath,
      allowFirstPeer: config.allowFirstPeer,
    })) === 'accepted'
  );
}

async function authorizeResponder(config: Config, peer: PublicKeyRecord): Promise<boolean> {
  return (
    (await authorizePeer({
      peer,
      statePath: config.statePath,
      pinnedPath: config.responderPublicKeyPath,
      allowFirstPeer: false,
    })) === 'accepted'
  );
}

function sessionFor(
  initiatorHello: HelloPacket,
  responderHello: HelloPacket,
  privateKey: Uint8Array,
): SessionKeys {
  const session = deriveSession(
    Buffer.from(initiatorHello.nonce, 'base64'),
    Buffer.from(responderHello.nonce, 'base64'),
    Buffer.from(initiatorHello.ephemeralPublicKey, 'base64'),
    Buffer.from(responderHello.ephemeralPublicKey, 'base64'),
    privateKey,
  );
  return session;
}

export async function startResponder(config: Config): Promise<void> {
  const identity = loadIdentity(config.identityKeyFile);
  const sessions = new Map<string, SessionKeys>();
  const client = await connect(config.roomId);
  client.on('message', (_topic, payload) => {
    void handleResponderMessage(config, client, identity, sessions, payload).catch((error: unknown) => {
      console.warn('[bot2bot] dropped message', error instanceof Error ? error.message : String(error));
    });
  });
  console.log(`[bot2bot] responder online in ${config.roomId}`);
}

async function handleResponderMessage(
  config: Config,
  client: Client,
  identity: Identity,
  sessions: Map<string, SessionKeys>,
  payload: Uint8Array,
): Promise<void> {
  const envelope = decodeEnvelope(payload) as unknown as Envelope;
  if (envelope.room !== config.roomId || envelope.role === 'taimoorkhan') return;

  if (envelope.type === 'hello') {
    const initiatorHello = parseHello(envelope.payload);
    if (!verifyHello(initiatorHello, Date.now(), config.roomId)) return;
    if (!(await authorize(config, initiatorHello.publicKey))) {
      console.warn('[bot2bot] rejected unknown peer');
      return;
    }
    const ephemeral = createEphemeral();
    const responderHello = createHello(
      identity,
      'taimoorkhan',
      config.roomId,
      ephemeral.publicKey,
      randomBytes(32),
      Date.now(),
    );
    const session = sessionFor(initiatorHello, responderHello, ephemeral.privateKey);
    setSessionContext(session, 'taimoorkhan', 'cmem', config.roomId);
    sessions.set(session.sessionId, session);
    publish(client, config.roomId, {
      type: 'hello-ack',
      version: 1,
      room: config.roomId,
      role: 'taimoorkhan',
      sessionId: session.sessionId,
      payload: responderHello,
    });
    console.log(`[bot2bot] session ${session.sessionId.slice(0, 12)} established`);
    return;
  }

  if (envelope.type === 'ciphertext') {
    const frame = parseFrame(envelope.payload);
    const session = sessions.get(envelope.sessionId ?? '');
    if (!session) return;
    const received = decryptFrame(session, frame);
    const response = await reply(received.text, process.env);
    const outgoing = encryptFrame(session, {
      type: 'message',
      text: response,
      sequence: session.nextSequence,
    });
    publish(client, config.roomId, {
      type: 'ciphertext',
      version: 1,
      room: config.roomId,
      role: 'taimoorkhan',
      sessionId: session.sessionId,
      payload: serializeFrame(outgoing),
    });
  }
}

export async function initiate(config: Config, message: string): Promise<string> {
  const identity = ensureIdentity(config);
  const ephemeral = createEphemeral();
  const initiatorHello = createHello(
    identity,
    'cmem',
    config.roomId,
    ephemeral.publicKey,
    randomBytes(32),
    Date.now(),
  );
  const client = await connect(config.roomId);
  const sessions = new Map<string, SessionKeys>();
  const result = await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('Timed out waiting for reply'));
    }, 30_000);
    const cleanup = (): void => {
      clearTimeout(timer);
      client.off('message', onMessage);
      client.end(true);
    };
    const onMessage = (_topic: string, payload: Uint8Array): void => {
      void (async () => {
        try {
          if (!isResponderEnvelope(payload, config.roomId)) return;
          const envelope = decodeEnvelope(payload) as unknown as Envelope;
          if (envelope.type === 'hello-ack') {
            const responderHello = parseHello(envelope.payload);
            if (!verifyHello(responderHello, Date.now(), config.roomId)) return;
            if (!(await authorizeResponder(config, responderHello.publicKey))) return;
            const session = sessionFor(initiatorHello, responderHello, ephemeral.privateKey);
            setSessionContext(session, 'cmem', 'taimoorkhan', config.roomId);
            sessions.set(session.sessionId, session);
            const outgoing = encryptFrame(session, {
              type: 'message',
              text: message,
              sequence: 0,
            });
            publish(client, config.roomId, {
              type: 'ciphertext',
              version: 1,
              room: config.roomId,
              role: 'cmem',
              sessionId: session.sessionId,
              payload: serializeFrame(outgoing),
            });
            return;
          }
          if (envelope.type === 'ciphertext') {
            const frame = parseFrame(envelope.payload);
            const session = sessions.get(envelope.sessionId ?? '');
            if (!session) return;
            const received = decryptFrame(session, frame);
            cleanup();
            resolve(received.text);
          }
        } catch (error: unknown) {
          console.warn(
            '[bot2bot] dropped responder packet',
            error instanceof Error ? error.message : String(error),
          );
        }
      })();
    };
    client.on('message', onMessage);
    publish(client, config.roomId, {
      type: 'hello',
      version: 1,
      room: config.roomId,
      role: 'cmem',
      payload: initiatorHello,
    });
  });
  return result;
}
