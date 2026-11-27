export type Config = {
  brokerUrl: string;
  roomId: string;
  identityKeyFile: string;
  statePath: string;
  pinnedPath?: string;
  responderPublicKeyPath: string;
  allowFirstPeer: boolean;
  aiReply: boolean;
  anthropicModel: string;
};

export const BROKER_URL = 'wss://broker.emqx.io:8084/mqtt';

function parseFlag(value: string | undefined): boolean {
  return value === '1' || value === 'true';
}

function required(value: string | undefined, field: string): string {
  if (!value) throw new Error(`${field} is required`);
  return value;
}

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  return {
    brokerUrl: BROKER_URL,
    roomId: env.ROOM_ID || 'taimoorkhan-cmem',
    identityKeyFile: required(env.IDENTITY_KEY_FILE, 'IDENTITY_KEY_FILE'),
    statePath: env.PEER_STATE_FILE || 'state/known-peers.json',
    pinnedPath: env.PEER_PUBLIC_KEY_FILE || undefined,
    responderPublicKeyPath: env.RESPONDER_PUBLIC_KEY_FILE || 'keys/taimoorkhan.public.json',
    allowFirstPeer: parseFlag(env.ALLOW_FIRST_PEER),
    aiReply: parseFlag(env.AI_REPLY),
    anthropicModel: env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
  };
}
