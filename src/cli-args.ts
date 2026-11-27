const DEFAULT_MESSAGE = 'Hello from Claude-Mem bot';

export function keygenPathFromArgs(args: string[]): string | undefined {
  const index = args.indexOf('--out');
  if (index < 0) return undefined;
  const value = args[index + 1];
  return value && !value.startsWith('--') ? value : undefined;
}

export function messageFromArgs(args: string[]): string {
  const index = args.indexOf('--message');
  if (index < 0) return DEFAULT_MESSAGE;
  return args.slice(index + 1).join(' ') || DEFAULT_MESSAGE;
}
