/* H3 Studio · 统一工作台 —— 零依赖 Node 服务
 * 静态托管 public/，并把两个本地服务反代到同源，避开 CORS：
 *   /p/gen/*  -> http://127.0.0.1:8766   （视频生成）
 *   /p/an/*   -> http://127.0.0.1:8012   （对标拆解）
 * 只做转发，不写任何源服务的文件。
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn } = require('child_process');

function loadDotEnv() {
  try {
    const p = path.join(__dirname, '.env');
    if (!fs.existsSync(p)) return;
    fs.readFileSync(p, 'utf8').split(/\r?\n/).forEach(line => {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+?)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    });
  } catch (e) { }
}
loadDotEnv();

const PUB = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT) || 8899;
/* 0.0.0.0 = 本机和局域网其他设备都能访问；只想本机用可设 HOST=127.0.0.1 */
const HOST = process.env.HOST || '0.0.0.0';

const PROXY = [
  { prefix: '/p/gen', target: 'http://127.0.0.1:8766', name: '视频生成' },
  { prefix: '/p/an', target: 'http://127.0.0.1:8012', name: '对标拆解' },
  { prefix: '/p/lab', target: 'http://127.0.0.1:8642', name: '拆解研究所' }
];

function readDeepSeekKey() {
  try {
    const p = path.join(require('os').homedir(), '.dsh', '.credentials.yaml');
    const raw = fs.readFileSync(p, 'utf8');
    const m = raw.match(/DEEPSEEK_API_KEY[\s\S]{0,200}?([A-Za-z0-9_\-]{20,})/);
    return m ? m[1] : '';
  } catch (e) { return ''; }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

/* ── 成片本地缓存 + Range 分段 + 低码率预览 ──────────────────────────
 * 8766 控制台的 /api/local/ 不支持 Range，且每次要把整文件读进内存；
 * 直接经代理播放会卡、不能拖动。这里：
 *   1) 第一次请求时把成片缓存到本机 media-cache/，之后用标准 HTTP Range 供给浏览器；
 *   2) 在线播放走 media-preview/ 里 720p 低码率预览（原片只用于「下载成片」）；
 *   3) 文件名是任务生成的唯一名，天然可作为长期缓存键。
 * 不修改 8766 的任何文件。
 */
const MEDIA_CACHE = path.join(__dirname, 'media-cache');
const PREVIEW_CACHE = path.join(__dirname, 'media-preview');
const ANALYSIS_CACHE = path.join(__dirname, 'analysis-cache');
const ANALYSIS_TEMP = path.join(__dirname, 'analysis-temp');
const THUMB_CACHE = path.join(__dirname, 'analysis-thumbs');
const AN_ROOT = 'D:\\skill-vault\\_analysis';
try { fs.mkdirSync(MEDIA_CACHE, { recursive: true }); } catch (e) { }
try { fs.mkdirSync(PREVIEW_CACHE, { recursive: true }); } catch (e) { }
try { fs.mkdirSync(ANALYSIS_CACHE, { recursive: true }); } catch (e) { }
try { fs.mkdirSync(ANALYSIS_TEMP, { recursive: true }); } catch (e) { }
try { fs.mkdirSync(THUMB_CACHE, { recursive: true }); } catch (e) { }

/* 拆解异步任务：长视频/高密度抽帧经常超过 100 秒，
 * 公网 Cloudflare 隧道会在 100 秒时切断请求（502/524）。
 * 这里先返回 job id，后台跑完再让前端轮询取结果。 */
const AN_JOBS = new Map();
let anJobSeq = 0;

const MEDIA_PENDING = new Map();
const PREVIEW_PENDING = new Map();

function ffmpegBin() {
  const cands = [
    process.env.FFMPEG_PATH || '',
    'D:\\ffmpeg\\bin\\ffmpeg.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe'),
    'C:\\Users\\91183\\AppData\\Local\\Microsoft\\WinGet\\Packages\\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\\ffmpeg-9.0.1-full_build\\bin\\ffmpeg.exe'
  ].filter(Boolean);
  for (const c of cands) {
    try { if (fs.existsSync(c)) return c; } catch (e) { /* ignore */ }
  }
  return 'ffmpeg';
}

function mediaContentType(file) {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.mp4' || ext === '.webm' || ext === '.mov') return 'video/mp4';
  if (ext === '.mp3') return 'audio/mpeg';
  if (ext === '.wav') return 'audio/wav';
  if (ext === '.m4a') return 'audio/mp4';
  return 'application/octet-stream';
}

function safeMediaName(raw) {
  const s = String(raw || '');
  const base = path.basename(s);
  if (!base || base !== s) return '';
  if (!/^[\w.\-]+$/.test(base)) return '';
  return base;
}

function fetchUpstreamToFile(name) {
  if (MEDIA_PENDING.has(name)) return MEDIA_PENDING.get(name);
  const target = path.join(MEDIA_CACHE, name);
  if (fs.existsSync(target)) return Promise.resolve(target);
  const tmp = target + '.part';
  const p = new Promise((resolve, reject) => {
    const req = http.get({
      host: '127.0.0.1', port: 8766,
      path: '/api/local/' + encodeURIComponent(name),
      timeout: 120000
    }, (up) => {
      if (up.statusCode !== 200) { up.resume(); return reject(new Error('upstream ' + up.statusCode)); }
      const ws = fs.createWriteStream(tmp);
      up.pipe(ws);
      ws.on('finish', () => { try { fs.renameSync(tmp, target); } catch (e) { } resolve(target); });
      ws.on('error', reject);
      up.on('error', reject);
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('upstream timeout')); });
  });
  MEDIA_PENDING.set(name, p);
  p.then(() => MEDIA_PENDING.delete(name), () => MEDIA_PENDING.delete(name));
  return p;
}

function makePreview(name) {
  if (PREVIEW_PENDING.has(name)) return PREVIEW_PENDING.get(name);
  const ext = path.extname(name).toLowerCase();
  const out = path.join(PREVIEW_CACHE, name.replace(/\.[^.]+$/, '') + '.preview.mp4');
  if (fs.existsSync(out)) return Promise.resolve(out);
  if (!['.mp4', '.webm', '.mov', '.mkv'].includes(ext)) return Promise.resolve(null);
  const src = path.join(MEDIA_CACHE, name);
  if (!fs.existsSync(src)) return Promise.resolve(null);
  const tmp = out + '.part.mp4';
  const p = new Promise((resolve) => {
    let child;
    try {
      child = spawn(ffmpegBin(), [
        '-y', '-i', src,
        '-vf', "scale=-2:'min(720,ih)'",
        '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '29',
        '-maxrate', '2000k', '-bufsize', '4000k',
        '-c:a', 'aac', '-b:a', '64k',
        '-movflags', '+faststart',
        tmp
      ], { windowsHide: true, stdio: 'ignore' });
    } catch (e) { return resolve(null); }
    const timer = setTimeout(() => { try { child.kill(); } catch (e) { } }, 180000);
    child.on('error', () => { clearTimeout(timer); resolve(null); });
    child.on('exit', (code) => {
      clearTimeout(timer);
      if (code === 0 && fs.existsSync(tmp)) {
        try { fs.renameSync(tmp, out); return resolve(out); } catch (e) { /* ignore */ }
      }
      try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch (e) { /* ignore */ }
      resolve(null); // 转码失败就退回原片
    });
  });
  PREVIEW_PENDING.set(name, p);
  p.then(() => PREVIEW_PENDING.delete(name), () => PREVIEW_PENDING.delete(name));
  return p;
}

function serveFileRange(req, res, file, type) {
  let stat;
  try { stat = fs.statSync(file); } catch (e) { return send(res, 404, 'not found'); }
  if (!stat.isFile()) return send(res, 404, 'not found');
  const size = stat.size;
  const headers = {
    'Content-Type': type,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Last-Modified': stat.mtime.toUTCString()
  };
  const range = req.headers.range;
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
    let start = 0, end = size - 1;
    if (m) {
      if (m[1] === '' && m[2] !== '') { start = Math.max(0, size - Number(m[2])); end = size - 1; }
      else {
        start = m[1] === '' ? 0 : Number(m[1]);
        end = m[2] === '' ? size - 1 : Math.min(size - 1, Number(m[2]));
      }
    }
    if (!(start >= 0 && start <= end && start < size)) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + size });
      return res.end();
    }
    headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size;
    headers['Content-Length'] = end - start + 1;
    res.writeHead(206, headers);
    if (req.method === 'HEAD') return res.end();
    return fs.createReadStream(file, { start, end }).pipe(res);
  }
  headers['Content-Length'] = size;
  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

async function serveCachedMedia(req, res, rawName, isPreview) {
  const name = safeMediaName(rawName);
  if (!name) return send(res, 400, 'bad media name');
  try {
    const original = await fetchUpstreamToFile(name);
    if (!isPreview) return serveFileRange(req, res, original, mediaContentType(name));
    const preview = await makePreview(name);
    return serveFileRange(req, res, preview || original, preview ? 'video/mp4' : mediaContentType(name));
  } catch (e) {
    return send(res, 502, JSON.stringify({ ok: false, error: '成片读取失败：' + e.message }), 'application/json; charset=utf-8');
  }
}

/* 启动时清理 30 天前的媒体缓存，避免无限增长 */
function cleanupMediaCache() {
  const cutoff = Date.now() - 30 * 864e5;
  [MEDIA_CACHE, PREVIEW_CACHE, ANALYSIS_CACHE, THUMB_CACHE].forEach((dir) => {
    try {
      fs.readdirSync(dir).forEach((f) => {
        const fp = path.join(dir, f);
        try {
          const st = fs.statSync(fp);
          if (st.isFile() && st.mtimeMs < cutoff) fs.unlinkSync(fp);
        } catch (e) { /* ignore */ }
      });
    } catch (e) { /* ignore */ }
  });
}

/* ── 拆解缓存键 / 异步任务 ────────────────────────────────────── */
function analysisKey(file, density, transcribe) {
  let sig = 'nostat';
  try { const st = fs.statSync(file); sig = st.size + ':' + Math.round(st.mtimeMs); } catch (e) { /* ignore */ }
  return crypto.createHash('sha256')
    .update(String(file) + '|' + sig + '|' + String(density || '') + '|' + String(transcribe))
    .digest('hex');
}
function analysisCachePath(file, density, transcribe) {
  return path.join(ANALYSIS_CACHE, analysisKey(file, density, transcribe) + '.json');
}
function readAnalysisCache(file, density, transcribe) {
  try {
    const fp = analysisCachePath(file, density, transcribe);
    if (fs.existsSync(fp)) return fs.readFileSync(fp);
  } catch (e) { /* ignore */ }
  return null;
}
function writeAnalysisCache(file, density, transcribe, buf) {
  try { fs.writeFileSync(analysisCachePath(file, density, transcribe), buf); } catch (e) { /* ignore */ }
}

function anJobNew() {
  const id = 'an_' + Date.now().toString(36) + '_' + (++anJobSeq);
  const job = { id: id, status: 'running', startedAt: Date.now(), tempFile: '' };
  AN_JOBS.set(id, job);
  setTimeout(function () { AN_JOBS.delete(id); }, 30 * 60 * 1000).unref();
  return job;
}
function anJobDone(job) {
  job.status = 'done';
  job.finishedAt = Date.now();
  if (job.tempFile) { try { fs.unlinkSync(job.tempFile); } catch (e) { /* ignore */ } job.tempFile = ''; }
}
function anJobFail(job, msg) {
  job.status = 'error';
  job.error = String(msg || '拆解失败');
  job.finishedAt = Date.now();
  if (job.tempFile) { try { fs.unlinkSync(job.tempFile); } catch (e) { /* ignore */ } job.tempFile = ''; }
}

/* 找到 8012 为当前任务创建的 job 目录（用于边抽帧边展示） */
function anRemoteJob(job) {
  if (job.remoteDir) return job.remoteDir;
  try {
    const dirs = fs.readdirSync(AN_ROOT, { withFileTypes: true }).filter((d) => d.isDirectory() && /^job_\d{8}_\d{6}$/.test(d.name));
    let best = '', bestM = 0;
    dirs.forEach((d) => {
      try {
        const st = fs.statSync(path.join(AN_ROOT, d.name));
        if (st.mtimeMs >= job.startedAt - 8000 && st.mtimeMs > bestM) { best = d.name; bestM = st.mtimeMs; }
      } catch (e) { /* ignore */ }
    });
    if (best) job.remoteDir = best;
  } catch (e) { /* ignore */ }
  return job.remoteDir || '';
}

function anLiveFrames(job) {
  const rj = anRemoteJob(job);
  if (!rj) return { remoteJob: '', frames: [] };
  try {
    const dir = path.join(AN_ROOT, rj, 'frames');
    const files = fs.readdirSync(dir).filter((f) => /^f\d+\.jpg$/i.test(f)).sort();
    return {
      remoteJob: rj,
      frames: files.map((f, i) => ({ i: i, url: '/p/an/frame/' + rj + '/' + f + '?w=480' }))
    };
  } catch (e) { return { remoteJob: rj, frames: [] }; }
}

/* 缩略图：限制 3 个 ffmpeg 并发，避免一次 40 张图把 CPU 打满 */
const THUMB_QUEUE = [];
let THUMB_RUNNING = 0;
function thumbPump() {
  while (THUMB_RUNNING < 3 && THUMB_QUEUE.length) {
    const t = THUMB_QUEUE.shift();
    THUMB_RUNNING += 1;
    let p;
    try {
      p = spawn(ffmpegBin(), ['-y', '-v', 'error', '-i', t.src, '-vf', 'scale=' + t.w + ':-2', '-q:v', '4', t.thumb], { windowsHide: true });
    } catch (e) { THUMB_RUNNING -= 1; t.cb(); continue; }
    const done = () => { THUMB_RUNNING -= 1; try { t.cb(); } catch (e) { /* ignore */ } thumbPump(); };
    p.on('error', done);
    p.on('close', done);
  }
}
function makeThumb(src, thumb, w, cb) {
  THUMB_QUEUE.push({ src: src, thumb: thumb, w: w, cb: cb });
  thumbPump();
}

function sendImageFile(res, file, cache) {
  let st;
  try { st = fs.statSync(file); } catch (e) { return send(res, 404, 'not found', 'text/plain'); }
  res.writeHead(200, {
    'Content-Type': 'image/jpeg',
    'Content-Length': st.size,
    'Cache-Control': cache ? 'public, max-age=31536000, immutable' : 'no-store'
  });
  fs.createReadStream(file).pipe(res);
}

function serveAnalysisFrame(req, res, remoteJob, file, url) {
  if (!/^job_\d{8}_\d{6}$/.test(remoteJob) || !/^f\d+\.jpg$/i.test(file)) {
    return send(res, 400, 'bad frame', 'text/plain');
  }
  const src = path.join(AN_ROOT, remoteJob, 'frames', file);
  if (!fs.existsSync(src)) return send(res, 404, 'frame not found', 'text/plain');
  let w = 0;
  try { w = parseInt(url.searchParams.get('w') || '0', 10) || 0; } catch (e) { /* ignore */ }
  w = Math.max(0, Math.min(1280, w));
  if (!w) return sendImageFile(res, src, false);
  const thumb = path.join(THUMB_CACHE, remoteJob + '_w' + w + '_' + file);
  try { if (fs.existsSync(thumb)) return sendImageFile(res, thumb, true); } catch (e) { /* ignore */ }
  makeThumb(src, thumb, w, function () {
    try { if (fs.existsSync(thumb)) return sendImageFile(res, thumb, true); } catch (e) { /* ignore */ }
    sendImageFile(res, src, false);
  });
}

function runAnalysisJob(job, file, density, transcribe) {
  const cached = readAnalysisCache(file, density, transcribe);
  if (cached) {
    try { job.result = JSON.parse(cached); job.cache = true; anJobDone(job); return; }
    catch (e) { /* fall through */ }
  }
  const body = JSON.stringify({ path: file, transcribe: !!transcribe, density: String(density || 'normal') });
  const up = http.request({
    hostname: '127.0.0.1', port: 8012, path: '/analyze_path', method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }
  }, (upRes) => {
    const chunks = [];
    upRes.on('data', (c) => chunks.push(c));
    upRes.on('end', () => {
      const buf = Buffer.concat(chunks);
      if (upRes.statusCode === 200) {
        try {
          job.result = JSON.parse(buf);
          writeAnalysisCache(file, density, transcribe, buf);
          anJobDone(job);
        } catch (e) {
          anJobFail(job, '拆解结果解析失败');
        }
      } else {
        anJobFail(job, '拆解服务返回 HTTP ' + upRes.statusCode);
      }
    });
  });
  up.setTimeout(20 * 60 * 1000, () => up.destroy(new Error('analysis timeout')));
  up.on('error', (e) => anJobFail(job, '拆解服务未启动或已崩溃：' + e.message));
  up.write(body);
  up.end();
}

function serveAnalysisJobPath(req, res) {
  let body = '';
  let tooBig = false;
  req.on('data', (c) => { body += c; if (body.length > 1e6) { tooBig = true; req.destroy(); } });
  req.on('end', () => {
    if (tooBig) return;
    let p = {};
    try { p = JSON.parse(body || '{}'); } catch (e) {
      return send(res, 400, JSON.stringify({ ok: false, error: 'bad json' }), 'application/json; charset=utf-8');
    }
    const file = String(p.path || '').trim();
    if (!file || !fs.existsSync(file)) {
      return send(res, 400, JSON.stringify({ ok: false, error: '视频路径不存在：' + file }), 'application/json; charset=utf-8');
    }
    const job = anJobNew();
    runAnalysisJob(job, file, String(p.density || 'normal'), !!p.transcribe);
    return send(res, 200, JSON.stringify({ ok: true, job: job.id }), 'application/json; charset=utf-8');
  });
}

function serveAnalysisJobUpload(req, res) {
  const density = String(req.headers['x-density'] || 'normal');
  const transcribe = String(req.headers['x-transcribe'] || '') === '1';
  let name = 'upload.mp4';
  try { name = decodeURIComponent(String(req.headers['x-filename'] || 'upload.mp4')); } catch (e) { /* ignore */ }
  name = path.basename(name).replace(/[^\w.\-\u4e00-\u9fa5]/g, '_').slice(-80) || 'upload.mp4';
  const tempFile = path.join(ANALYSIS_TEMP, Date.now().toString(36) + '_' + name);
  const out = fs.createWriteStream(tempFile);
  let total = 0;
  let aborted = false;
  req.on('data', (c) => {
    total += c.length;
    if (total > 300 * 1024 * 1024) { aborted = true; try { req.destroy(); } catch (e) { } try { out.destroy(); } catch (e) { } }
  });
  req.pipe(out);
  out.on('finish', () => {
    if (aborted) { try { fs.unlinkSync(tempFile); } catch (e) { /* ignore */ } return; }
    const job = anJobNew();
    job.tempFile = tempFile;
    job.filename = name;
    runAnalysisJob(job, tempFile, density, transcribe);
    send(res, 200, JSON.stringify({ ok: true, job: job.id }), 'application/json; charset=utf-8');
  });
  out.on('error', (e) => {
    try { fs.unlinkSync(tempFile); } catch (er) { /* ignore */ }
    if (!res.headersSent) send(res, 500, JSON.stringify({ ok: false, error: '文件保存失败：' + e.message }), 'application/json; charset=utf-8');
  });
  req.on('aborted', () => { aborted = true; });
}

function serveAnalysisJobPoll(req, res, id) {
  const job = AN_JOBS.get(id);
  if (!job) return send(res, 404, JSON.stringify({ ok: false, error: '任务不存在或已过期' }), 'application/json; charset=utf-8');
  const out = {
    ok: true,
    job: {
      id: job.id,
      status: job.status,
      elapsed: Math.round((Date.now() - job.startedAt) / 1000),
      cache: !!job.cache,
      error: job.error || ''
    }
  };
  if (job.status === 'done') out.result = job.result;
  else if (job.status === 'running') out.live = anLiveFrames(job);
  return send(res, 200, JSON.stringify(out), 'application/json; charset=utf-8');
}

/* 拆解结果缓存：同一个视频（路径 + 大小 + 修改时间 + 抽帧密度 + 转写开关）只分析一次，
 * 第二次直接返回 JSON。演示/重复拆解时从 10 秒级降到毫秒级。 */
function serveAnalysisPathCached(req, res) {
  let body = '';
  let tooBig = false;
  req.on('data', (c) => {
    body += c;
    if (body.length > 1e6) { tooBig = true; req.destroy(); }
  });
  req.on('end', () => {
    if (tooBig) return;
    let p = {};
    try { p = JSON.parse(body || '{}'); } catch (e) {
      return send(res, 400, JSON.stringify({ detail: 'bad json' }), 'application/json; charset=utf-8');
    }
    const file = String(p.path || '');
    const cacheFile = analysisCachePath(file, p.density, p.transcribe);
    try {
      if (fs.existsSync(cacheFile)) {
        const buf = fs.readFileSync(cacheFile);
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'X-Cache': 'hit',
          'Cache-Control': 'no-store'
        });
        return res.end(buf);
      }
    } catch (e) { /* fall through */ }

    const up = http.request({
      hostname: '127.0.0.1', port: 8012, path: '/analyze_path', method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }
    }, (upRes) => {
      const chunks = [];
      upRes.on('data', (c) => chunks.push(c));
      upRes.on('end', () => {
        const buf = Buffer.concat(chunks);
        if (upRes.statusCode === 200) {
          try { fs.writeFileSync(cacheFile, buf); } catch (e) { /* ignore */ }
        }
        const headers = Object.assign({}, upRes.headers);
        headers['X-Cache'] = 'miss';
        res.writeHead(upRes.statusCode, headers);
        res.end(buf);
      });
    });
    up.setTimeout(900000, () => up.destroy(new Error('analysis timeout')));
    up.on('error', (e) => {
      if (!res.headersSent) {
        send(res, 502, JSON.stringify({ detail: '拆解服务错误：' + e.message }), 'application/json; charset=utf-8');
      }
    });
    up.write(body);
    up.end();
  });
}

function send(res, code, body, type) {
  res.writeHead(code, { 'Content-Type': type || 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

/* ── 登录 / 注册：本机 JSON 存储 + HMAC 签名 Cookie，零第三方依赖 ─────
 * 注册白名单在 auth.config.json：allowedPhones 号码可注册；openRegistration=true 时对所有号码开放。
 * 账号文件 data/users.json；会话密钥 data/session.secret（首次自动生成）。 */
const DATA_DIR = path.join(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SECRET_FILE = path.join(DATA_DIR, 'session.secret');
const AUTH_CONFIG_FILE = path.join(__dirname, 'auth.config.json');
const SESSION_COOKIE = 'h3sid';
const SESSION_DAYS = 30;

function ensureDataDir() {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (e) { }
}

function readAuthConfig() {
  try {
    const j = JSON.parse(fs.readFileSync(AUTH_CONFIG_FILE, 'utf8'));
    return {
      allowedPhones: Array.isArray(j.allowedPhones)
        ? j.allowedPhones.map(s => String(s).trim()).filter(Boolean)
        : [],
      openRegistration: Boolean(j.openRegistration),
      note: String(j.note || '')
    };
  } catch (e) {
    return { allowedPhones: [], openRegistration: false, note: '' };
  }
}

function readUsers() {
  try {
    const j = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
    return j && typeof j === 'object' ? j : {};
  } catch (e) { return {}; }
}

function writeUsers(users) {
  ensureDataDir();
  const tmp = USERS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(users, null, 2), 'utf8');
  fs.renameSync(tmp, USERS_FILE);
}

function sessionSecret() {
  ensureDataDir();
  try {
    const s = fs.readFileSync(SECRET_FILE, 'utf8').trim();
    if (s.length >= 32) return s;
  } catch (e) { }
  const s = crypto.randomBytes(32).toString('hex');
  try { fs.writeFileSync(SECRET_FILE, s, 'utf8'); } catch (e) { }
  return s;
}

function hashPassword(password, salt) {
  const s = salt || crypto.randomBytes(16).toString('hex');
  const h = crypto.scryptSync(String(password), s, 32).toString('hex');
  return 'scrypt$' + s + '$' + h;
}

function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  try {
    const calc = crypto.scryptSync(String(password), parts[1], 32);
    const want = Buffer.from(parts[2], 'hex');
    return calc.length === want.length && crypto.timingSafeEqual(calc, want);
  } catch (e) { return false; }
}

function signSession(phone) {
  const payload = Buffer.from(JSON.stringify({
    phone: String(phone),
    exp: Date.now() + SESSION_DAYS * 864e5
  })).toString('base64url');
  const sig = crypto.createHmac('sha256', sessionSecret()).update(payload).digest('base64url');
  return payload + '.' + sig;
}

function verifySession(token) {
  try {
    const idx = String(token || '').lastIndexOf('.');
    if (idx < 1) return null;
    const payload = token.slice(0, idx);
    const sig = Buffer.from(token.slice(idx + 1));
    const want = Buffer.from(crypto.createHmac('sha256', sessionSecret()).update(payload).digest('base64url'));
    if (sig.length !== want.length || !crypto.timingSafeEqual(sig, want)) return null;
    const j = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!j.phone || !j.exp || Number(j.exp) < Date.now()) return null;
    return j;
  } catch (e) { return null; }
}

function parseCookies(req) {
  const out = {};
  String(req.headers.cookie || '').split(';').forEach((part) => {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}

function currentUser(req) {
  const token = parseCookies(req)[SESSION_COOKIE];
  return token ? verifySession(token) : null;
}

function setSession(res, phone) {
  const token = signSession(phone);
  res.setHeader('Set-Cookie', SESSION_COOKIE + '=' + encodeURIComponent(token) +
    '; Path=/; Max-Age=' + (SESSION_DAYS * 86400) + '; HttpOnly; SameSite=Lax');
}

function clearSession(res) {
  res.setHeader('Set-Cookie', SESSION_COOKIE + '=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax');
}

function maskPhone(p) {
  return String(p || '').replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2');
}

function validPhone(p) {
  return /^1[3-9]\d{9}$/.test(String(p || '').trim());
}

function readBody(req, limit, cb) {
  let body = '';
  let done = false;
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > limit && !done) { done = true; req.destroy(); }
  });
  req.on('end', () => { if (!done) cb(body); });
}

/* 同一 IP+手机号 10 分钟内错 8 次锁 10 分钟 */
const AUTH_THROTTLE = {};
function authBlocked(key) {
  const r = AUTH_THROTTLE[key];
  if (r && r.until > Date.now()) return Math.ceil((r.until - Date.now()) / 1000);
  return 0;
}
function authFail(key) {
  const r = AUTH_THROTTLE[key] || (AUTH_THROTTLE[key] = { count: 0, until: 0 });
  r.count += 1;
  if (r.count >= 8) { r.until = Date.now() + 10 * 60 * 1000; r.count = 0; }
}
function authClear(key) { delete AUTH_THROTTLE[key]; }
function clientIp(req) { return String((req.socket && req.socket.remoteAddress) || ''); }

function isPublicPath(pathname) {
  return pathname === '/login' || pathname === '/login.html' ||
    pathname === '/api/auth/login' || pathname === '/api/auth/register' ||
    pathname === '/api/auth/logout' || pathname === '/api/auth/me' ||
    pathname === '/api/auth/config' || pathname === '/api/ping' ||
    pathname === '/favicon.ico';
}

function handleAuth(req, res, url) {
  const p = url.pathname;

  if (p === '/login' || p === '/login.html') {
    if (req.method !== 'GET') { res.writeHead(405); return res.end('method not allowed'); }
    if (currentUser(req)) {
      const view = url.searchParams.get('view');
      res.writeHead(302, { Location: ['prompt', 'gen', 'an', 'lab'].includes(view) ? '/#' + view : '/', 'Cache-Control': 'no-store' });
      return res.end();
    }
    fs.readFile(path.join(__dirname, 'login.html'), (err, buf) => {
      if (err) { res.writeHead(500); return res.end('login page missing'); }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(buf);
    });
    return true;
  }

  if (p === '/api/auth/config' && req.method === 'GET') {
    const cfg = readAuthConfig();
    send(res, 200, JSON.stringify({
      ok: true,
      openRegistration: cfg.openRegistration,
      allowedCount: cfg.allowedPhones.length,
      allowedMasked: cfg.allowedPhones.map(maskPhone),
      note: cfg.note
    }), 'application/json; charset=utf-8');
    return true;
  }

  if (p === '/api/auth/me' && req.method === 'GET') {
    const user = currentUser(req);
    if (!user) {
      send(res, 401, JSON.stringify({ ok: false, error: '未登录' }), 'application/json; charset=utf-8');
    } else {
      send(res, 200, JSON.stringify({ ok: true, phone: user.phone, masked: maskPhone(user.phone) }), 'application/json; charset=utf-8');
    }
    return true;
  }

  if (p === '/api/auth/logout') {
    clearSession(res);
    if (req.method === 'POST' || req.method === 'GET') {
      send(res, 200, JSON.stringify({ ok: true }), 'application/json; charset=utf-8');
      return true;
    }
  }

  if (p === '/api/auth/register' && req.method === 'POST') {
    readBody(req, 8192, (body) => {
      let j = {};
      try { j = JSON.parse(body || '{}'); } catch (e) { }
      const phone = String(j.phone || '').trim();
      const password = String(j.password || '');
      const key = clientIp(req) + '|' + phone;
      const wait = authBlocked(key);
      if (wait > 0) {
        return send(res, 429, JSON.stringify({ ok: false, error: '尝试太频繁，请 ' + wait + ' 秒后再试' }), 'application/json; charset=utf-8');
      }
      if (!validPhone(phone)) {
        authFail(key);
        return send(res, 400, JSON.stringify({ ok: false, error: '请输入正确的 11 位手机号' }), 'application/json; charset=utf-8');
      }
      if (password.length < 6) {
        return send(res, 400, JSON.stringify({ ok: false, error: '密码至少 6 位' }), 'application/json; charset=utf-8');
      }
      const users = readUsers();
      if (users[phone]) {
        return send(res, 409, JSON.stringify({ ok: false, error: '该手机号已注册，请直接登录' }), 'application/json; charset=utf-8');
      }
      const cfg = readAuthConfig();
      const allowed = cfg.openRegistration || cfg.allowedPhones.indexOf(phone) !== -1;
      if (!allowed) {
        authFail(key);
        return send(res, 403, JSON.stringify({ ok: false, error: '当前为内测阶段，该手机号暂未开放注册' }), 'application/json; charset=utf-8');
      }
      users[phone] = {
        phone: phone,
        password: hashPassword(password),
        createdAt: new Date().toISOString(),
        lastLoginAt: new Date().toISOString()
      };
      try {
        writeUsers(users);
      } catch (e) {
        return send(res, 500, JSON.stringify({ ok: false, error: '保存账号失败：' + e.message }), 'application/json; charset=utf-8');
      }
      authClear(key);
      setSession(res, phone);
      return send(res, 200, JSON.stringify({ ok: true, phone: phone, masked: maskPhone(phone) }), 'application/json; charset=utf-8');
    });
    return true;
  }

  if (p === '/api/auth/login' && req.method === 'POST') {
    readBody(req, 8192, (body) => {
      let j = {};
      try { j = JSON.parse(body || '{}'); } catch (e) { }
      const phone = String(j.phone || '').trim();
      const password = String(j.password || '');
      const key = clientIp(req) + '|' + phone;
      const wait = authBlocked(key);
      if (wait > 0) {
        return send(res, 429, JSON.stringify({ ok: false, error: '尝试太频繁，请 ' + wait + ' 秒后再试' }), 'application/json; charset=utf-8');
      }
      const users = readUsers();
      const user = users[phone];
      if (!user || !verifyPassword(password, user.password)) {
        authFail(key);
        return send(res, 401, JSON.stringify({ ok: false, error: '手机号或密码不正确' }), 'application/json; charset=utf-8');
      }
      user.lastLoginAt = new Date().toISOString();
      try { writeUsers(users); } catch (e) { }
      authClear(key);
      setSession(res, phone);
      return send(res, 200, JSON.stringify({ ok: true, phone: phone, masked: maskPhone(phone) }), 'application/json; charset=utf-8');
    });
    return true;
  }

  return false;
}

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const abs = path.normalize(path.join(PUB, rel));
  if (!abs.startsWith(PUB)) return send(res, 403, 'forbidden');
  fs.stat(abs, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'not found');
    const ext = path.extname(abs).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=60'
    });
    fs.createReadStream(abs).pipe(res);
  });
}

function proxy(req, res, rule, rest) {
  const target = new URL(rule.target);
  const headers = Object.assign({}, req.headers);
  headers.host = target.host;
  delete headers['accept-encoding']; // 避免压缩流二次解码

  // 上游超时：拆解分析给 15 分钟；生成提交/其他 120 秒；研究所 30 秒。
  // 控制台被卡住时不再让页面无限“提交中”，而是返回明确的超时错误。
  let timeoutMs = 120000;
  if (rule.prefix === '/p/an' && /^\/analyze_/.test(rest)) timeoutMs = 900000;
  else if (rule.prefix === '/p/lab') timeoutMs = 30000;

  let finished = false;
  let timedOut = false;
  const up = http.request({
    hostname: target.hostname,
    port: target.port || 80,
    path: rest + (req.url.includes('?') ? '?' + req.url.split('?').slice(1).join('?') : ''),
    method: req.method,
    headers
  }, upRes => {
    if (finished) { upRes.resume(); return; }
    finished = true;
    res.writeHead(upRes.statusCode, upRes.headers);
    upRes.pipe(res);
  });

  up.setTimeout(timeoutMs, () => {
    timedOut = true;
    up.destroy(new Error('upstream timeout'));
  });

  up.on('error', e => {
    if (finished) return;
    finished = true;
    if (timedOut) {
      send(res, 504, JSON.stringify({
        ok: false,
        error: rule.name + '服务响应超时（' + Math.round(timeoutMs / 1000) + ' 秒）。可能是 8766 控制台卡住，请稍后重试；任务若已提交可用「按任务 ID 恢复」查询。'
      }), 'application/json; charset=utf-8');
    } else {
      send(res, 502, JSON.stringify({
        ok: false,
        error: `${rule.name}服务未启动（${rule.target}）：${e.code || e.message}`
      }), 'application/json; charset=utf-8');
    }
  });

  req.pipe(up);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const user = currentUser(req);

  /* 登录门禁：除登录/注册/健康检查外，一律先验证会话 */
  if (isPublicPath(url.pathname)) {
    if (handleAuth(req, res, url)) return;
  } else if (!user) {
    const wantsHtml = /text\/html/i.test(req.headers.accept || '');
    const isApi = url.pathname.startsWith('/api/') || url.pathname.startsWith('/p/');
    if (wantsHtml && !isApi) {
      res.writeHead(302, { Location: '/login', 'Cache-Control': 'no-store' });
      return res.end();
    }
    return send(res, 401, JSON.stringify({ ok: false, error: '请先登录', login: '/login' }), 'application/json; charset=utf-8');
  }

  // 成片：本地缓存 + Range 分段 + 低码率预览（不走 8766 代理，避免卡顿/不能拖动）
  const mediaMatch = /^\/p\/gen\/api\/(local|preview)\/([^/]+)$/.exec(url.pathname);
  if (mediaMatch && (req.method === 'GET' || req.method === 'HEAD')) {
    return serveCachedMedia(req, res, decodeURIComponent(mediaMatch[2]), mediaMatch[1] === 'preview');
  }

  // 拆解：同一个视频第二次直接走缓存（毫秒级）
  if (req.method === 'POST' && url.pathname === '/p/an/analyze_path') {
    return serveAnalysisPathCached(req, res);
  }

  // 拆解异步任务：长视频/高密度抽帧先返回 job id，前端轮询取结果（避开公网 100 秒超时）
  if (req.method === 'POST' && url.pathname === '/p/an/jobs/path') {
    return serveAnalysisJobPath(req, res);
  }
  if (req.method === 'POST' && url.pathname === '/p/an/jobs/upload') {
    return serveAnalysisJobUpload(req, res);
  }
  const anJobMatch = /^\/p\/an\/jobs\/([a-z0-9_]+)$/i.exec(url.pathname);
  if (anJobMatch && req.method === 'GET') {
    return serveAnalysisJobPoll(req, res, anJobMatch[1]);
  }
  const frameMatch = /^\/p\/an\/frame\/([^/]+)\/([^/]+)$/.exec(url.pathname);
  if (frameMatch && req.method === 'GET') {
    return serveAnalysisFrame(req, res, decodeURIComponent(frameMatch[1]), decodeURIComponent(frameMatch[2]), url);
  }

  if (req.method === 'GET' && url.pathname === '/p/gen/api/tasks') {
    fetch('http://127.0.0.1:8766/api/tasks', { signal: AbortSignal.timeout(10000) })
      .then(async r => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const data = await r.json();
        if (!Array.isArray(data.tasks)) throw new Error('invalid task list');
        const tasks = data.tasks.map(({ task_id, ts, wf, saved, failed, status }) => ({ task_id, ts, wf, saved, failed, status }));
        send(res, 200, JSON.stringify({ code: 'Success', tasks }), 'application/json; charset=utf-8');
      }).catch(() => send(res, 502, JSON.stringify({ error: '无法读取生成任务列表' }), 'application/json; charset=utf-8'));
    return;
  }
  const hit = PROXY.find(p => url.pathname === p.prefix || url.pathname.startsWith(p.prefix + '/'));
  if (hit) {
    const rest = url.pathname.slice(hit.prefix.length) || '/';
    return proxy(req, res, hit, rest);
  }
  if (url.pathname === '/api/ping') {
    if (req.method === 'GET' && req.headers.origin === 'https://cmz189.github.io') {
      res.setHeader('Access-Control-Allow-Origin', 'https://cmz189.github.io');
      res.setHeader('Vary', 'Origin');
      return send(res, 200, JSON.stringify({ ok: true, app: 'H3-Studio' }), 'application/json; charset=utf-8');
    }
    return send(res, 200, JSON.stringify({
      ok: true,
      app: 'H3-Studio',
      pid: process.pid,
      port: PORT,
      time: Date.now()
    }), 'application/json; charset=utf-8');
  }

  if (url.pathname === '/healthz') {
    // 顺带体检两个上游
    const out = {};
    let n = 0;
    PROXY.forEach(p => {
      const t = new URL(p.target);
      const r = http.get({ hostname: t.hostname, port: t.port, path: '/', timeout: 1500 }, rs => {
        rs.resume();
        out[p.prefix] = { up: true, status: rs.statusCode };
        if (++n === PROXY.length) send(res, 200, JSON.stringify(out), 'application/json; charset=utf-8');
      });
      r.on('error', () => { out[p.prefix] = { up: false }; if (++n === PROXY.length) send(res, 200, JSON.stringify(out), 'application/json; charset=utf-8'); });
      r.on('timeout', () => r.destroy(new Error('timeout')));
    });
    return;
  }

  // ── 技能安装：把 GitHub 上的 SKILL.md 拉到本机 skills/ ──
  if (url.pathname === '/api/install-skill' && req.method === 'POST') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 1e5) req.destroy(); });
    req.on('end', async () => {
      try {
        const { repo, path: pth } = JSON.parse(body || '{}');
        if (!repo || !/^[\w.-]+\/[\w.-]+$/.test(repo)) return send(res, 400, JSON.stringify({ ok: false, error: 'repo 格式应如 owner/name' }), 'application/json');
        const p = (pth || 'SKILL.md').replace(/^\.?\//, '');
        const dir = path.join(__dirname, 'skills');
        fs.mkdirSync(dir, { recursive: true });
        const branches = ['main', 'master'];
        let text = null, used = null;
        for (const b of branches) {
          const u = 'https://raw.githubusercontent.com/' + repo + '/' + b + '/' + p;
          const r = await fetch(u, { headers: { 'User-Agent': 'lumen-atelier' } });
          if (r.ok) { text = await r.text(); used = b; break; }
        }
        if (!text) return send(res, 404, JSON.stringify({ ok: false, error: '仓库或路径不存在（试过 main/master）' }), 'application/json');
        if (text.length > 200000) return send(res, 413, JSON.stringify({ ok: false, error: '文件过大' }), 'application/json');
        const name = repo.split('/')[1].replace(/[^\w-]/g, '-') + '.md';
        fs.writeFileSync(path.join(dir, name), '# source: https://github.com/' + repo + '/' + p + ' (' + used + ')\n\n' + text, 'utf8');
        send(res, 200, JSON.stringify({ ok: true, name, chars: text.length, branch: used }), 'application/json');
      } catch (e) {
        send(res, 500, JSON.stringify({ ok: false, error: e.message }), 'application/json');
      }
    });
    return;
  }
  if (url.pathname === '/api/installed-skills' && req.method === 'GET') {
    const dir = path.join(__dirname, 'skills');
    let list = [];
    try { list = fs.readdirSync(dir).filter(f => f.endsWith('.md')).map(f => ({ name: f, chars: fs.statSync(path.join(dir, f)).size })); } catch (e) { }
    return send(res, 200, JSON.stringify({ ok: true, skills: list }), 'application/json');
  }


  // ── 视觉：把帧交给 DeepSeek V4 描述画面 ──
  if (url.pathname === '/api/vision' && req.method === 'POST') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 8e6) req.destroy(); });
    req.on('end', async () => {
      try {
        const { image, productImage, hint, mode } = JSON.parse(body || '{}');
        if (!image || image.indexOf('data:image') !== 0) return send(res, 400, JSON.stringify({ ok: false, error: 'image 需为 dataURL' }), 'application/json');
        const key = process.env.DEEPSEEK_API_KEY || readDeepSeekKey();
        if (!key) return send(res, 400, JSON.stringify({ ok: false, error: '没有 DEEPSEEK_API_KEY' }), 'application/json');
        const hasProd = productImage && String(productImage).indexOf('data:image') === 0;
        const isProductMode = mode === 'product';
        const prompt = isProductMode
          ? '这是一张商品图。用 120–180 字中文客观描述它，供写广告分镜用：\n'
            + '1) 品类与形态（瓶/盒/罐/袋，形状，比例）；2) 主色与配色（具体颜色，不要只说高级）；\n'
            + '3) 材质与表面（哑光/亮面/金属/玻璃/纸盒，是否有烫金、压纹、透明窗）；\n'
            + '4) 标签上的文字与版式（竖排/横排，主标题位置，有没有印章或纹样）；\n'
            + '5) 包装结构细节（盖型、封口、内衬、可见的内装物）；6) 适合的拍摄角度与打光建议。\n'
            + '直接输出，不要分析，不要客套。'
          : hasProd
          ? '图1 是对标视频里的一帧参考画面，图2 是我的产品。请用中文写 150–220 字，只描述【把我的产品放进图1这个画面】之后的样子，必须逐条写清：\n'
            + '1) 产品放在画面的什么位置（左/中/右、占画面高度的百分比、底部落在哪条线上）；\n'
            + '2) 产品的朝向与角度（正面/45度/侧面，标签与logo朝哪，是否露出顶面或底部）；\n'
            + '3) 光怎么打在它上面（主光方向、光比、高光落在产品哪个部位、投影往哪边丢）；\n'
            + '4) 原画面的背景、台面、道具、氛围怎么保留（写具体物件与材质）；\n'
            + '5) 需要补什么（手、倒影、水汽、接触阴影等），以及要避免出现什么；\n'
            + '6) 它和原画面主体的比例关系（更大/更小/同大）。\n'
            + '直接输出描述，不要分析，不要客套。'
            : '你是广告摄影指导。用 120–180 字中文写这个画面：主体是谁、占画面比例、放在哪、用什么角度、光从哪来、背景是什么材质、画面里有什么文字。只输出描述。';
        const imgs = [{ type: 'image_url', image_url: { url: image } }];
        if (hasProd) imgs.push({ type: 'image_url', image_url: { url: productImage } });
        const promptText = hint ? (prompt + '\n我的产品是：' + hint) : prompt;
        const payload = {
          model: process.env.VISION_MODEL || 'deepseek-flash',
          reasoning: { effort: 'low' },
          messages: [{ role: 'user', content: [{ type: 'text', text: promptText }].concat(imgs) }],
          max_tokens: 3000
        };
        const r = await fetch('https://api.deepseek.com/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
          body: JSON.stringify(payload)
        });
        const j = await r.json();
        if (!r.ok) return send(res, r.status, JSON.stringify({ ok: false, error: (j.error && j.error.message) || 'upstream' }), 'application/json');
        const msg = (j.choices && j.choices[0] && j.choices[0].message) || {};
        let text = (msg.content || '').trim();
        if (!text) {
          const lines2 = String(msg.reasoning_content || '').split(/\n+/).map(x => x.trim()).filter(Boolean)
            .filter(x => !/^\d+[.、)]|我将|确定|输出|分析过程|步骤|用户要求|最终/.test(x));
          text = lines2.length ? lines2[lines2.length - 1] : '';
        }
        text = text.replace(/^["'「」]+|["'「」]+$/g, '').replace(/\\n{2,}/g, '\\n').slice(0, 700);
        send(res, 200, JSON.stringify({ ok: !!text, text: text }), 'application/json');
      } catch (e) {
        send(res, 500, JSON.stringify({ ok: false, error: e.message }), 'application/json');
      }
    });
    return;
  }


  // ── 台词：按镜头与产品自动写口播 ──
  if (url.pathname === '/api/script' && req.method === 'POST') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 2e5) req.destroy(); });
    req.on('end', async () => {
      try {
        const { product, shots, lang } = JSON.parse(body || '{}');
        const key = process.env.DEEPSEEK_API_KEY || readDeepSeekKey();
        if (!key) return send(res, 400, JSON.stringify({ ok: false, error: '没有 key' }), 'application/json');
        const n = (shots || []).length || 3;
        const list = (shots || []).map((x, i) => (i + 1) + '. ' + x + ' 秒').join('\n');
        const prompt = '你在给一条竖屏带货短片写口播台词。产品：' + (product || '') + '。\n'
          + '镜头时间轴：\n' + list + '\n'
          + '要求：1) 每个镜头一句，共 ' + n + ' 句；2) 第一句是钩子，最后一句是行动号召；'
          + '3) 每句 12–22 个字，口语、具体、不空洞，不夸大功效；4) 语言用' + (lang || '中文') + '；'
          + '5) 只输出 ' + n + ' 行台词，每行一句，不要编号，不要解释。';
        const payload = { model: 'deepseek-flash', reasoning: { effort: 'low' },
          messages: [{ role: 'user', content: prompt }], max_tokens: 800 };
        const r = await fetch('https://api.deepseek.com/chat/completions', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(85000),
          body: JSON.stringify(payload)
        });
        const j = await r.json();
        if (!r.ok) return send(res, r.status, JSON.stringify({ ok: false, error: '台词服务返回 HTTP ' + r.status + '，请检查服务权限或稍后重试。' }), 'application/json; charset=utf-8');
        const msg = (j.choices && j.choices[0] && j.choices[0].message) || {};
        let text = (msg.content || msg.reasoning_content || '').trim();
        const lines = text.split(/\n+/).map(x => x.replace(/^\d+[.、)]\s*/, '').trim()).filter(x => x.length > 2).slice(0, n);
        send(res, 200, JSON.stringify({ ok: lines.length > 0, lines }), 'application/json');
      } catch (e) {
        send(res, 500, JSON.stringify({ ok: false, error: e.message }), 'application/json');
      }
    });
    return;
  }

  serveStatic(req, res, url.pathname);
});

/* 端口固定 8899：被占用时明确报错，不再静默顺延（顺延会导致书签打开的是别人）。
 * 守护进程 guard.js 负责反复拉起本文件；端口若被别人占着，guard 会等待并在日志里说明。 */
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error('  [x] Port ' + PORT + ' is already in use. H3 Studio cannot start.');
    console.error('      Nothing was changed. Free port ' + PORT + ' and try again.');
    process.exit(2);
  }
  console.error(e);
  process.exit(1);
});

function lanUrls() {
  const list = [];
  const nets = os.networkInterfaces();
  Object.keys(nets).forEach((name) => {
    if (/vEthernet|Virtual|WSL|Loopback/i.test(name)) return;
    (nets[name] || []).forEach((net) => {
      if (net.family === 'IPv4' && !net.internal) {
        list.push('http://' + net.address + ':' + PORT);
      }
    });
  });
  return list;
}

cleanupMediaCache();
// 清理 24 小时前的拆解上传临时文件
try {
  const cutoff = Date.now() - 24 * 3600 * 1000;
  fs.readdirSync(ANALYSIS_TEMP).forEach((f) => {
    const fp = path.join(ANALYSIS_TEMP, f);
    try { const st = fs.statSync(fp); if (st.isFile() && st.mtimeMs < cutoff) fs.unlinkSync(fp); } catch (e) { /* ignore */ }
  });
} catch (e) { /* ignore */ }

server.listen(PORT, HOST, () => {
  console.log('');
  console.log('  ╭──────────────────────────────────────────────╮');
  console.log('  │   H3 STUDIO · 统一工作台                      │');
  console.log('  ╰──────────────────────────────────────────────╯');
  console.log(`   监听地址   ${HOST}:${PORT}`);
  console.log(`   本机访问   http://127.0.0.1:${PORT}`);
  console.log(`   登录入口   http://127.0.0.1:${PORT}/login   (白名单 ${readAuthConfig().allowedPhones.length} 个号码)`);
  lanUrls().forEach((url) => console.log('   局域网访问 ' + url));
  console.log(`   视频生成   /p/gen  ->  http://127.0.0.1:8766`);
  console.log(`   对标拆解   /p/an   ->  http://127.0.0.1:8012`);
  console.log(`   拆解研究所 /p/lab  ->  http://127.0.0.1:8642`);
  console.log('');
});
