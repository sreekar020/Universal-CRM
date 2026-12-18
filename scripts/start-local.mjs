// Launch a separate Expo server for the local DB. Never alter the hosted .env.
import { execFileSync, spawn } from 'node:child_process';
const args = process.argv.slice(2);
const emulator = args.includes('--emulator');
const status = JSON.parse(
  execFileSync('npx', ['supabase', 'status', '-o', 'json'], {
    shell: process.platform === 'win32',
    stdio: ['ignore', 'pipe', 'ignore'],
  }),
);
if (
  status.API_URL !== 'http://127.0.0.1:54321' ||
  !status.PUBLISHABLE_KEY?.startsWith('sb_publishable_')
) {
  throw new Error('Start the isolated local Supabase stack first.');
}
const env = {
  ...process.env,
  EXPO_NO_DOTENV: '1',
  EXPO_PUBLIC_SUPABASE_URL: emulator ? 'http://10.0.2.2:54321' : status.API_URL,
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY,
  EXPO_PUBLIC_RECOVERY_MODE: 'otp',
};
console.log('Using local Supabase at', env.EXPO_PUBLIC_SUPABASE_URL);
if (!args.includes('--check')) {
  const child = spawn(
    process.execPath,
    ['node_modules/expo/bin/cli', 'start', '--clear', '--port', '8082'],
    { stdio: 'inherit', env },
  );
  child.on('exit', (code) => {
    process.exitCode = code ?? 1;
  });
}
