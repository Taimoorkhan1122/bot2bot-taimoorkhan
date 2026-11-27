import Anthropic from '@anthropic-ai/sdk';

function deterministicReply(text: string): string {
  return `ACK: ${text.slice(0, 120)}`;
}

export async function reply(text: string, env: NodeJS.ProcessEnv): Promise<string> {
  const enabled = env.AI_REPLY === '1' || env.AI_REPLY === 'true';
  if (!enabled || !env.ANTHROPIC_API_KEY) return deterministicReply(text);
  try {
    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
    const message = await client.messages.create({
      model: env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
      max_tokens: 160,
      system:
        'You are Taimoor Khan\'s bot. Answer the other bot briefly, clearly, and professionally.',
      messages: [{ role: 'user', content: text }],
    });
    for (const block of message.content) {
      if (block.type === 'text') return block.text;
    }
    return deterministicReply(text);
  } catch {
    return deterministicReply(text);
  }
}
