import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { keygenPathFromArgs, messageFromArgs } from '../src/cli-args.js';

test('keygen honors --out without IDENTITY_KEY_FILE', () => {
  const output = join(mkdtempSync(join(tmpdir(), 'bot2bot-keygen-')), 'identity.json');
  const stdout = execFileSync('node', ['dist/src/cli.js', 'keygen', '--out', output], {
    cwd: process.cwd(),
    env: { ...process.env, IDENTITY_KEY_FILE: '' },
    encoding: 'utf8',
  });
  assert.ok(existsSync(output));
  assert.match(stdout, /"type":"ed25519"/);
});

test('CLI helpers parse keygen path and multi-word message', () => {
  assert.equal(keygenPathFromArgs(['--out', '/tmp/identity.json']), '/tmp/identity.json');
  assert.equal(keygenPathFromArgs(['--message', 'hello']), undefined);
  assert.equal(messageFromArgs(['--message', 'hello', 'from', 'cmem']), 'hello from cmem');
});
