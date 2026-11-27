import { keygenPathFromArgs, messageFromArgs } from './cli-args.js';
import { loadConfig } from './config.js';
import { ensureIdentity, initiate, startResponder } from './bot.js';
import { publicKeyJson } from './identity.js';

async function main(): Promise<void> {
  const [command, ...args] = process.argv.slice(2);
  const keygenPath = command === 'keygen' ? keygenPathFromArgs(args) : undefined;
  const config = loadConfig(
    keygenPath ? { ...process.env, IDENTITY_KEY_FILE: keygenPath } : process.env,
  );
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
