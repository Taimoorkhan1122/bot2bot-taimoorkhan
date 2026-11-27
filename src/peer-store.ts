import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { dirname } from 'node:path';

import { canonicalJson, parsePublicKey, type PublicKeyRecord } from './identity.js';

export type AuthorizePeerOptions = {
  peer: PublicKeyRecord;
  statePath: string;
  allowFirstPeer: boolean;
  pinnedPath?: string;
};

type PeerState = {
  peers: Record<string, PublicKeyRecord>;
};

function readState(path: string): PeerState {
  if (!existsSync(path)) return { peers: {} };
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as Partial<PeerState>;
  if (typeof parsed !== 'object' || parsed === null || typeof parsed.peers !== 'object' || parsed.peers === null) {
    throw new Error('Invalid peer state');
  }
  return { peers: parsed.peers as Record<string, PublicKeyRecord> };
}

function readPinned(path: string): PublicKeyRecord {
  return parsePublicKey(JSON.parse(readFileSync(path, 'utf8')) as unknown);
}

function saveState(path: string, state: PeerState): void {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeFileSync(path, `${canonicalJson(state).toString('utf8')}\n`, { mode: 0o600 });
  chmodSync(path, 0o600);
}

export async function authorizePeer(options: AuthorizePeerOptions): Promise<'accepted' | 'rejected'> {
  try {
    const peer = parsePublicKey(options.peer);
    if (options.pinnedPath) {
      const pinned = readPinned(options.pinnedPath);
      return pinned.publicKey === peer.publicKey ? 'accepted' : 'rejected';
    }
    const state = readState(options.statePath);
    if (state.peers[peer.publicKey]) return 'accepted';
    if (Object.keys(state.peers).length > 0 || !options.allowFirstPeer) return 'rejected';
    state.peers[peer.publicKey] = peer;
    saveState(options.statePath, state);
    return 'accepted';
  } catch {
    return 'rejected';
  }
}
