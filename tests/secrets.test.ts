import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

function listTrackedFiles(): string[] {
  return execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
    .split('\0')
    .filter((file) => file.length > 0);
}

test('repo contains no private keys or live credentials', () => {
  for (const file of listTrackedFiles()) {
    const text = readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY/);
    assert.doesNotMatch(text, /sk-ant-[A-Za-z0-9_-]{20,}/);
  }
});

test('README exposes endpoint and one-command initiation', () => {
  const readme = readFileSync('README.md', 'utf8');
  assert.ok(readme.includes('wss://broker.emqx.io:8084/mqtt'));
  assert.ok(readme.includes('npm run initiate -- --message'));
});
