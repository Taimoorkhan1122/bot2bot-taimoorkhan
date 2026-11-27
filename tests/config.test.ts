import assert from 'node:assert/strict';
import { test } from 'node:test';

import { loadConfig } from '../src/config.js';

test('config parses booleans and defaults', () => {
  const config = loadConfig({ IDENTITY_KEY_FILE: '/tmp/key.json', ALLOW_FIRST_PEER: '1' });
  assert.equal(config.brokerUrl, 'wss://broker.emqx.io:8084/mqtt');
  assert.equal(config.roomId, 'taimoorkhan-cmem');
  assert.equal(config.allowFirstPeer, true);
  assert.equal(config.aiReply, false);
  assert.equal(config.responderPublicKeyPath, 'keys/taimoorkhan.public.json');
  assert.equal(
    loadConfig({
      IDENTITY_KEY_FILE: '/tmp/key.json',
      RESPONDER_PUBLIC_KEY_FILE: '/tmp/peer.json',
    }).responderPublicKeyPath,
    '/tmp/peer.json',
  );
});
