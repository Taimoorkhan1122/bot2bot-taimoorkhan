import { loadConfig } from './config.js';
import { ensureIdentity, initiate, startResponder } from './bot.js';
import { publicKeyJson } from './identity.js';

function messageFromArgs(args: string[]): string {
  const flagIndex = args.indexOf('--message');
  if (flagIndex >= 0 && args[flagIndex + 1]) return args[flagIndex + 1];
  return 'Hello from Claude-Mem bot';
}

async function main(): Promise<void> {
  const [command, ...args] = process.argv.slice(2);
  const config = loadConfig(process.env);
  if (command === 'keygen') {
    const identity = ensureIdentity(config);
    console.log(`[bot2bot] identity: ${config.identityKeyFile}`);
    console.log(JSON.stringify(publicKeyJson(identity)));
    return;
  }
  if (command === 'start') {
    await startResponder(config);
    return;
  }
  if (command === 'initiate') {
    const response = await initiate(config, messageFromArgs(args));
    console.log(response);
    return;
  }
  throw new Error(`Unknown command: ${command ?? '(none)'}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
