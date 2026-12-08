'use strict';
/* H3 Studio guard
 * Keeps server.js alive on http://127.0.0.1:8899
 * - one guard instance only (lock port 18899)
 * - if 8899 already serves H3 Studio -> do nothing
 * - if server.js dies -> restart it after 1.5s
 * - if server hangs for >25s -> kill and restart
 * - if 8899 is held by another program -> wait and log (never touch it)
 * ASCII-only on purpose: logs stay readable under any console code page.
 */
const fs = require('fs');
const http = require('http');
const https = require('https');
const net = require('net');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const ROOT = __dirname;
const PORT = 8899;
const LOCK_PORT = 18899;
const LOG = path.join(ROOT, 'guard.log');
const SERVER = path.join(ROOT, 'server.js');
const GUARD_PID = path.join(ROOT, 'guard.pid');
const SERVER_PID = path.join(ROOT, 'server.pid');

/* 8766 生成控制台：由本守护进程顺带保活（旧计划任务 H3ConsoleGuard 每分钟启动一个，
 * 在 Windows 上会重复绑定同一端口，导致任务/成片状态错乱，已停用）。 */
const CONSOLE_PORT = 8766;
const CONSOLE_SCRIPT = 'D:\\DeepSeek\\replicate\\ui\\server.py';
const CONSOLE_PYTHON = path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python312', 'pythonw.exe');
const CONSOLE_PID = path.join(ROOT, 'console.pid');

/* 公网隧道看门狗：keeper 自己卡死时（进程活着但不再重建），由 guard 负责杀掉重启 */
const PUBLIC_URL_FILE = path.join(ROOT, 'public-url.txt');
const PUBLIC_KEEPER = path.join(ROOT, 'public-keeper.js');

/* 8012 对标拆解服务：计划任务 CodexVideoWorkbench 没有触发器，进程退出后不会自动起，
 * 由 guard 探活 + 自动拉起，避免“抽帧用不了 / 历史读取失败”。 */
const ANALYSIS_PORT = 8012;
const ANALYSIS_TASK = 'CodexVideoWorkbench';

let child = null;
let lastOk = Date.now();
let lastForeignWarn = 0;
let wrotePid = false;
let consoleStarting = false;
let consoleWarnAt = 0;
let consoleFails = 0;
let consoleLastRestart = 0;
let pubFails = 0;
let pubLastRestart = 0;
let anFails = 0;
let anLastRestart = 0;

function log(msg) {
  const line = '[' + new Date().toISOString().replace('T', ' ').slice(0, 19) + '] ' + msg + '\r\n';
  try {
    if (fs.existsSync(LOG) && fs.statSync(LOG).size > 2 * 1024 * 1024) {
      fs.writeFileSync(LOG, line, 'utf8');
    } else {
      fs.appendFileSync(LOG, line, 'utf8');
    }
  } catch (e) { /* ignore */ }
}

function ping(cb) {
  const req = http.get({
    host: '127.0.0.1',
    port: PORT,
    path: '/api/ping',
    timeout: 2000,
    headers: { 'Cache-Control': 'no-store' }
  }, (res) => {
    let body = '';
    res.on('data', (chunk) => {
      body += chunk;
      if (body.length > 8192) { res.destroy(); cb(false); }
    });
    res.on('end', () => {
      try { cb(JSON.parse(body).app === 'H3-Studio'); } catch (e) { cb(false); }
    });
  });
  req.on('error', () => cb(false));
  req.on('timeout', () => { req.destroy(); cb(false); });
}

function portBusy(cb) {
  const socket = net.connect({ host: '127.0.0.1', port: PORT });
  let done = false;
  const finish = (value) => {
    if (done) return;
    done = true;
    try { socket.destroy(); } catch (e) { /* ignore */ }
    cb(value);
  };
  socket.setTimeout(800);
  socket.once('connect', () => finish(true));
  socket.once('timeout', () => finish(false));
  socket.once('error', () => finish(false));
}

function startServer() {
  if (child) return;
  lastOk = Date.now();
  log('starting server.js');
  child = spawn(process.execPath, [SERVER], {
    cwd: ROOT,
    env: Object.assign({}, process.env, { PORT: String(PORT) }),
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe']
  });
  try { fs.writeFileSync(SERVER_PID, String(child.pid), 'utf8'); } catch (e) { /* ignore */ }
  child.stdout.on('data', (chunk) => log('[server] ' + String(chunk).trim()));
  child.stderr.on('data', (chunk) => log('[server:err] ' + String(chunk).trim()));
  child.on('error', (err) => log('spawn error: ' + err.message));
  child.on('exit', (code, signal) => {
    log('server exited code=' + code + ' signal=' + signal);
    child = null;
    try { fs.unlinkSync(SERVER_PID); } catch (e) { /* ignore */ }
    setTimeout(tick, 1500);
  });
}

function tick() {
  ping((ok) => {
    if (ok) { lastOk = Date.now(); return; }
    if (child) {
      if (Date.now() - lastOk > 25000) {
        log('server unresponsive for 25s, killing pid ' + child.pid);
        lastOk = Date.now();
        try { child.kill(); } catch (e) { /* ignore */ }
      }
      return;
    }
    portBusy((busy) => {
      if (busy) {
        if (Date.now() - lastForeignWarn > 60000) {
          lastForeignWarn = Date.now();
          log('port ' + PORT + ' is held by another program (not H3 Studio); waiting...');
        }
        return;
      }
      startServer();
    });
  });
}

function consoleProcessIds() {
  try {
    const r = spawnSync('powershell.exe', ['-NoProfile', '-Command',
      "Get-CimInstance Win32_Process | Where-Object { $_.Name -like 'python*' -and $_.CommandLine -like '*replicate\\ui\\server.py*' } | ForEach-Object { $_.ProcessId }"
    ], { encoding: 'utf8', windowsHide: true, timeout: 20000 });
    return (r.stdout || '').split(/\s+/).map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0);
  } catch (e) { return []; }
}

function checkConsole() {
  const req = http.get({ host: '127.0.0.1', port: CONSOLE_PORT, path: '/api/tasks', timeout: 5000 }, (res) => {
    res.resume();
    if (res.statusCode === 200) { consoleFails = 0; return; }
    consoleFail('http ' + res.statusCode);
  });
  req.on('error', (err) => consoleFail('unreachable: ' + err.message));
  req.on('timeout', () => { req.destroy(); });
}

function consoleFail(reason) {
  consoleFails += 1;
  log('console ' + reason + ' (fail ' + consoleFails + ')');
  const running = consoleProcessIds();
  if (running.length === 0) { startConsole(); return; }
  // 进程还在但接口不应答：连续 3 次才判定为卡死，杀掉全部实例并只重启一个
  if (consoleFails >= 3) restartConsole(reason);
}

function restartConsole(reason) {
  if (Date.now() - consoleLastRestart < 180000) return;
  consoleLastRestart = Date.now();
  consoleFails = 0;
  const pids = consoleProcessIds();
  log('console stuck (' + reason + '): killing ' + pids.length + ' instance(s), then starting one fresh');
  pids.forEach((pid) => {
    try { spawnSync('taskkill', ['/PID', String(pid), '/F'], { windowsHide: true, stdio: 'ignore' }); } catch (e) { /* ignore */ }
  });
  setTimeout(() => {
    consoleWarnAt = 0;
    consoleStarting = false;
    startConsole();
  }, 2500);
}

function startConsole() {
  if (consoleStarting) return;
  if (Date.now() - consoleWarnAt < 60000) return;
  consoleWarnAt = Date.now();
  if (!fs.existsSync(CONSOLE_SCRIPT)) { log('console script missing: ' + CONSOLE_SCRIPT); return; }
  if (consoleProcessIds().length > 0) { log('console process already exists, not starting another'); return; }
  const py = fs.existsSync(CONSOLE_PYTHON) ? CONSOLE_PYTHON : 'pythonw';
  try {
    const c = spawn(py, [CONSOLE_SCRIPT], {
      cwd: path.dirname(CONSOLE_SCRIPT),
      windowsHide: true,
      detached: true,
      stdio: 'ignore'
    });
    c.on('error', (err) => log('console spawn error: ' + err.message));
    try { fs.writeFileSync(CONSOLE_PID, String(c.pid), 'utf8'); } catch (e) { /* ignore */ }
    c.unref();
    consoleStarting = true;
    log('console down, started pid=' + c.pid);
    setTimeout(() => { consoleStarting = false; }, 30000);
  } catch (e) {
    log('console start failed: ' + e.message);
  }
}

function publicKeeperPids() {
  try {
    const r = spawnSync('powershell.exe', ['-NoProfile', '-Command',
      "Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'node.exe' -and $_.CommandLine -like '*public-keeper.js*') -or ($_.Name -like 'cloudflared*' -and $_.CommandLine -like '*127.0.0.1:8899*') } | ForEach-Object { $_.ProcessId }"
    ], { encoding: 'utf8', windowsHide: true, timeout: 20000 });
    return (r.stdout || '').split(/\s+/).map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0);
  } catch (e) { return []; }
}

function restartPublicTunnel(reason) {
  if (Date.now() - pubLastRestart < 180000) return;
  pubLastRestart = Date.now();
  pubFails = 0;
  const pids = publicKeeperPids();
  log('public tunnel stuck (' + reason + '): killing ' + pids.length + ' process(es), restarting keeper');
  pids.forEach((pid) => {
    try { spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); } catch (e) { /* ignore */ }
  });
  setTimeout(() => {
    try {
      const c = spawn(process.execPath, [PUBLIC_KEEPER], {
        cwd: ROOT, windowsHide: true, detached: true, stdio: 'ignore'
      });
      c.on('error', (err) => log('public keeper spawn error: ' + err.message));
      c.unref();
      log('public keeper started pid=' + c.pid);
    } catch (e) { log('public keeper start failed: ' + e.message); }
  }, 2500);
}

function publicTunnelCheck() {
  // 本地站点不健康时先别动隧道
  const local = http.get({ host: '127.0.0.1', port: PORT, path: '/api/ping', timeout: 3000 }, (res) => {
    res.resume();
    if (res.statusCode !== 200) return;
    let url = '';
    try { url = fs.readFileSync(PUBLIC_URL_FILE, 'utf8').trim(); } catch (e) { return; }
    if (!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i.test(url)) return;
    const req = https.get(url + '/login', { timeout: 12000 }, (r2) => {
      r2.resume();
      if (r2.statusCode === 200) { pubFails = 0; return; }
      pubFails += 1;
      log('public tunnel http ' + r2.statusCode + ' (fail ' + pubFails + ')');
      if (pubFails >= 3) restartPublicTunnel('public http ' + r2.statusCode);
    });
    req.on('error', (err) => {
      pubFails += 1;
      log('public tunnel error: ' + err.message + ' (fail ' + pubFails + ')');
      if (pubFails >= 3) restartPublicTunnel('public unreachable');
    });
    req.on('timeout', () => req.destroy());
  });
  local.on('error', () => { /* local site down; guard handles it */ });
  local.on('timeout', () => local.destroy());
}

function analysisProcessIds() {
  try {
    const r = spawnSync('powershell.exe', ['-NoProfile', '-Command',
      "Get-CimInstance Win32_Process | Where-Object { $_.Name -like 'python*' -and $_.CommandLine -like '*uvicorn*server:app*8012*' } | ForEach-Object { $_.ProcessId }"
    ], { encoding: 'utf8', windowsHide: true, timeout: 20000 });
    return (r.stdout || '').split(/\s+/).map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0);
  } catch (e) { return []; }
}

function restartAnalysis(reason) {
  if (Date.now() - anLastRestart < 180000) return;
  anLastRestart = Date.now();
  anFails = 0;
  const pids = analysisProcessIds();
  log('analysis service stuck (' + reason + '): killing ' + pids.length + ' process(es), starting task');
  pids.forEach((pid) => {
    try { spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); } catch (e) { /* ignore */ }
  });
  setTimeout(() => {
    try {
      const r = spawnSync('schtasks', ['/Run', '/TN', ANALYSIS_TASK], { encoding: 'utf8', windowsHide: true, timeout: 20000 });
      log('analysis task start exit=' + r.status);
    } catch (e) { log('analysis task start failed: ' + e.message); }
  }, 2000);
}

function checkAnalysis() {
  const req = http.get({ host: '127.0.0.1', port: ANALYSIS_PORT, path: '/openapi.json', timeout: 6000 }, (res) => {
    res.resume();
    if (res.statusCode === 200) { anFails = 0; return; }
    anFails += 1;
    log('analysis http ' + res.statusCode + ' (fail ' + anFails + ')');
    if (anFails >= 2) restartAnalysis('http ' + res.statusCode);
  });
  req.on('error', (err) => {
    anFails += 1;
    log('analysis unreachable: ' + err.message + ' (fail ' + anFails + ')');
    if (anFails >= 2) restartAnalysis('unreachable');
  });
  req.on('timeout', () => { req.destroy(); });
}

function main() {
  try { fs.writeFileSync(GUARD_PID, String(process.pid), 'utf8'); wrotePid = true; } catch (e) { /* ignore */ }
  log('guard started pid=' + process.pid + ' node=' + process.version);
  tick();
  setInterval(tick, 3000);
  checkConsole();
  setInterval(checkConsole, 60000);
  publicTunnelCheck();
  setInterval(publicTunnelCheck, 60000);
  setTimeout(function () {
    if (publicKeeperPids().length === 0) restartPublicTunnel('keeper missing at startup');
  }, 20000);
  checkAnalysis();
  setInterval(checkAnalysis, 60000);
  setTimeout(function () {
    if (analysisProcessIds().length === 0) restartAnalysis('analysis missing at startup');
  }, 15000);
}

process.on('exit', () => {
  if (wrotePid) { try { fs.unlinkSync(GUARD_PID); } catch (e) { /* ignore */ } }
  try { if (child) fs.unlinkSync(SERVER_PID); } catch (e) { /* ignore */ }
});

/* single instance: bind a private loopback lock port */
const lock = net.createServer();
lock.once('error', (err) => {
  log('another guard is already running (lock port ' + LOCK_PORT + ': ' + err.code + '), exit');
  process.exit(0);
});
lock.listen(LOCK_PORT, '127.0.0.1', main);
