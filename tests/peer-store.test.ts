import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { generateIdentity, publicKeyJson } from '../src/identity.js';
import { authorizePeer } from '../src/peer-store.js';

function makeTempPath(): string {
  return join(mkdtempSync(join(tmpdir(), 'bot2bot-peer-')), 'known-peers.json');
}

test('unknown peer rejected by default and pinned on first accept', async () => {
  const identity = generateIdentity();
  const peer = publicKeyJson(identity);
  const statePath = makeTempPath();
  assert.equal(await authorizePeer({ peer, statePath, allowFirstPeer: false }), 'rejected');
  assert.equal(await authorizePeer({ peer, statePath, allowFirstPeer: true }), 'accepted');
  assert.equal(await authorizePeer({ peer, statePath, allowFirstPeer: false }), 'accepted');
});
