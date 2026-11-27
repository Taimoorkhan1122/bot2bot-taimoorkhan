import assert from 'node:assert/strict';
import { test } from 'node:test';

import { encodeEnvelope, isResponderEnvelope } from '../src/protocol.js';

test('responder envelope filter drops junk, wrong room, and wrong role', () => {
  assert.equal(isResponderEnvelope(Buffer.from('not json'), 'room'), false);
  assert.equal(
    isResponderEnvelope(
      encodeEnvelope({ type: 'hello-ack', version: 1, room: 'other', role: 'taimoorkhan', payload: {} }),
      'room',
    ),
    false,
  );
  assert.equal(
    isResponderEnvelope(
      encodeEnvelope({ type: 'hello-ack', version: 1, room: 'room', role: 'cmem', payload: {} }),
      'room',
    ),
    false,
  );
  assert.equal(
    isResponderEnvelope(
      encodeEnvelope({ type: 'hello-ack', version: 1, room: 'room', role: 'taimoorkhan', payload: {} }),
      'room',
    ),
    true,
  );
});
