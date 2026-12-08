'use strict';

const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');

const local = 'http://127.0.0.1:8899';
const root = __dirname;
const logPath = path.join(root, 'public-tunnel.log');
const urlPath = path.join(root, 'public-url.txt');
const childPidPath = path.join(root, 'public-tunnel.pid');
const keeperPidPath = path.join(root, 'public-keeper.pid');
const cfDir = path.join(process.env.USERPROFILE || '', 'OneDrive', '文档', 'ChatGPT', 'DeepSeek 2', 'deepseek-harness', 'tools');
const cfExe = [process.env.H3_CLOUDFLARED, path.join(cfDir, 'cloudflared-new.exe'), path.join(cfDir, 'cloudflared.exe')].find(p => p && fs.existsSync(p)) || 'cloudflared';

let current;
let retryTimer;
let cfAvailableAt = 0;
let attempts = 0;
let stopping = false;

function log(message) {
  const line = `[${new Date().toISOString()}] ${message}\r\n`;
  try {
    if (fs.existsSync(logPath) && fs.statSync(logPath).size > 2 * 1024 * 1024) fs.writeFileSync(logPath, line);
    else fs.appendFileSync(logPath, line);
  } catch (err) { console.error(err.message); }
}

function replaceFile(target, data) {
  const temporary = `${target}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, data, 'utf8');
  fs.renameSync(temporary, target);
}

async function healthy(base) {
  try {
    const r = await fetch(base + '/api/ping', {
      redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: { Origin: 'https://cmz189.github.io', Accept: 'application/json' },
    });
    if (!r.ok || !r.headers.get('content-type')?.includes('application/json')) return false;
    const ping = await r.json();
    return ping.ok === true && ping.app === 'H3-Studio';
  } catch { return false; }
}

function publish(run) {
  replaceFile(path.join(root, 'public-url.json'), JSON.stringify({ url: run.url, updatedAt: new Date().toISOString(), target: local }, null, 2));
  replaceFile(urlPath, run.url + '\r\n');
  run.published = true;
  attempts = 0;
  log('Verified public URL: ' + run.url);
  const p = spawn(process.execPath, [path.join(root, 'update-pages-link.js')], { cwd: root, windowsHide: true, detached: true, stdio: 'ignore' });
  p.on('error', err => log('Pages updater: ' + err.message));
  p.unref();
}

async function monitor(run) {
  if (current !== run || run.checking) return;
  run.checking = true;
  try {
    if (!run.url) {
      if (Date.now() - run.started > 90000) { log(run.provider + ' did not announce an address'); run.proc.kill(); }
      return;
    }
    const ok = await healthy(run.url);
    if (current !== run) return;
    if (ok) {
      run.fails = 0;
      if (!run.published) publish(run);
    } else if (await healthy(local) && current === run) {
      log(`${run.provider} public check failed (${++run.fails}/4)`);
      if (run.fails >= 4) run.proc.kill();
    }
  } catch (err) { log('Route update: ' + err.message); }
  finally { run.checking = false; }
}

function start(provider) {
  if (stopping || current) return;
  const ssh = provider === 'serveo';
  const args = ssh ? [
    '-T', '-o', 'PreferredAuthentications=keyboard-interactive', '-o', 'StrictHostKeyChecking=yes',
    '-o', 'ConnectTimeout=12', '-o', 'ExitOnForwardFailure=yes', '-o', 'ServerAliveInterval=20',
    '-o', 'ServerAliveCountMax=3', '-R', '80:127.0.0.1:8899', 'serveo.net',
  ] : ['tunnel', '--no-autoupdate', '--protocol', 'http2', '--edge-ip-version', '4', '--url', local];
  const proc = spawn(ssh ? 'ssh.exe' : cfExe, args, { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const run = { proc, provider, url: '', started: Date.now(), fails: 0, checking: false, published: false };
  current = run;
  log(`Starting ${provider} pid=${proc.pid || 'unavailable'}`);
  if (proc.pid) replaceFile(childPidPath, String(proc.pid));
  const urlPattern = ssh ? /https:\/\/[a-z0-9-]+\.serveousercontent\.com\b/i : /https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/i;
  for (const stream of [proc.stdout, proc.stderr]) {
    let tail = '';
    stream.on('data', chunk => {
      if (current !== run) return;
      tail = (tail + chunk).slice(-8192);
      if (!ssh && /429 Too Many Requests|error code:\s*1015/i.test(tail)) cfAvailableAt = Date.now() + 30 * 60000;
      const match = tail.match(urlPattern);
      if (match && !run.url) { run.url = match[0].toLowerCase(); log('Checking ' + run.url); void monitor(run); }
    });
  }
  run.timer = setInterval(() => { void monitor(run); }, 25000);
  proc.on('error', err => log(`${provider}: ${err.message}`));
  proc.once('close', (code, signal) => {
    clearInterval(run.timer);
    if (current !== run) return;
    current = null;
    if (fs.existsSync(childPidPath) && fs.readFileSync(childPidPath, 'utf8') === String(proc.pid)) fs.unlinkSync(childPidPath);
    if (stopping) return;
    const next = ssh && !run.published && Date.now() >= cfAvailableAt ? 'cloudflare' : 'serveo';
    const delay = Math.min(300000, 10000 * 2 ** Math.min(attempts++, 5));
    log(`${provider} closed (${code ?? signal}); retry ${next} in ${delay / 1000}s`);
    retryTimer = setTimeout(() => start(next), delay);
  });
}

const lock = net.createServer(socket => socket.end());
lock.once('error', err => { if (err.code !== 'EADDRINUSE') { log('Keeper lock: ' + err.message); process.exitCode = 1; } });
lock.listen(18898, '127.0.0.1', () => {
  replaceFile(keeperPidPath, String(process.pid));
  log('Keeper started pid=' + process.pid);
  start('serveo');
});
function stop() {
  stopping = true;
  clearTimeout(retryTimer);
  if (current) current.proc.kill();
  if (lock.listening) lock.close();
  if (fs.existsSync(keeperPidPath) && fs.readFileSync(keeperPidPath, 'utf8') === String(process.pid)) fs.unlinkSync(keeperPidPath);
}
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
