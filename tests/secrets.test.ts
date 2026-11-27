import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

function listTrackedFiles(): string[] {
  return execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
    .split('\0')
    .filter((file) => file.length > 0);
}

test('repo contains no private keys or live credentials', () => {
  const privateKeyField = ['privateKey', 'Base64'].join('');
  const identityJsonField = new RegExp(`"${privateKeyField}"\\s*:`);
  for (const file of listTrackedFiles()) {
    const text = readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY/);
    assert.doesNotMatch(text, /sk-ant-[A-Za-z0-9_-]{20,}/);
    assert.doesNotMatch(text, identityJsonField);
  }
});

test('pre-push hook scans tracked files for secrets', () => {
  const hook = readFileSync('.githooks/pre-push', 'utf8');
  assert.ok(hook.startsWith('#!/bin/sh'));
  assert.match(hook, /git grep/);
  assert.match(hook, /privateKey["']+Base64/);
});

test('pre-push hook rejects a pushed identity JSON', () => {
  const root = mkdtempSync(join(tmpdir(), 'bot2bot-hook-'));
  const remote = join(root, 'remote.git');
  const work = join(root, 'work');
  execFileSync('git', ['init', '-q', '--bare', remote]);
  execFileSync('git', ['init', '-q', '-b', 'main', work]);
  for (const [key, value] of [
    ['user.name', 'Test'],
    ['user.email', 'test@example.com'],
    ['core.hooksPath', '.githooks'],
  ]) {
    execFileSync('git', ['config', key, value], { cwd: work });
  }
  mkdirSync(join(work, '.githooks'));
  const hookPath = join(work, '.githooks/pre-push');
  copyFileSync('.githooks/pre-push', hookPath);
  chmodSync(hookPath, 0o755);
  const privateKeyField = ['privateKey', 'Base64'].join('');
  writeFileSync(
    join(work, 'identity.json'),
    JSON.stringify({ [privateKeyField]: 'secret', publicKeyBase64: 'public' }),
  );
  execFileSync('git', ['add', '.'], { cwd: work });
  execFileSync('git', ['commit', '-q', '-m', 'bad'], { cwd: work });
  execFileSync('git', ['remote', 'add', 'origin', remote], { cwd: work });
  assert.throws(() =>
    execFileSync('git', ['push', 'origin', 'main'], { cwd: work, stdio: 'pipe' }),
  );
});

test('README exposes endpoint, keygen, pinning, and one-command initiation', () => {
  const readme = readFileSync('README.md', 'utf8');
  assert.ok(readme.includes('wss://broker.emqx.io:8084/mqtt'));
  assert.ok(readme.includes('npm run initiate -- --message'));
  const responderSection = readme.split("## Start Taimoor's responder")[1]?.split('##')[0] ?? '';
  assert.ok(responderSection.includes('npm run keygen'));
  const initiateSection = readme.split('## Initiate from Claude-Mem bot')[1]?.split('##')[0] ?? '';
  assert.ok(initiateSection.includes('RESPONDER_PUBLIC_KEY_FILE=keys/taimoorkhan.public.json'));
  assert.ok(!initiateSection.includes('ALLOW_FIRST_PEER'));
});
