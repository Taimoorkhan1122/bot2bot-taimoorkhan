import assert from 'node:assert/strict';
import { test } from 'node:test';

import { generateIdentity } from '../src/identity.js';
import {
  createEphemeral,
  decryptFrame,
  deriveSession,
  encryptFrame,
  setSessionContext,
} from '../src/session.js';

test('session encrypts, decrypts, rejects tamper and replay', () => {
  generateIdentity();
  const aEph = createEphemeral();
  const bEph = createEphemeral();
  const aNonce = Buffer.alloc(32, 1);
  const bNonce = Buffer.alloc(32, 2);
  const aSession = deriveSession(
    aNonce,
    bNonce,
    aEph.publicKey,
    bEph.publicKey,
    aEph.privateKey,
  );
  const bSession = deriveSession(
    aNonce,
    bNonce,
    aEph.publicKey,
    bEph.publicKey,
    bEph.privateKey,
  );
  setSessionContext(bSession, 'taimoorkhan', 'cmem', 'bot2bot-test-local');
  setSessionContext(aSession, 'cmem', 'taimoorkhan', 'bot2bot-test-local');
  const frame = encryptFrame(aSession, { type: 'message', text: 'secret', sequence: 0 });
  assert.equal(decryptFrame(bSession, frame).text, 'secret');
  const replay = structuredClone(frame);
  assert.throws(() => decryptFrame(bSession, replay));
  const aadSession = deriveSession(
    aNonce,
    bNonce,
    aEph.publicKey,
    bEph.publicKey,
    bEph.privateKey,
  );
  setSessionContext(aadSession, 'taimoorkhan', 'cmem', 'other-room');
  const aadTampered = structuredClone(frame);
  aadTampered.room = 'other-room';
  assert.throws(() => decryptFrame(aadSession, aadTampered));
  const bSession2 = deriveSession(
    aNonce,
    bNonce,
    aEph.publicKey,
    bEph.publicKey,
    bEph.privateKey,
  );
  setSessionContext(bSession2, 'taimoorkhan', 'cmem', 'bot2bot-test-local');
  frame.ciphertext[0] ^= 1;
  assert.throws(() => decryptFrame(bSession2, frame));
});
