import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';

test('package scripts and ignore rules exist', () => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as {
    scripts: Record<string, string>;
  };
  assert.match(pkg.scripts.build, /tsc/);
  assert.match(pkg.scripts.test, /node --test/);
  const ignored = readFileSync('.gitignore', 'utf8');
  for (const entry of [
    '.env',
    '*.pem',
    'identity.json',
    '*identity*.json',
    'state/',
    'dist/',
    'node_modules/',
  ]) {
    assert.ok(ignored.includes(entry));
  }
});
