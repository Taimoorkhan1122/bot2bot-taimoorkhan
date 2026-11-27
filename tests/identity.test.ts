import assert from 'node:assert/strict';
import { test } from 'node:test';

import { generateIdentity, publicKeyJson, sign, verify } from '../src/identity.js';
import { createHello, verifyHello } from '../src/handshake.js';

test('identity signs and verifies; stale hello rejected', () => {
  const a = generateIdentity();
  const payload = Buffer.from('hello');
  assert.equal(verify(publicKeyJson(a), payload, sign(a, payload)), true);
  const tampered = Buffer.from('hellX');
  assert.equal(verify(publicKeyJson(a), tampered, sign(a, payload)), false);
  const hello = createHello(
    a,
    'cmem',
    'bot2bot-test-local',
    Buffer.alloc(32, 7),
    Buffer.alloc(32, 8),
    Date.now(),
  );
  assert.equal(verifyHello(hello, Date.now()), true);
  assert.equal(verifyHello(hello, Date.now() + 6 * 60_000), false);
  assert.equal(verifyHello(hello, Date.now() - 6 * 60_000), false);
});

test('hello rejects non-finite timestamp and wrong room', () => {
  const identity = generateIdentity();
  const hello = createHello(
    identity,
    'cmem',
    'bot2bot-test-local',
    Buffer.alloc(32, 7),
    Buffer.alloc(32, 8),
    Date.now(),
  );
  assert.equal(verifyHello({ ...hello, timestampMs: Number.NaN }, Date.now()), false);
  assert.equal(verifyHello(hello, Date.now(), 'other-room'), false);
  assert.equal(verifyHello(hello, Date.now(), 'bot2bot-test-local'), true);
});
