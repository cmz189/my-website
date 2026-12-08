'use strict';
/* 把当前公网隧道地址写进 GitHub Pages 的固定入口页：/h3/
 * 固定入口（分享用，永不改变）：https://cmz189.github.io/my-website/h3/
 * 仓库：cmz189/my-website 的 gh-pages 分支；依赖本机已保存的 git 凭据。
 * 由 public-keeper.js 在隧道地址变化时自动调用；也可以手动 node update-pages-link.js
 * 只做一件事：更新 h3/index.html 里的跳转目标并 push。失败只写日志，不影响隧道。
 */
const fs = require('fs');
const https = require('https');
const net = require('net');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = __dirname;
const REPO = path.join(ROOT, '.pages-repo');
const URL_FILE = path.join(ROOT, 'public-url.txt');
const STABLE_FILE = path.join(ROOT, 'stable-url.txt');
const LAST_FILE = path.join(ROOT, 'pages-last-url.txt');
const LOG = path.join(ROOT, 'pages-link.log');
const STABLE_URL = 'https://cmz189.github.io/my-website/h3/';
const REMOTE = 'https://github.com/cmz189/my-website.git';

function log(msg) {
  const line = '[' + new Date().toISOString().replace('T', ' ').slice(0, 19) + '] ' + msg + '\r\n';
  try {
    if (fs.existsSync(LOG) && fs.statSync(LOG).size > 1024 * 1024) fs.writeFileSync(LOG, line, 'utf8');
    else fs.appendFileSync(LOG, line, 'utf8');
  } catch (e) { /* ignore */ }
}

function writeLast(url) {
  try { fs.writeFileSync(LAST_FILE, url + '\r\n', 'utf8'); } catch (e) { /* ignore */ }
}

function git(args, timeout) {
  try {
    const r = spawnSync('git', ['-C', REPO].concat(args), {
      encoding: 'utf8', windowsHide: true, timeout: timeout || 120000
    });
    return { code: r.status, out: ((r.stdout || '') + (r.stderr || '')).trim() };
  } catch (e) {
    return { code: -1, out: String(e.message) };
  }
}

function ensureRepo() {
  if (fs.existsSync(path.join(REPO, '.git'))) return true;
  if (fs.existsSync(REPO) && fs.readdirSync(REPO).length) { log('publish directory contains existing files, skip clone'); return false; }
  const r = spawnSync('git', [
    'clone', '--filter=blob:none', '--sparse', '--depth', '1', '-b', 'gh-pages', REMOTE, REPO
  ], { encoding: 'utf8', windowsHide: true, timeout: 180000 });
  log('clone exit=' + r.status + ' ' + (((r.stdout || '') + (r.stderr || '')).trim().slice(-200)));
  return fs.existsSync(path.join(REPO, '.git'));
}

function pageHtml(target) {
  const t = JSON.stringify(target);
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex,nofollow" />
<meta name="description" content="光幕 LUMEN ATELIER：提示词工坊、视频生成、对标拆解，合在一个短视频创作小工作台里。" />
<title>光幕 LUMEN ATELIER · 短视频创作小工作台</title>
<style>
  :root{--gold:#e8c583;--gold2:#c99a4e;--cyan:#67e8f9;--ink:#06070b;--line:rgba(186,194,220,.16);--dim:#8b95a8;--text:#f4efe5}
  *{margin:0;padding:0;box-sizing:border-box}
  html,body{min-height:100%}
  body{background:
      radial-gradient(900px 520px at 15% 0%,rgba(232,197,131,.13),transparent 60%),
      radial-gradient(760px 520px at 88% 12%,rgba(103,232,249,.09),transparent 62%),
      radial-gradient(900px 700px at 50% 110%,rgba(167,139,250,.08),transparent 60%),var(--ink);
    color:var(--text);font-family:"Inter","Noto Sans SC","Microsoft YaHei",system-ui,sans-serif;
    -webkit-font-smoothing:antialiased;padding:0 20px}
  .wrap{max-width:1040px;margin:0 auto;min-height:100vh;display:flex;flex-direction:column}
  header{display:flex;align-items:center;justify-content:space-between;padding:28px 0 10px;gap:16px;flex-wrap:wrap}
  .brand{display:flex;align-items:center;gap:12px}
  .mark{width:38px;height:38px;border-radius:12px;border:1px solid var(--line);
    background:linear-gradient(145deg,rgba(232,197,131,.18),rgba(6,7,11,.4));
    display:flex;align-items:center;justify-content:center;color:var(--gold);font-size:16px}
  .brand b{display:block;font-size:15px;letter-spacing:.16em}
  .brand small{display:block;margin-top:3px;font-size:9.5px;letter-spacing:.32em;color:var(--dim)}
  .badge{font-size:11px;color:var(--dim);border:1px solid var(--line);border-radius:99px;padding:7px 12px}
  main{flex:1;display:flex;flex-direction:column;justify-content:center;padding:34px 0 40px}
  .eyebrow{font-size:11px;letter-spacing:.42em;color:var(--gold);text-transform:uppercase;margin-bottom:18px}
  h1{font-size:clamp(30px,6vw,58px);line-height:1.18;letter-spacing:.01em;font-weight:800}
  h1 span{background:linear-gradient(96deg,var(--gold) 0%,#f5e2bd 32%,var(--cyan) 68%,#b9a7f0 100%);
    -webkit-background-clip:text;background-clip:text;color:transparent}
  .sub{margin-top:18px;font-size:14.5px;line-height:1.9;color:#aab4c6;max-width:640px}
  .cta{display:flex;align-items:center;gap:16px;flex-wrap:wrap;margin-top:30px}
  .btn{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 26px;
    border-radius:99px;background:linear-gradient(135deg,#f5e2bd,var(--gold) 55%,var(--gold2));
    color:#151007;text-decoration:none;font-weight:800;font-size:14px;letter-spacing:.04em;
    box-shadow:0 14px 40px -18px rgba(232,197,131,.75);transition:transform .2s,box-shadow .2s}
  .btn[href]:hover{transform:translateY(-2px);box-shadow:0 20px 48px -18px rgba(232,197,131,.9)}
  .btn[aria-disabled="true"]{opacity:.58;cursor:default}
  #state{font-size:12px;color:var(--dim);line-height:1.6}
  .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-top:26px}
  .cell{display:block;color:var(--text);text-decoration:none;border:1px solid var(--line);border-radius:16px;padding:18px 16px;
    background:linear-gradient(170deg,rgba(18,20,27,.9),rgba(8,9,13,.94))}
  .cell[href]:hover,.cell:focus-visible{border-color:var(--gold)}
  .cell b::after{content:' →';color:var(--gold)}
  .cell em{display:block;font-style:normal;font-size:10.5px;letter-spacing:.28em;color:var(--gold);margin-bottom:10px}
  .cell b{display:block;font-size:14px;margin-bottom:8px}
  .cell p{font-size:12px;line-height:1.8;color:var(--dim)}
  .how{display:flex;gap:8px;flex-wrap:wrap;margin-top:22px}
  .how span{font-size:11.5px;color:#c8d0dc;border:1px solid var(--line);border-radius:99px;padding:6px 12px}
  footer{padding:18px 0 26px;border-top:1px solid rgba(186,194,220,.09);display:flex;justify-content:space-between;
    gap:12px;flex-wrap:wrap;font-size:11px;color:#5f6875;line-height:1.8}
  @media(max-width:760px){ .grid{grid-template-columns:1fr} h1{font-size:clamp(28px,9vw,44px)} main{padding:20px 0 30px} }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div class="brand">
      <div class="mark">光</div>
      <div><b>光幕 LUMEN</b><small>ATELIER · PROMPT · GENERATE · DECONSTRUCT</small></div>
    </div>
    <div class="badge">短视频创作小工作台</div>
  </header>
  <main>
    <div class="eyebrow">LUMEN ATELIER · 光幕工作台</div>
    <h1>把一句想法，<br /><span>变成能发的短视频。</span></h1>
    <p class="sub">选择下方功能，用你的工作台账号登录后即可进入。</p>
    <div class="cta">
      <a class="btn" id="enter" role="link" aria-disabled="true">进入工作台</a>
      <span id="state" role="status">正在检查线路…</span>
    </div>
    <nav class="grid" aria-label="工作台功能">
      <a class="cell" data-view="prompt" role="link" aria-disabled="true"><b>提示词工坊</b><p>输入想法，编译 H3、可灵和豆包三平台提示词。</p></a>
      <a class="cell" data-view="gen" role="link" aria-disabled="true"><b>视频生成</b><p>选择模型，用自己的 H3 令牌提交生成，查看任务进度和成片。</p></a>
      <a class="cell" data-view="an" role="link" aria-disabled="true"><b>对标拆解</b><p>上传视频，查看镜头切分、关键帧和拆解结果。</p></a>
      <a class="cell" data-view="lab" role="link" aria-disabled="true"><b>拆解研究所</b><p>浏览展品，打开交互式结构展馆。</p></a>
    </nav>
  </main>
  <footer>
    <span>固定入口 · 仅限指定手机号登录 · 生成与拆解在本机运行</span>
    <span id="footnote">GitHub Pages 静态页 · 实时线路自动检查</span>
  </footer>
</div>
<script>
  const baked = ${t};
  const enter = document.getElementById('enter');
  const state = document.getElementById('state');
  const modules = document.querySelectorAll('.cell[data-view]');

  async function readResponse(url, format) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(url, { cache: 'no-store', credentials: 'omit', signal: controller.signal });
      if (response.status !== 200) return null;
      return format === 'json' ? await response.json() : await response.text();
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  function validTarget(text) {
    try {
      const u = new URL(text.trim());
      if (u.protocol === 'https:' && u.origin === text.trim() && !u.port &&
          (u.hostname.endsWith('.trycloudflare.com') || u.hostname.endsWith('.serveousercontent.com'))) return u.origin;
    } catch { /* 无效或缺失的线路 */ }
    return null;
  }

  async function checkLine() {
    const published = validTarget(await readResponse('./target.txt?t=' + Date.now(), 'text'));
    for (const url of new Set([published, baked])) {
      if (!url) continue;
      const health = await readResponse(url + '/api/ping', 'json');
      if (health && health.ok === true && health.app === 'H3-Studio') {
        enter.href = url;
        enter.removeAttribute('aria-disabled');
        for (const module of modules) {
          // A first-time tunnel consent page can discard the query string. Browsers retain the fragment.
          module.href = url + '/login?view=' + module.dataset.view + '#' + module.dataset.view;
          module.removeAttribute('aria-disabled');
        }
        state.textContent = '线路在线 · 请选择下方功能';
        setTimeout(checkLine, 60000);
        return;
      }
    }
    enter.removeAttribute('href');
    enter.setAttribute('aria-disabled', 'true');
    for (const module of modules) {
      module.removeAttribute('href');
      module.setAttribute('aria-disabled', 'true');
    }
    state.textContent = '暂时无法连接工作台，15 秒后自动重试。';
    setTimeout(checkLine, 15000);
  }
  checkLine();
</script>
</body>
</html>
<!-- target: ${target} -->
`;
}
function writePage(url) {
  fs.mkdirSync(path.join(REPO, 'h3'), { recursive: true });
  fs.writeFileSync(path.join(REPO, 'h3', 'target.txt'), url + '\n', 'utf8');
  fs.writeFileSync(path.join(REPO, 'h3', 'index.html'), pageHtml(url), 'utf8');
}

function commitAndPush(url) {
  const files = ['h3/index.html', 'h3/target.txt'];
  if (git(['add', '--', ...files]).code !== 0) return 1;
  const staged = git(['diff', '--cached', '--quiet', '--', ...files]);
  if (staged.code === 0) { log('page unchanged, skip push'); return 0; }
  if (staged.code !== 1) return 1;
  const commit = git(['-c', 'user.name=cmz189', '-c', 'user.email=322658373+cmz189@users.noreply.github.com',
    'commit', '--only', '-m', 'h3 entry: point to ' + url, '--', ...files]);
  if (commit.code !== 0) { log('commit failed: ' + commit.out.slice(-180)); return 1; }
  if (fs.readFileSync(URL_FILE, 'utf8').trim() !== url) { log('route changed during publish, retry on next sync'); return 1; }
  const push = git(['push', 'origin', 'HEAD:gh-pages'], 180000);
  log('push exit=' + push.code + ' ' + push.out.slice(-260));
  return push.code;
}

function remoteTarget() {
  return new Promise((resolve) => {
    const url = 'https://raw.githubusercontent.com/cmz189/my-website/gh-pages/h3/target.txt?t=' + Date.now();
    const req = https.get(url, { timeout: 8000 }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve(res.statusCode === 200 ? body.trim() : ''));
    });
    req.on('error', () => resolve(''));
    req.on('timeout', () => { req.destroy(); resolve(''); });
  });
}

async function main() {
  try {
    if (!fs.existsSync(URL_FILE)) { log('no public-url.txt, skip'); return 2; }
    const url = fs.readFileSync(URL_FILE, 'utf8').trim();
    if (!/^https:\/\/[a-z0-9.-]+\.(trycloudflare\.com|serveousercontent\.com)$/i.test(url)) { log('invalid url: ' + url); return 2; }
    fs.writeFileSync(STABLE_FILE, STABLE_URL + '\r\n', 'utf8');
    // 本地记录没变时也核对一次远端 target.txt：防止本地 pages-last-url 与 GitHub 实际内容不一致
    try {
      if (!process.argv.includes('--refresh-page') && fs.existsSync(LAST_FILE) && fs.readFileSync(LAST_FILE, 'utf8').trim() === url &&
          fs.readFileSync(path.join(REPO, 'h3', 'index.html'), 'utf8').replace(/\r\n/g, '\n') === pageHtml(url).replace(/\r\n/g, '\n')) {
        const remote = await remoteTarget();
        if (remote === url) { log('url unchanged, skip github'); return 0; }
        log('remote target mismatch (remote=' + (remote || 'empty') + '), updating');
      }
    } catch (e) { /* fallthrough */ }
    log('update target -> ' + url);
    if (!ensureRepo()) { log('repo clone failed'); return 1; }
    const workingTree = git(['status', '--porcelain']);
    if (workingTree.code !== 0 || workingTree.out) { log('publish checkout has pending changes, leaving it intact'); return 1; }
    if (git(['sparse-checkout', 'set', '--cone', 'h3']).code !== 0) return 1;
    const fetch = git(['fetch', '--depth', '1', 'origin', 'gh-pages']);
    if (fetch.code !== 0) { log('fetch failed: ' + fetch.out.slice(-200)); return 1; }
    const checkout = git(['checkout', '--detach', 'FETCH_HEAD']);
    if (checkout.code !== 0) { log('checkout failed: ' + checkout.out.slice(-200)); return 1; }
    // 地址没变就不提交，避免每 5 分钟往仓库写一个无意义的提交
    try {
      const tPath = path.join(REPO, 'h3', 'target.txt');
      const iPath = path.join(REPO, 'h3', 'index.html');
      const oldTarget = fs.existsSync(tPath) ? fs.readFileSync(tPath, 'utf8').trim() : '';
      const oldIndex = fs.existsSync(iPath) ? fs.readFileSync(iPath, 'utf8') : '';
      const wantIndex = pageHtml(url);
      if (oldTarget === url && oldIndex === wantIndex) {
        writeLast(url);
        log('already up to date: ' + url);
        return 0;
      }
    } catch (e) { /* 读不到就继续写 */ }
    writePage(url);
    const code = commitAndPush(url);
    if (code === 0) writeLast(url);
    log(code === 0 ? 'OK stable page updated' : 'FAILED stable page update');
    return code === 0 ? 0 : 1;
  } catch (e) {
    log('fatal: ' + e.message);
    return 1;
  }
}

// The keeper and Task Scheduler can request a publish at the same time.
const lock = net.createServer(socket => socket.end());
lock.once('error', err => { if (err.code !== 'EADDRINUSE') { log('sync lock: ' + err.message); process.exitCode = 1; } });
lock.listen(18907, '127.0.0.1', async () => {
  try { process.exitCode = await main() === 0 ? 0 : 1; }
  finally { lock.close(); }
});
