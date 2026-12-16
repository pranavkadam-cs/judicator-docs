/** Loopback-only, explicit offline UI preview. Never changes .env or starts a cloud session. */
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { once } from 'node:events';

const root = fileURLToPath(new URL('../', import.meta.url));
const host = '127.0.0.1';
async function available(port) {
  const probe = createServer();
  return new Promise(resolve => {
    probe.once('error', () => resolve(false));
    probe.listen(port, host, () => probe.close(() => resolve(true)));
  });
}
async function main() {
  let port = 8080;
  while (port <= 8099 && !(await available(port))) port++;
  if (port > 8099) throw new Error('No free preview port between 8080 and 8099. Close an older preview and retry.');
  const url = `http://${host}:${port}/login`;
  console.log('OFFLINE PREVIEW ONLY: no uploads to Supabase. Do not upload real evidence.');
  const server = spawn(process.execPath, ['scripts/start-dev.mjs', '--demo', '--host', host, '--port', String(port), '--strictPort'], {
    cwd: root,
    env: { ...process.env, VIGIL_ENABLE_SEPOLIA_RELAY: '0', VIGIL_SEED_CLOUD_FROM_LOCAL: '0', VIGIL_DEMO_MODE: '1' },
    stdio: 'inherit',
  });
  let ended = false;
  server.once('exit', () => { ended = true; });
  const completion = once(server, 'exit');
  const stop = () => { if (!ended) server.kill(); };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  try {
    let ready = false;
    const deadline = Date.now() + 120000;
    while (!ended && Date.now() < deadline) {
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
        if (response.ok && (await response.text()).includes('Vigil.OS')) { ready = true; break; }
      } catch { /* development server still starting */ }
      await delay(1000);
    }
    if (!ready) throw new Error('Vigil.OS did not become ready. Check the server messages above.');
    console.log(`\nPREVIEW READY: ${url}\nKeep this window open. Press Ctrl+C to stop.\n`);
    if (process.platform === 'win32' && !process.argv.includes('--no-open')) {
      const browser = spawn('cmd.exe', ['/d', '/c', 'start', '', url], { stdio: 'ignore', windowsHide: true });
      browser.on('error', () => console.log(`Open ${url} manually.`));
      browser.unref();
    }
    const [code] = await completion;
    process.exitCode = code ?? 0;
  } finally {
    stop();
  }
}
main().catch(error => { console.error(`PREVIEW STARTUP FAILED: ${error.message}`); process.exitCode = 1; });
