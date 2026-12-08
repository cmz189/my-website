/* H3 Studio · 统一工作台前端
   三个模块共享状态：拆解 → 提示词 → 生成 可以一路流下去 */
(function () {
  'use strict';

  var GEN = '/p/gen', AN = '/p/an';
  var $ = function (id) { return document.getElementById(id); };
  var T = H3C.TAXONOMY;
  var MODELS = [];
  /* 平台高峰期价格表（元/秒），与 :8766 控制台内置价格一致；实际扣费以平台账单为准 */
  var PRICE_MAP = {
    'indextts2-v1': { p0001: 0.001, label: '¥0.001/秒（按字数估）' },
    'minimax_h3_z0903': { p480: 0.05, p768: 0.08, p1080: 0.08, p1440: 0.09, label: '¥0.05~0.09/秒' },
    'minimax_h3_z0902': { p480: 0.05, p768: 0.08, p1080: 0.08, p1440: 0.09, label: '¥0.05~0.09/秒' },
    'minimax_h3_z0901': { p480: 0.05, p768: 0.08, p1080: 0.08, p1440: 0.09, label: '¥0.05~0.09/秒' },
    'minimax_h3_zm_u24': { p480: 0.04, p768: 0.05, label: '¥0.04~0.05/秒' },
    'minimax_h3_zm_u08': { p480: 0.05, p768: 0.08, p1080: 0.08, p1440: 0.09, label: '¥0.05~0.09/秒' },
    'minimax_h3_lightx2v': { p480: 0.03, p768: 0.04, label: '¥0.03~0.04/秒' },
    'minimax_h3_lightx2v_v5': { p480: 0.03, p768: 0.04, p1080: 0.10, label: '¥0.03~0.10/秒' },
    'minimax_h3_image_audio_to_video_v2': { p480: 0.03, p768: 0.04, p1080: 0.10, label: '¥0.03~0.10/秒' }
  };
  var state = {
    type: 'product', platform: ['h3', 'kling', 'doubao'], duration: 5, ratio: '9:16', dialogue: false,
    image: '无图', lang: [], cast: '', scene: [], style: '', cam: '', look: [],
    music: '', neg: T.negHard.slice(), transition: '', perform: '', emotion: [], partner: '', h3Zh: true,
    model: null, imgs: [], auds: [], outTabs: [], outIdx: 0, lastCompile: null,
    analysis: null
  };

  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('on'); }, 2000);
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function fmt(n) { return (Math.round(n * 10) / 10).toFixed(1).replace('.0', '') + 's'; }
  function copy(txt) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { toast('已复制'); }, fallback);
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta);
      ta.select(); try { document.execCommand('copy'); toast('已复制'); } catch (e) { toast('复制失败'); } ta.remove();
    }
  }

  /* ══════════ 视图切换（带 hash 深链，可分享） ══════════ */
  function setView(name, keepHash) {
    if (['prompt', 'gen', 'an', 'lab'].indexOf(name) < 0) name = 'prompt';
    Array.prototype.forEach.call($('nav').children, function (b) {
      b.classList.toggle('on', b.dataset.view === name);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.view'), function (v) {
      v.classList.toggle('on', v.id === 'view-' + name);
    });
    Array.prototype.forEach.call(document.querySelectorAll('#railL .railDot'), function (b) {
      b.classList.toggle('on', b.dataset.view === name);
    });
    var mainTxt = { prompt: '编译', gen: '生成', an: '拆解', lab: '刷新' }[name] || '操作';
    if ($('railMainTxt')) $('railMainTxt').textContent = mainTxt;
    if (!keepHash) { try { history.replaceState(null, '', '#' + name); } catch (e) {} }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  Array.prototype.forEach.call($('nav').children, function (btn) {
    btn.addEventListener('click', function () { setView(btn.dataset.view); });
  });
  function gotoView(name) { setView(name); }
  window.addEventListener('hashchange', function () { setView(location.hash.slice(1) || 'prompt', true); });

  /* ══════════ 上游体检 ══════════ */
  function health() {
    fetch('/healthz').then(function (r) { return r.json(); }).then(function (j) {
      $('upGen').className = j[GEN] && j[GEN].up ? 'ok' : 'bad';
      $('upAn').className = j[AN] && j[AN].up ? 'ok' : 'bad';
    }).catch(function () { $('upGen').className = 'bad'; $('upAn').className = 'bad'; });
  }
  health(); setInterval(health, 15000);

  /* ══════════ 模块一：提示词工坊 ══════════ */
  function chips(boxId, opts, key, multi) {
    var box = $(boxId); box.innerHTML = '';
    opts.forEach(function (o) {
      var v = typeof o === 'object' ? o.v : o;
      var label = typeof o === 'object' ? o.l : o;
      var b = document.createElement('span');
      b.className = 'chip' + (multi ? ' multi' : '');
      b.textContent = label;
      b.dataset.v = String(v);
      if (multi ? (state[key] || []).indexOf(v) > -1 : state[key] === v) b.classList.add('on');
      b.addEventListener('click', function () {
        if (multi) {
          var cur = state[key], i = cur.indexOf(v);
          if (i > -1) cur.splice(i, 1); else cur.push(v);
        } else {
          if (state[key] === v) return;
          state[key] = v;
          Array.prototype.forEach.call(box.children, function (c) { c.classList.remove('on'); });
        }
        b.classList.toggle('on');
        if (key === 'dialogue') $('linesWrap').style.display = state.dialogue ? 'block' : 'none';
      });
      box.appendChild(b);
    });
  }

  function initPromptForm() {
    chips('c-type', T.types.map(function (t) { return { v: t.k, l: t.cn }; }), 'type', false);
    chips('c-platform', [{ v: 'h3', l: 'MiniMax H3' }, { v: 'kling', l: '可灵' }, { v: 'doubao', l: '豆包' }], 'platform', true);
    chips('c-h3zh', [{ v: true, l: '纯中文（默认）' }, { v: false, l: '标准三字段（英文标签）' }], 'h3Zh', false);
    chips('c-duration', T.durations.map(function (d) { return { v: d, l: d + 's' }; }), 'duration', false);
    chips('c-ratio', T.ratios, 'ratio', false);
    chips('c-dialogue', [{ v: false, l: '无对话' }, { v: true, l: '有对话 / 口型' }], 'dialogue', false);
    chips('c-lang', T.langs, 'lang', true);
    chips('c-cast', [{ v: '', l: '不指定' }].concat(T.cast.map(function (c) { return { v: c, l: c }; })), 'cast', false);
    chips('c-scene', T.scenes, 'scene', true);
    chips('c-style', [{ v: '', l: '不指定' }].concat(T.styles.map(function (c) { return { v: c, l: c }; })), 'style', false);
    chips('c-cam', [{ v: '', l: '不指定' }].concat(T.cams.map(function (c) { return { v: c, l: c }; })), 'cam', false);
    chips('c-look', T.look, 'look', true);
    chips('c-music', [{ v: '', l: '不指定' }].concat(T.music), 'music', false);
    chips('c-transition', [{ v: '', l: '由你定' }].concat(T.transition.map(function (c) { return { v: c, l: c }; })), 'transition', false);
    chips('c-perform', [{ v: '', l: '由你定' }].concat(T.perf.map(function (c) { return { v: c, l: c }; })), 'perform', false);
    chips('c-emotion', [{ v: '', l: '由你定' }].concat(T.emotion.map(function (c) { return { v: c, l: c }; })), 'emotion', true);
    chips('c-partner', [{ v: '', l: '由你定' }].concat(T.partner.map(function (c) { return { v: c, l: c }; })), 'partner', false);
    chips('c-neg', T.negHard.map(function (n) { return { v: n, l: '🔒 ' + n }; })
      .concat(T.negOpt.map(function (n) { return { v: n, l: n }; })), 'neg', true);
    // 硬底线锁死
    Array.prototype.forEach.call($('c-neg').children, function (c) {
      if (T.negHard.indexOf(c.dataset.v) > -1) { c.classList.add('on', 'lock'); c.style.opacity = '.6'; }
    });
    $('c-neg').addEventListener('click', function (e) {
      var c = e.target.closest('.chip'); if (!c) return;
      if (T.negHard.indexOf(c.dataset.v) > -1) {
        if (state.neg.indexOf(c.dataset.v) < 0) state.neg.push(c.dataset.v);
        c.classList.add('on'); c.style.opacity = '.6';
      }
    }, true);
  }

  function collect() {
    return {
      idea: $('idea').value.trim(),
      type: state.type, platforms: state.platform.slice(), duration: state.duration, ratio: state.ratio,
      dialogue: state.dialogue, languages: state.lang.slice(), cast: state.cast, scenes: state.scene.slice(),
      imageMode: state.image, charDetail: $('charDetail').value.trim(),
      style: state.style, cam: state.cam, look: state.look.slice(), music: state.music,
      transition: state.transition, perform: state.perform, emotion: state.emotion.slice(), partner: state.partner,
      negatives: state.neg.slice(), h3Zh: state.h3Zh,
      lines: $('lines').value.split(/\n/).filter(Boolean)
    };
  }

  function compile() {
    var intake = collect();
    if (!intake.idea) { toast('先写一句想法'); return; }
    if (!intake.platforms.length) { toast('至少选一个平台'); return; }
    var r = H3C.compile(intake);
    state.lastCompile = r;
    state.outTabs = [];
    if (intake.platforms.indexOf('h3') > -1) state.outTabs.push({ name: 'MiniMax H3', body: r.h3.body });
    if (intake.platforms.indexOf('kling') > -1) state.outTabs.push({ name: '可灵 Kling', body: r.kling.body });
    if (intake.platforms.indexOf('doubao') > -1) state.outTabs.push({ name: '豆包 Seedance', body: r.doubao.body });
    state.outIdx = 0;

    var tabs = $('outTabs'); tabs.innerHTML = '';
    state.outTabs.forEach(function (t, i) {
      var b = document.createElement('div');
      b.className = 'subtab' + (i === 0 ? ' on' : '');
      b.textContent = t.name;
      b.addEventListener('click', function () {
        state.outIdx = i;
        Array.prototype.forEach.call(tabs.children, function (c) { c.classList.remove('on'); });
        b.classList.add('on'); paintOut();
      });
      tabs.appendChild(b);
    });
    // 技能命中：把你选的每一项，显式对应到技能库里的那条描写（先算，再画输出）
    var hits = H3C.skillHits(intake);
    state.hits = hits;
    $('skillHits').innerHTML = hits.length
      ? '<span class="hitsLbl">本次命中 ' + hits.length + ' 条技能' + (r.intake && r.intake._auto && r.intake._auto.length ? '（' + r.intake._auto.join('/') + ' 按片种自动补齐）' : '') + '</span>'
        + hits.map(function (h) {
          return '<span class="hit" title="' + esc(h.d) + '"><i>' + h.g + '</i>' + esc(h.n) + '</span>';
        }).join('')
      : '<span class="hitsLbl">还没选风格 / 运镜 / 光影，用默认描写</span>';
    paintOut();
    renderShotPreview(intake);
    try { renderSide(); v33Size(); } catch (e) { }
    pushPromptHist(intake, state.outTabs[0]);
    $('diag').innerHTML = '';
    if (!r.diagnostics.length) {
      $('diag').innerHTML = '<div class="d info"><span class="tag">PASS</span><div>结构检查通过：运镜、时长、负向都没有冲突。</div></div>';
    } else {
      r.diagnostics.forEach(function (d) {
        var n = document.createElement('div');
        n.className = 'd ' + (d.level === 'error' ? 'err' : d.level === 'warn' ? 'warn' : 'info');
        n.innerHTML = '<span class="tag">' + d.code + '</span><div><b>' + esc(d.msg) + '</b><br><span class="fix">' + esc(d.fix) + '</span></div>';
        $('diag').appendChild(n);
      });
    }
    // 竖排布局下结果在下方，编译完滚过去
    try { if (!/[?&]noscroll=1/.test(location.search)) $('outTabs').scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
  }
  function renderShotPreview(intake) {
    var box = $('shotPreview'); if (!box) return;
    var shots = H3C.planShots({ duration: intake.duration, ratio: intake.ratio });
    var cam = intake.cam || '未指定运镜';
    var size = { '缓慢推近特写': '中景 → 特写', '环绕运镜': '中景环绕', '手持跟拍': '中近景跟拍', '宏大航拍感': '大全景俯拍', '多镜头快切': '全 → 中 → 特', '静止固定机位': '固定中景' }[intake.cam] || '中景';
    box.innerHTML = shots.map(function (s, i) {
      var d = (s.end - s.start).toFixed(1);
      return '<div class="spItem"><b>第 ' + (i + 1) + ' 镜</b><span class="spT">' + s.start.toFixed(1) + '–' + s.end.toFixed(1) + 's</span>'
        + '<em>' + esc(size) + ' · ' + esc(cam) + '</em><i>' + d + ' 秒</i></div>';
    }).join('') + '<div class="spFoot">共 ' + shots.length + ' 镜 · 总长 ' + (intake.duration || 5) + ' 秒 · ' + (intake.ratio || '9:16') + '</div>';
  }

  function paintOut() {
    var t = state.outTabs[state.outIdx]; if (!t) return;
    $('out').value = t.body;
    var camTxt = state.cam ? '1 段（' + state.cam + '）' : '未指定';
    $('outMeta').textContent = t.body.length + ' 字 · 运镜 ' + camTxt + ' · 技能 ' + (state.hits ? state.hits.length : 0) + ' 条 · 负向 ' + T.negHard.length + ' 条起';
  }
  $('compile').addEventListener('click', compileFlow);
  if ($('genLinesBtn')) $('genLinesBtn').addEventListener('click', async function () {
    var btn = this; btn.disabled = true;
    if ($('linesMsg')) $('linesMsg').textContent = '正在写…';
    try {
      var ls = await genLines();
      toast(ls.length ? '已写 ' + ls.length + ' 句台词' : '生成失败');
    } catch (e) {
      if ($('linesMsg')) $('linesMsg').textContent = e.message;
      toast('台词生成失败');
    } finally { btn.disabled = false; }
  });
  $('copyOut').addEventListener('click', function () { copy($('out').value); });
  $('out').addEventListener('input', function () { if (state.outTabs[state.outIdx]) state.outTabs[state.outIdx].body = $('out').value; });
  $('toGen').addEventListener('click', function () {
    if (!$('out').value.trim()) { toast('先编译'); return; }
    $('genPrompt').value = $('out').value;
    gotoView('gen'); toast('提示词已带入生成');
  });
  $('demoPrompt').addEventListener('click', function () {
    $('idea').value = '透亮琉璃瓶的洗发水静置纯白洗漱台，膏体透过瓶身泛柔光，暖金自然光斜洒';
    $('charDetail').value = '500ml 透明琉璃瓶，白色泵头，竖排留白标签，冷水蓝配色';
    state.type = 'product'; state.platform = ['h3', 'kling', 'doubao']; state.duration = 5; state.ratio = '9:16';
    state.image = '有图'; state.style = '极简高级'; state.cam = '缓慢推近特写';
    state.scene = ['浴室 / 洗漱台']; state.look = ['微景深虚化', '干净明亮', '柔和暖光']; state.music = '温暖钢琴';
    state.transition = '自然长镜头'; state.perform = '高级质感'; state.emotion = ['自然微笑']; state.partner = '独处';
    state.lang = ['中文']; state.cast = '东南亚';
    Array.prototype.forEach.call($('c-neg').children, function (c) {
      c.classList.toggle('on', T.negHard.indexOf(c.dataset.v) > -1 || c.dataset.v === '过度磨皮 / 塑料感');
    });
    syncForm(); toast('示例已填入，点编译');
  });

  function syncForm() {
    var map = { 'c-type': 'type', 'c-platform': 'platform', 'c-duration': 'duration', 'c-ratio': 'ratio',
      'c-dialogue': 'dialogue', 'c-lang': 'lang', 'c-cast': 'cast',
      'c-scene': 'scene', 'c-style': 'style', 'c-cam': 'cam', 'c-look': 'look', 'c-music': 'music', 'c-h3zh': 'h3Zh',
      'c-transition': 'transition', 'c-perform': 'perform', 'c-emotion': 'emotion', 'c-partner': 'partner' };
    Object.keys(map).forEach(function (id) {
      var k = map[id], box = $(id); if (!box) return;
      Array.prototype.forEach.call(box.children, function (c) {
        var v = c.dataset.v;
        var on = Array.isArray(state[k]) ? state[k].indexOf(v) > -1
          : (k === 'duration' ? Number(v) === Number(state[k])
            : k === 'dialogue' ? String(state[k]) === v : String(state[k] || '') === v);
        c.classList.toggle('on', on);
      });
    });
    $('linesWrap').style.display = state.dialogue ? 'block' : 'none';
    if ($('prodWrap')) $('prodWrap').style.display = state.image === '有图' ? 'block' : 'none';
  }

  /* ══════════ 模块二：视频生成 ══════════ */
  /* 每个能力一张线稿插画，按 art 字段区分 */
  var ART = {
    clone: '<rect x="16" y="9" width="15" height="24" rx="7.5"/><path d="M23.5 33v6M17 39h13"/>'
      + '<path d="M44 23c3.2-7 3.2 7 6.4 0s3.2 7 6.4 0" class="mDraw"/>'
      + '<path d="M70 23h30" stroke-dasharray="3 4" opacity=".6"/>',
    grid6: '<rect x="10" y="8" width="26" height="13" rx="3"/><rect x="10" y="25" width="26" height="13" rx="3"/>'
      + '<rect x="44" y="8" width="26" height="13" rx="3"/><rect x="44" y="25" width="26" height="13" rx="3"/>'
      + '<rect x="78" y="8" width="26" height="13" rx="3"/><rect x="78" y="25" width="26" height="13" rx="3"/>',
    frames: '<rect x="12" y="12" width="46" height="26" rx="4"/>'
      + '<rect x="26" y="7" width="46" height="26" rx="4" opacity=".55"/>'
      + '<path d="M80 25h16m-5-5 5 5-5 5" class="mDraw"/>'
      + '<path d="M104 18v18" opacity=".45"/>',
    text2video: '<path d="M12 14h34M12 22h26M12 30h30" stroke-linecap="round"/>'
      + '<path d="M62 10l22 14-22 14z" class="mDraw"/>'
      + '<path d="M92 33h16" opacity=".4"/>',
    grid9: '<g opacity=".9"><rect x="18" y="8" width="20" height="11" rx="2"/><rect x="42" y="8" width="20" height="11" rx="2"/>'
      + '<rect x="66" y="8" width="20" height="11" rx="2"/><rect x="18" y="22" width="20" height="11" rx="2"/>'
      + '<rect x="42" y="22" width="20" height="11" rx="2"/><rect x="66" y="22" width="20" height="11" rx="2"/></g>',
    speed: '<circle cx="26" cy="24" r="10"/>'
      + '<path d="M44 18h30M44 24h42M44 30h24" stroke-linecap="round" class="mDraw"/>',
    frame1080: '<rect x="12" y="10" width="40" height="25" rx="4"/>'
      + '<path d="M20 27v-8h5a3 3 0 0 1 0 6h-5" opacity=".8"/><circle cx="37" cy="23" r="4" opacity=".8"/>'
      + '<path d="M60 30V15l-4 3" class="mDraw"/><path d="M72 30v-9l-3 2" class="mDraw"/>'
      + '<path d="M86 15v15h4" class="mDraw"/>',
    frameaudio: '<rect x="12" y="10" width="34" height="25" rx="4"/>'
      + '<path d="M14 22l3-7 4 12 3-8 3 5 3-3 4 6 3-9 3 6 3-4" stroke-linecap="round" class="mDraw"/>'
      + '<path d="M62 12v22M70 17v12M78 9v28M86 20v6" stroke-linecap="round"/>'
  };
  function artSvg(kind) {
    return '<svg viewBox="0 0 118 46" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round">'
      + (ART[kind] || ART.frame1080) + '</svg>';
  }

  /* ══════════ 价格 / 预计扣费 ══════════ */
  function priceInfo(m) {
    return PRICE_MAP[m.id] || (m.kind === 'tts2'
      ? { p0001: 0.001, label: '¥0.001/秒（按字数估）' }
      : { p480: 0.05, p768: 0.08, p1080: 0.10, p1440: 0.09, label: '¥0.05~0.10/秒' });
  }
  function unitPriceFor(m) {
    var p = priceInfo(m);
    if (!m.res || !m.res.length) return p.p768 || 0.08;
    var q = ($('quality') && $('quality').value) || '';
    if (/^1440p/.test(q)) return p.p1440 || 0.09;
    if (/^(1088p|1080p)/.test(q)) return p.p1080 || 0.10;
    if (/^768p/.test(q)) return p.p768 || 0.08;
    return p.p480 || 0.05;
  }
  function estCostNow() {
    var m = state.model; if (!m) return null;
    if (m.kind === 'tts2') {
      var chars = ($('genPrompt').value || '').length;
      return { kind: 'tts2', cost: Math.max(0.01, chars / 4 * 0.001), unit: 0.001, dur: 0, q: '按字数', label: priceInfo(m).label };
    }
    var u = unitPriceFor(m);
    var dur = +$('duration').value || 5;
    var q = ($('quality') && $('quality').value) || '平台默认';
    return { kind: 'video', cost: dur * u, unit: u, dur: dur, q: q, label: priceInfo(m).label };
  }
  function updateEst() {
    var el = $('estCost'); if (!el) return;
    var e = estCostNow();
    if (!e) { el.textContent = ''; return; }
    if (e.kind === 'tts2') {
      el.textContent = '💰 预计扣费 ≈ ¥' + e.cost.toFixed(3) + '（' + e.label + '，最低 ¥0.01，以平台账单为准）';
    } else {
      el.textContent = '💰 预计扣费 ≈ ¥' + e.cost.toFixed(2) + '（' + e.q + ' 画质 · ' + e.dur + ' 秒 × ¥' + e.unit.toFixed(3) + '/秒 · ' + e.label + '，以平台账单为准）';
    }
  }
  function priceDetail(m) {
    var p = priceInfo(m);
    if (m.kind === 'tts2') return '按文本长度估算：约 ¥0.001/秒，最低 ¥0.01';
    var parts = [];
    if (p.p480) parts.push('480p ¥' + p.p480.toFixed(3) + '/秒');
    if (p.p768) parts.push('768p ¥' + p.p768.toFixed(3) + '/秒');
    if (p.p1080) parts.push('1080/1088p ¥' + p.p1080.toFixed(3) + '/秒');
    if (p.p1440) parts.push('1440p ¥' + p.p1440.toFixed(3) + '/秒');
    return parts.join(' · ') + '（平台高峰价，以账单为准）';
  }  function moneyText(e) {
    if (!e) return '';
    return '¥' + (e.kind === 'tts2' ? e.cost.toFixed(3) : e.cost.toFixed(2));
  }
  function friendlyErr(msg) {
    var s = String(msg || '');
    if (/401/.test(s)) return 'API 令牌无效或已过期（401），请到 8766 控制台重新复制令牌';
    if (/403/.test(s)) return 'API 令牌无权使用这个能力（403）';
    if (/429/.test(s)) return '平台限流（429），请稍后再试';
    return s || '提交失败';
  }

  function loadModels() {
    return fetch('models.json').then(function (r) { return r.json(); }).then(function (arr) {
      MODELS = arr;
      var box = $('models'); box.innerHTML = '';
      arr.forEach(function (m, i) {
        var d = document.createElement('div');
        d.className = 'model';
        d.style.setProperty('--h', m.hue || 210);
        d.style.setProperty('--d', (0.35 * i) + 's');
        d.innerHTML = '<div class="mBanner"><span class="mTag">' + esc(m.focus || m.tagline || '') + '</span>'
          + artSvg(m.art) + '</div>'
          + '<div class="mMain"><h4>' + esc(m.name) + '</h4>'
          + '<p>' + esc(m.desc || m.tagline || '') + '</p>'
          + '<div class="mBadges">' + badges(m) + '</div>'
          + '<div class="mPrice" title="' + esc(priceDetail(m)) + '">' + esc(priceInfo(m).label) + '</div></div>';
        d.addEventListener('click', function () {
          state.model = m;
          Array.prototype.forEach.call(box.children, function (c) { c.classList.remove('on'); });
          d.classList.add('on');
          applyModel(m);
        });
        box.appendChild(d);
      });
      var first = arr.find(function (m) { return m.kind === 'video' && m.imgMax === 0 && m.audMax === 0; }) || arr.find(function (m) { return m.kind === 'video'; }) || arr[0];
      var idx = arr.indexOf(first);
      if (box.children[idx]) box.children[idx].click();
    }).catch(function () { setStatus('genStatus', 'genText', 'err', '能力列表加载失败，请重新登录后刷新页面。'); });
  }
  function badges(m) {
    var b = [];
    if (m.kind === 'tts2') b.push('配音');
    if (m.maxDur) b.push('≤' + m.maxDur + 's');
    b.push('图 ' + (m.imgMax || 0));
    if (m.audio) b.push('音 ' + (m.audMax || 0));
    if (m.needImg) b.push('必图');
    if (m.reqAudio) b.push('必音');
    return b.map(function (x) { return '<s>' + x + '</s>'; }).join('');
  }
  function applyModel(m) {
    var isTts = m.kind === 'tts2';
    $('duration').max = m.maxDur || 15;
    if (+$('duration').value > (m.maxDur || 15)) $('duration').value = m.maxDur;
    $('durVal').textContent = $('duration').value;
    $('audioWrap').style.display = (m.audio || isTts) ? 'block' : 'none';
    $('imgHint').textContent = m.needImg
      ? (m.id === 'minimax_h3_lightx2v' ? '需要 2 张：首帧 + 尾帧' : '必填，最多 ' + (m.imgMax || 6) + ' 张')
      : (m.imgMax ? '可选，最多 ' + m.imgMax + ' 张' : '该能力不需要图片');
    $('audHint').textContent = (m.audMax || 0) ? '最多 ' + (m.audMax || 1) + ' 段' + (m.reqAudio ? '（必填）' : '') : '';
    var q = $('quality'), ob = $('orient');
    q.innerHTML = ''; if (ob) ob.innerHTML = '';
    state.resList = (m.res || []).map(function (r) {
      var mm = r.match(/(\d+p)/); var oo = r.indexOf('竖') > -1 ? '竖' : r.indexOf('横') > -1 ? '横' : '';
      return { raw: r, h: mm ? mm[1] : r, o: oo };
    });
    var hs = []; state.resList.forEach(function (x) { if (hs.indexOf(x.h) < 0) hs.push(x.h); });
    var os = []; state.resList.forEach(function (x) { if (x.o && os.indexOf(x.o) < 0) os.push(x.o); });
    if (hs.length) hs.forEach(function (x) { var o = document.createElement('option'); o.value = x; o.textContent = x; q.appendChild(o); });
    else { var o0 = document.createElement('option'); o0.value = ''; o0.textContent = '自动（平台默认）'; q.appendChild(o0); }
    if (ob) {
      if (os.length) os.forEach(function (x) { var o = document.createElement('option'); o.value = x; o.textContent = x === '竖' ? '9:16 竖屏' : '16:9 横屏'; ob.appendChild(o); });
      else { var o1 = document.createElement('option'); o1.value = ''; o1.textContent = '自动'; ob.appendChild(o1); }
    }
    state.imgs = []; state.auds = []; renderThumbs();
    $('genNote').textContent = m.desc || '';
    updateEst();
  }

  $('duration').addEventListener('input', function () { $('durVal').textContent = this.value; updateEst(); });
  $('quality').addEventListener('change', updateEst);
  $('orient').addEventListener('change', updateEst);
  $('genPrompt').addEventListener('input', function () { if (state.model && state.model.kind === 'tts2') updateEst(); });

  function readFile(file) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { res(fr.result); };
      fr.onerror = rej;
      fr.readAsDataURL(file);
    });
  }
  function bindDrop(dropId, fileId, kind) {
    var drop = $(dropId), input = $(fileId);
    drop.addEventListener('click', function () { input.click(); });
    ['dragenter', 'dragover'].forEach(function (e) {
      drop.addEventListener(e, function (ev) { ev.preventDefault(); drop.classList.add('over'); });
    });
    ['dragleave', 'drop'].forEach(function (e) {
      drop.addEventListener(e, function (ev) { ev.preventDefault(); drop.classList.remove('over'); });
    });
    drop.addEventListener('drop', function (ev) {
      handle(Array.prototype.slice.call(ev.dataTransfer.files));
    });
    input.addEventListener('change', function () { handle(Array.prototype.slice.call(input.files)); input.value = ''; });

    function handle(files) {
      var m = state.model;
      var max = kind === 'img' ? (m && m.imgMax) || 0 : (m && m.audMax) || 0;
      if (!max) { toast('当前能力不支持' + (kind === 'img' ? '图片' : '音频')); return; }
      var list = kind === 'img' ? state.imgs : state.auds;
      var room = max - list.length;
      if (room <= 0) { toast('已达上限 ' + max); return; }
      files.slice(0, room).forEach(function (f) {
        readFile(f).then(function (data) {
          list.push({ name: f.name, data: data });
          renderThumbs();
        });
      });
    }
  }
  function renderThumbs() {
    var ib = $('imgThumbs'), ab = $('audThumbs');
    ib.innerHTML = state.imgs.map(function (x, i) {
      return '<figure><img src="' + x.data + '" alt=""><b data-i="' + i + '" data-k="img">×</b></figure>';
    }).join('');
    ab.innerHTML = state.auds.map(function (x, i) {
      return '<figure style="display:flex;align-items:center;justify-content:center;font-size:10px;color:#8ba0c0">' +
        esc(x.name.slice(0, 8)) + '<b data-i="' + i + '" data-k="aud">×</b></figure>';
    }).join('');
    [ib, ab].forEach(function (box) {
      box.onclick = function (e) {
        var b = e.target.closest('b'); if (!b) return;
        (b.dataset.k === 'img' ? state.imgs : state.auds).splice(+b.dataset.i, 1);
        renderThumbs();
      };
    });
  }

  function setStatus(boxId, textId, cls, text) {
    var b = $(boxId); b.className = 'status ' + cls; $(textId).textContent = text;
  }
  function saveToken(t) { try { localStorage.setItem('h3studio.token', t); } catch (e) {} }
  function loadToken() {
    try { var t = localStorage.getItem('h3studio.token'); if (t) $('token').value = t; } catch (e) {}
  }
  $('token').addEventListener('change', function () { saveToken(this.value.trim()); });

  async function generate() {
    var m = state.model;
    function missing(message, field) {
      setStatus('genStatus', 'genText', 'err', message); toast(message);
      if (field) $(field).focus();
    }
    if (!m) { missing('请先选择生成能力；如果列表为空，请刷新页面。'); return; }
    var token = $('token').value.trim();
    if (!token) { missing('请填写自己的 H3 API 令牌后再生成。', 'token'); return; }
    saveToken(token);
    var prompt = $('genPrompt').value.trim();
    if (!prompt) { missing(m.kind === 'tts2' ? '请填写要朗读的台词。' : '请填写视频提示词。', 'genPrompt'); return; }
    if (m.needImg && state.imgs.length < (m.id === 'minimax_h3_lightx2v' ? 2 : 1)) {
      missing(m.id === 'minimax_h3_lightx2v' ? '需要首帧和尾帧两张图。' : '该能力需要参考图，请上传图片或切换到文生视频。'); return;
    }
    if (m.reqAudio && !state.auds.length) { missing('该能力需要参考音频，请上传音频。'); return; }

    $('go').disabled = true;
    setStatus('genStatus', 'genText', 'busy', '提交中…');
    $('genBar').style.display = 'block'; $('genBar').firstElementChild.style.width = '8%';

    // 先快速探一下 8766 控制台：卡死/重启中时直接提示，不让页面无限“提交中”
    try {
      var hc = typeof AbortController === 'function' ? new AbortController() : null;
      var ht = hc ? setTimeout(function () { hc.abort(); }, 4000) : null;
      var hr = await fetch(GEN + '/api/tasks', { signal: hc ? hc.signal : undefined, cache: 'no-store' });
      if (ht) clearTimeout(ht);
      if (!hr.ok) throw new Error('控制台返回 ' + hr.status);
    } catch (e) {
      $('go').disabled = false;
      $('genBar').style.display = 'none';
      setStatus('genStatus', 'genText', 'err', '❌ 8766 控制台暂时无响应（可能正在自动重启），请 1 分钟后再点生成');
      return;
    }

    var workflow = m.kind === 'tts2' ? (m.id || 'indextts2-v1') : m.id;
    // 按当前能力 + 画质档 + 时长预估扣费（平台高峰价，以账单为准）
    var est = estCostNow();
    if (est) setStatus('genStatus', 'genText', 'busy', '提交中… · 预计 ' + moneyText(est));
    var payload;
    if (m.kind === 'tts2') {
      payload = { prompt_text: prompt, prompt_simple: state.auds[0].data, emo_control_method: '与音色参考音频相同' };
    } else {
      payload = { duration: +$('duration').value, prompt: prompt };
      if (m.res && m.res.length) {
        var qv = $('quality').value, ov = $('orient') ? $('orient').value : '';
        var hit = (state.resList || []).filter(function (x) { return x.h === qv && (!ov || x.o === ov); })[0]
          || (state.resList || []).filter(function (x) { return x.h === qv; })[0];
        payload.resolution = hit ? hit.raw : (m.res[0]);
      }
      if (m.id === 'minimax_h3_lightx2v') {
        payload.first_frame = state.imgs[0].data; payload.last_frame = state.imgs[1].data;
      } else {
        state.imgs.forEach(function (x, i) { payload['ref_image_' + i] = x.data; });
      }
      state.auds.forEach(function (x, i) { payload['ref_audio_' + i] = x.data; });
    }

    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var kill = ctrl ? setTimeout(function () { ctrl.abort(); }, 100000) : null;
    var subT0 = Date.now();
    var subTick = setInterval(function () {
      setStatus('genStatus', 'genText', 'busy', '提交中… 已等 ' + Math.round((Date.now() - subT0) / 1000) + 's' + (est ? ' · 预计 ' + moneyText(est) : '') + '（8766 控制台无响应会自动超时）');
    }, 1000);

    try {
      var r = await fetch(GEN + '/api/generate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        signal: ctrl ? ctrl.signal : undefined,
        body: JSON.stringify({ workflow: workflow, token: token, payload: payload })
      });
      if (kill) clearTimeout(kill);
      clearInterval(subTick);
      var j = await r.json();
      if (j.code !== 'Success') throw new Error(j.msg || j.error || j.code || '提交失败');
      $('genBar').firstElementChild.style.width = '14%';
      showTaskId(j.data.task_id);
      saveLastTask({ task: j.data.task_id, token: token, kind: (m && m.kind) || '', id: (m && m.id) || '', t0: Date.now(), est: est });
      poll(j.data.task_id, token, m, { est: est });
    } catch (e) {
      if (kill) clearTimeout(kill);
      clearInterval(subTick);
      $('go').disabled = false;
      if (e && e.name === 'AbortError') e = new Error('提交超时（100 秒）：8766 控制台没有响应，请稍后重试');
      var failMsg = friendlyErr(e.message);
      if (est) failMsg += ' · 本次未提交成功，不会扣费（预估 ' + moneyText(est) + '）';
      setStatus('genStatus', 'genText', 'err', '❌ ' + failMsg);
      $('genBar').style.display = 'none';
    }
  }

  /* ── 生成任务：任务 ID 持久化 + 健壮轮询（网络抖动不中断，秒数一直走） ── */
  var GEN_TASK_KEY = 'lumen.lastTask';
  var lastTaskId = '';
  function fmtElapsed(sec) {
    sec = Math.max(0, Math.round(sec));
    var mm = Math.floor(sec / 60), ss = sec % 60;
    return mm > 0 ? (mm + ' 分 ' + (ss < 10 ? '0' : '') + ss + ' 秒') : (ss + ' 秒');
  }
  function saveLastTask(obj) { try { localStorage.setItem(GEN_TASK_KEY, JSON.stringify(obj)); } catch (e) {} }
  function clearLastTask() { try { localStorage.removeItem(GEN_TASK_KEY); } catch (e) {} }
  function showTaskId(id) {
    lastTaskId = id || '';
    if ($('genTaskHint')) $('genTaskHint').textContent = id ? '任务 ID：' + id : '';
  }
  function waitMs(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  async function poll(task, token, m, opts) {
    opts = opts || {};
    var t0 = opts.t0 || Date.now();
    var errors = 0;
    m = m || {};
    showTaskId(task);
    $('genBar').style.display = 'block';
    while (true) {
      var elapsed = (Date.now() - t0) / 1000;
      // 先更新“已等多久”：即使这次请求失败，秒数也不会停在原处
      setStatus('genStatus', 'genText', 'busy', '⏳ 查询中 · 已等 ' + fmtElapsed(elapsed) + ' · 任务 ' + task.slice(0, 8));
      try {
        var r = await fetch(GEN + '/api/result?task=' + encodeURIComponent(task) + '&token=' + encodeURIComponent(token) + '&_=' + Date.now());
        var j = await r.json();
        if (j.code && j.code !== 'Success' && !j.data) throw new Error(j.msg || j.code);
        var d = j.data || {};
        var st = String(d.status || '').toUpperCase();
        errors = 0;
        if (st === 'SUCCESS') {
          var res = d.results || [];
          var hit = res.find(function (x) { return x.type === 'video' || /mp4|webm/.test(x.file_type || ''); })
            || res.find(function (x) { return x.type === 'audio' || /wav|mp3/.test(x.file_type || ''); })
            || res[0];
          if (!hit || !hit.url) throw new Error('结果里没有可用文件');
          var url = hit.url, local = '';
          var fname = (m.kind === 'tts2' ? 'tts_' : 'h3_') + Date.now() + (m.kind === 'tts2' ? '.wav' : '.mp4');
          for (var attempt = 1; attempt <= 2 && !local; attempt++) {
            try {
              var s = await fetch(GEN + '/api/cache', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url: url, name: fname })
              }).then(function (x) { return x.json(); });
              if (s.code === 'Success' && s.file) local = GEN + '/api/local/' + s.file;
            } catch (e) { /* 下一轮重试 */ }
            if (!local && attempt < 2) await waitMs(2500);
          }
          showResult(local || url, m.kind === 'tts2');
          $('genBar').firstElementChild.style.width = '100%';
          var estTxt = opts.est ? ' · 预计 ' + moneyText(opts.est) : '';
          setStatus('genStatus', 'genText', 'ok', '✅ 完成 · 耗时 ' + fmtElapsed((Date.now() - t0) / 1000) + (local ? ' · 已存本地' : ' · 平台地址播放') + estTxt);
          $('go').disabled = false;
          clearLastTask();
          loadSrvTasks();
          setTimeout(function () { if ($('genBar')) $('genBar').style.display = 'none'; }, 3000);
          return;
        }
        if (st === 'FAILED' || st === 'FAIL') {
          clearLastTask();
          $('go').disabled = false;
          setStatus('genStatus', 'genText', 'err', '❌ 生成失败：' + (d.msg || d.reason || '平台返回 FAILED'));
          $('genBar').style.display = 'none';
          return;
        }
        var pct = Math.min(95, 14 + Math.floor(elapsed / 4));
        $('genBar').firstElementChild.style.width = pct + '%';
        setStatus('genStatus', 'genText', 'busy', '⏳ ' + (st || 'PENDING') + ' · 已等 ' + fmtElapsed(elapsed) + ' · 任务 ' + task.slice(0, 8));
      } catch (e) {
        errors++;
        // 网络抖动 / 8766 服务重启时不放弃：任务 ID 已保存，继续重试
        if (errors >= 15) {
          setStatus('genStatus', 'genText', 'err', '⚠ 查询中断（' + e.message + '）。任务 ID 已保存，稍后可点「按任务 ID 恢复」');
          $('go').disabled = false;
          return;
        }
        setStatus('genStatus', 'genText', 'busy', '⚠ 网络波动，重试 ' + errors + '/15 · 已等 ' + fmtElapsed((Date.now() - t0) / 1000));
        await waitMs(Math.min(3000 * errors, 15000));
        continue;
      }
      if (elapsed > 45 * 60) {
        setStatus('genStatus', 'genText', 'err', '超时：45 分钟未完成。任务 ID 已保存，可点「按任务 ID 恢复」继续查');
        $('go').disabled = false;
        return;
      }
      await waitMs(2000);
    }
  }

  function showResult(url, isAudio) {
    if ($('genEmpty')) $('genEmpty').style.display = 'none';
    var shell = $('videoShell');
    shell.classList.add('on');
    var v = $('video');
    if (isAudio) {
      v.onerror = null;
      v.style.display = 'none';
      var a = shell.querySelector('audio');
      if (!a) { a = document.createElement('audio'); a.controls = true; a.style.width = '100%'; a.style.marginTop = '12px'; shell.appendChild(a); }
      a.src = url; a.style.display = 'block';
    } else {
      var old = shell.querySelector('audio'); if (old) old.style.display = 'none';
      // 本地成片：在线播放走 720p 低码率预览（带 Range，可拖动、不卡）；下载按钮仍是原片
      var preview = url.indexOf('/api/local/') > -1 ? url.replace('/api/local/', '/api/preview/') : url;
      v.onerror = function () { v.onerror = null; v.src = url; };
      v.preload = 'metadata';
      v.playsInline = true;
      v.style.display = 'block';
      v.src = preview;
    }
    var dl = $('dl'); dl.href = url; dl.style.display = 'inline-block';
    dl.setAttribute('download', url.split('/').pop().split('?')[0] || 'h3.mp4');
    $('genMeta').textContent = url.indexOf('/api/local/') > -1
      ? '在线播放：低码率预览（下载按钮是原片）'
      : url;
    if ($('genNote')) {
      $('genNote').textContent = '正在准备在线预览…（第一次播放会转码几秒）';
      v.onloadeddata = function () {
        if ($('genNote')) $('genNote').textContent = '在线播放为低码率预览（更流畅）；要原片点「下载成片」。公网播放卡顿时建议下载观看。';
      };
    }
  }

  async function loadSrvTasks() {
    try {
      var j = await fetch(GEN + '/api/tasks').then(function (r) { return r.json(); });
      var hid = {};
      try { hid = JSON.parse(localStorage.getItem('lumen.hiddenTasks') || '{}'); } catch (er) { }
      var arr = (j.tasks || []).filter(function (x) { return !hid[x.task_id]; }).slice(0, 8);
      var box = $('srvTasks');
      if (!arr.length) { box.innerHTML = '<div class="hint">还没有服务器任务</div>'; return; }
      box.innerHTML = arr.map(function (x) {
        var st = x.saved ? '<span style="color:var(--ok)">已保存</span>' : (x.failed ? '<span style="color:var(--err)">失败</span>' : (x.status || '排队'));
        var t = x.ts ? new Date(x.ts * 1000).toLocaleString() : '';
        return '<div class="histitem" data-task="' + x.task_id + '" data-file="' + (x.saved || '') + '">'
          + '<span>' + esc((x.wf || '').replace('minimax_h3_', '')) + '</span><span class="h">' + t + '</span>'
          + '<span style="margin-left:auto">' + st + '</span>'
          + '<button class="mini del" data-del="' + x.task_id + '" title="从列表移除">删除</button></div>';
      }).join('');
      box.onclick = function (e) {
        var it = e.target.closest('.histitem'); if (!it) return;
        var del = e.target.closest('[data-del]');
        if (del) {
          var hid = {};
          try { hid = JSON.parse(localStorage.getItem('lumen.hiddenTasks') || '{}'); } catch (er) { }
          hid[del.dataset.del] = 1;
          try { localStorage.setItem('lumen.hiddenTasks', JSON.stringify(hid)); } catch (er) { }
          loadSrvTasks(); toast('已从列表移除');
          return;
        }
        if (it.dataset.file) { showResult(GEN + '/api/local/' + it.dataset.file, /\.wav$/.test(it.dataset.file)); }
        else toast('任务 ' + it.dataset.task.slice(0, 8) + '（未保存成片）');
      };
    } catch (e) {}
  }

  $('go').addEventListener('click', generate);
  if ($('copyTask')) $('copyTask').addEventListener('click', function () {
    if (lastTaskId) copy(lastTaskId); else toast('还没有任务 ID');
  });
  $('recover').addEventListener('click', async function () {
    var id = (prompt('粘贴任务 ID（完整 UUID，或前 8 位也可以）') || '').trim();
    if (!id) return;
    var token = ($('token').value || '').trim();
    if (!token) {
      token = (prompt('这个任务需要 H3 API 令牌才能查（只存本机浏览器）') || '').trim();
      if (!token) return;
      $('token').value = token; saveToken(token);
    }
    showTaskId(id);
    // 允许只粘前 8 位：去服务器任务列表里补全完整任务 ID
    if (id.length < 20) {
      try {
        var tl = await fetch(GEN + '/api/tasks').then(function (r) { return r.json(); });
        var found = (tl.tasks || []).filter(function (t) { return String(t.task_id).indexOf(id) === 0; })[0];
        if (found) { id = found.task_id; showTaskId(id); }
      } catch (e) { /* 列表拿不到就直接试 */ }
    }
    $('genBar').style.display = 'block';
    $('genBar').firstElementChild.style.width = '10%';
    setStatus('genStatus', 'genText', 'busy', '正在查询任务 ' + id.slice(0, 8) + ' …');
    var m = state.model || {};
    try {
      var j = null, lastErr = null;
      for (var attempt = 1; attempt <= 3 && !j; attempt++) {
        try {
          j = await fetch(GEN + '/api/result?task=' + encodeURIComponent(id) + '&token=' + encodeURIComponent(token) + '&_=' + Date.now()).then(function (r) { return r.json(); });
        } catch (e) {
          lastErr = e;
          if (attempt < 3) await waitMs(1500 * attempt);
        }
      }
      if (!j) throw (lastErr || new Error('查询失败'));
      var d = j.data || {};
      var st = String(d.status || '').toUpperCase();
      if (st === 'SUCCESS') {
        saveLastTask({ task: id, token: token, kind: m.kind || '', id: m.id || '', t0: Date.now() });
        poll(id, token, m, { t0: Date.now() });
      } else if (st) {
        toast('任务状态：' + st + '，继续等待…');
        saveLastTask({ task: id, token: token, kind: m.kind || '', id: m.id || '', t0: Date.now() });
        poll(id, token, m, {});
      } else {
        throw new Error(j.msg || '平台没有返回任务信息');
      }
    } catch (e) {
      $('go').disabled = false;
      setStatus('genStatus', 'genText', 'err', '❌ 恢复失败：' + e.message + '（任务可能已过期）');
      $('genBar').style.display = 'none';
    }
  });
  $('useAgain').addEventListener('click', function () { copy($('genPrompt').value); });
  if ($('vClose')) $('vClose').addEventListener('click', function () {
    var shell = $('videoShell');
    var v = $('video'); if (v) { v.pause(); v.removeAttribute('src'); v.load(); }
    var a = shell.querySelector('audio'); if (a) { a.pause(); a.removeAttribute('src'); }
    shell.classList.remove('on');
    $('dl').style.display = 'none';
    toast('播放器已关闭');
  });

  bindDrop('imgDrop', 'imgFile', 'img');
  bindDrop('audDrop', 'audFile', 'aud');

  /* ══════════ 模块三：对标拆解 ══════════ */
  var vidFile = null;
  $('vidDrop').addEventListener('click', function () { $('vidFile').click(); });
  $('vidFile').addEventListener('change', function () {
    vidFile = this.files[0] || null;
    $('vidName').textContent = vidFile ? '已选择：' + vidFile.name : '';
    $('vidPath').value = '';
  });
  ['dragenter', 'dragover'].forEach(function (e) {
    $('vidDrop').addEventListener(e, function (ev) { ev.preventDefault(); $('vidDrop').classList.add('over'); });
  });
  ['dragleave', 'drop'].forEach(function (e) {
    $('vidDrop').addEventListener(e, function (ev) { ev.preventDefault(); $('vidDrop').classList.remove('over'); });
  });
  $('vidDrop').addEventListener('drop', function (ev) {
    vidFile = ev.dataTransfer.files[0] || null;
    $('vidName').textContent = vidFile ? '已选择：' + vidFile.name : '';
  });

  var transcribe = false;
  var liveShown = 0;
  function frameThumbUrl(f) {
    var u = String((f && f.url) || '');
    var m = u.match(/^\/frames\/(job_\d{8}_\d{6})\/frames\/(f\d+\.jpg)$/i);
    if (m) return AN + '/frame/' + m[1] + '/' + m[2] + '?w=480';
    return u.indexOf('http') === 0 ? u : AN + u;
  }
  function renderLiveFrames(frames) {
    if (!frames || !frames.length) return;
    var panel = $('resultPanel'); if (panel) panel.style.display = 'block';
    var wrap = $('anFramesWrap'); if (wrap) wrap.style.display = 'block';
    var box = $('anFrames'); if (!box) return;
    for (var i = liveShown; i < frames.length; i++) {
      var f = frames[i];
      var fig = document.createElement('figure');
      fig.setAttribute('data-tc', '抽帧中');
      var img = document.createElement('img');
      img.loading = 'lazy'; img.decoding = 'async'; img.alt = '';
      img.src = f.url;
      var cap = document.createElement('figcaption');
      cap.textContent = '帧 ' + (i + 1);
      fig.appendChild(img); fig.appendChild(cap);
      box.appendChild(fig);
    }
    liveShown = Math.max(liveShown, frames.length);
    if ($('resultTitle')) $('resultTitle').textContent = '🎞 正在拆解 · 已抽 ' + frames.length + ' 帧…';
  }
  if ($('transcribeChk')) {
    $('transcribeChk').checked = false;
    $('transcribeChk').addEventListener('change', function () { transcribe = this.checked; });
  }

  function friendlyAnError(msg) {
    var s = String(msg || '');
    if (/ECONNREFUSED|未启动|已崩溃|ENOTFOUND/i.test(s)) return '拆解服务正在自动重启，请 10 秒后重试';
    if (/HTTP 502|HTTP 503|HTTP 504|timeout|超时/i.test(s)) return '拆解服务响应超时，请稍后重试（后台任务会自动恢复）';
    return s || '拆解失败，请重试';
  }

  $('analyze').addEventListener('click', async function () {
    var path = $('vidPath').value.trim();
    if (!vidFile && !path) { setStatus('anStatus', 'anText', 'err', '请先选择视频文件，或填写工作台电脑上的视频路径。'); toast('请先选择视频'); return; }
    var btn = this; btn.disabled = true;
    var t0 = Date.now(), pct = 6, timer = null;
    var bar = $('anBar');
    if (bar) { bar.style.display = 'block'; bar.firstElementChild.style.width = '6%'; }
    liveShown = 0;
    if ($('anFrames')) $('anFrames').innerHTML = '';
    if ($('anFramesWrap')) $('anFramesWrap').style.display = 'none';
    setStatus('anStatus', 'anText', 'busy', '正在抽帧 + 切镜（本机硬拆解，不调模型）…');
    timer = setInterval(function () {
      pct = Math.min(88, pct + 3);
      if (bar) bar.firstElementChild.style.width = pct + '%';
      setStatus('anStatus', 'anText', 'busy', '正在抽帧 + 切镜… 已等 ' + Math.round((Date.now() - t0) / 1000) + 's（视频越长越久）');
    }, 1500);
    try {
      var j;
      var cacheHit = false;
      var densityVal = $('density').value === 'high' ? 'detail' : $('density').value;
      var jobId = '';
      if (vidFile) {
        // 先把文件交给本机服务（公网隧道下也只是一次上传，不再同步等分析）
        var ur = await fetch(AN + '/jobs/upload', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/octet-stream',
            'x-density': densityVal,
            'x-transcribe': transcribe ? '1' : '0',
            'x-filename': encodeURIComponent(vidFile.name || 'upload.mp4')
          },
          body: vidFile
        });
        var uj = await ur.json().catch(function () { return {}; });
        if (!ur.ok || !uj.job) throw new Error(uj.error || uj.detail || ('上传失败 HTTP ' + ur.status));
        jobId = uj.job;
      } else {
        var r2 = await fetch(AN + '/jobs/path', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: path, transcribe: transcribe, density: densityVal })
        });
        var pj = await r2.json().catch(function () { return {}; });
        if (!r2.ok || !pj.job) throw new Error(pj.error || pj.detail || ('提交失败 HTTP ' + r2.status));
        jobId = pj.job;
      }
      // 轮询后台任务：高密度/长视频超过 100 秒也不会被公网隧道切断
      if (timer) { clearInterval(timer); timer = null; }
      var pollFails = 0;
      var deadline = Date.now() + 45 * 60 * 1000;
      while (Date.now() < deadline) {
        await waitMs(1500);
        var jr, pollResponse;
        try {
          pollResponse = await fetch(AN + '/jobs/' + encodeURIComponent(jobId) + '?_=' + Date.now(), { signal: AbortSignal.timeout(15000) });
          if (pollResponse.status >= 500 || pollResponse.status === 429) throw new Error('HTTP ' + pollResponse.status);
          jr = await pollResponse.json().catch(function () { return null; });
          pollFails = 0;
        } catch (e) {
          pollFails += 1;
          if (pollFails > 15) throw new Error('查询拆解任务失败：' + e.message);
          continue;
        }
        if (pollResponse.status === 401 || pollResponse.status === 403) throw new Error('登录已失效，请重新登录后再拆解。');
        if (pollResponse.status === 404) throw new Error('拆解任务已过期或服务已重启，请点击「开始分析」重新提交。');
        if (!pollResponse.ok || !jr || !jr.job || !jr.job.status) throw new Error((jr && jr.error) || '未收到有效的拆解状态，请重新提交。');
        var job = jr.job;
        if (job.status === 'done') { j = jr.result; cacheHit = !!job.cache; break; }
        if (job.status === 'error') throw new Error(job.error || '拆解失败');
        var liveN = (jr.live && jr.live.frames) ? jr.live.frames.length : 0;
        if (liveN) renderLiveFrames(jr.live.frames);
        var el = job.elapsed || Math.round((Date.now() - t0) / 1000);
        if (bar) bar.firstElementChild.style.width = Math.min(88, 6 + el * 0.4) + '%';
        setStatus('anStatus', 'anText', 'busy', '正在抽帧 + 切镜… 已等 ' + el + 's' + (liveN ? ' · 已抽出 ' + liveN + ' 帧（边抽边显示）' : '（后台分析中，可以继续放在这一页）'));
      }
      if (!j) throw new Error('拆解超时（45 分钟），请重试');
      state.analysis = j;
      liveShown = 0;
      try { renderAnalysis(j); } catch (er) { throw new Error('结果渲染失败：' + ((er && er.message) || er)); }
      if (bar) bar.firstElementChild.style.width = '100%';
      var scN = (j.scenes || []).length, frN = (j.frames || []).length;
      setStatus('anStatus', 'anText', 'ok', '✅ 拆解完成' + (cacheHit ? '（缓存）' : '') + '：' + scN + ' 镜 · ' + frN + ' 帧 · 用时 ' + Math.round((Date.now() - t0) / 1000) + 's');
      toast((cacheHit ? '已用缓存结果：' : '拆解完成：') + scN + ' 个镜头、' + frN + ' 帧，结果已显示在下方');
      try {
        var panel = $('resultPanel');
        if (panel) {
          panel.style.display = 'block';
          setTimeout(function () {
            try { panel.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
            catch (e) { window.scrollTo(0, panel.offsetTop - 80); }
          }, 150);
        }
      } catch (e) { /* ignore */ }
      loadHist();
    } catch (e) {
      setStatus('anStatus', 'anText', 'err', '❌ ' + friendlyAnError(e.message));
      if (bar) bar.style.display = 'none';
    } finally {
      clearInterval(timer);
      if (bar) setTimeout(function () { bar.style.display = 'none'; }, 1200);
      btn.disabled = false;
    }
  });

  function renderAnalysis(j) {
    if ($('resultPanel')) $('resultPanel').style.display = 'block';
    if ($('anEmpty')) $('anEmpty').style.display = 'none';
    if ($('resultBody')) $('resultBody').classList.remove('collapsed');
    if ($('resultTitle') && j.meta) $('resultTitle').textContent = '🎞 拆解结果 · 时长 ' + (j.meta.duration ? j.meta.duration.toFixed(1) : '?') + 's · ' + (j.meta.w || j.meta.width || '?') + '×' + (j.meta.h || j.meta.height || '?');
    var meta = j.meta || {};
    var dur = meta.duration || meta.dur || 0;
    var cells = [
      ['时长', dur ? fmt(dur) : '—'],
      ['分辨率', (meta.w || meta.width || '?') + '×' + (meta.h || meta.height || '?')],
      ['镜头数', (j.scenes || []).length],
      ['抽帧数', (j.frames || []).length]
    ];
    $('anMeta').innerHTML = cells.map(function (c) {
      return '<div class="meta"><span>' + c[0] + '</span><b>' + c[1] + '</b></div>';
    }).join('');

    if ((j.frames || []).length) {
      $('anFramesWrap').style.display = 'block';
      $('anFrames').innerHTML = j.frames.slice(0, 120).map(function (f) {
        var u = frameThumbUrl(f);
        return '<figure data-tc="' + f.t.toFixed(2) + ' 秒" title="点击复制时间码"><img loading="lazy" decoding="async" src="' + u + '" alt=""><figcaption>' + fmt(f.t) + '</figcaption></figure>';
      }).join('');
    }
    if ((j.frames || []).length) {
      $('anTimesWrap').style.display = 'block';
      $('anTimes').innerHTML = j.frames.map(function (f) {
        return '<span class="tChip" data-t="' + f.t.toFixed(1) + '">' + f.t.toFixed(1) + 's</span>';
      }).join('');
    }
    if ((j.scenes || []).length) {
      $('anScenesWrap').style.display = 'block';
      $('anScenes').innerHTML = j.scenes.map(function (s) {
        var tc = s.start.toFixed(1) + '-' + s.end.toFixed(1) + ' 秒';
        return '<tr><td>' + s.idx + '</td><td class="mono">' + fmt(s.start) + '</td><td class="mono">' + fmt(s.end) + '</td><td class="mono">' + fmt(s.dur) + '</td>'
          + '<td><button class="mini" data-tc="' + tc + '">复制</button></td></tr>';
      }).join('');
    }
    var tx = j.transcript || j.text || '';
    if (Array.isArray(tx)) tx = tx.map(function (x) { return typeof x === 'string' ? x : (x.text || ''); }).join('\n');
    if (tx) {
      $('anTextWrap').style.display = 'block';
      $('anTranscript').textContent = tx;
    }
  }

  function summaryText() {
    var j = state.analysis; if (!j) return '';
    var m = j.meta || {}, sc = j.scenes || [], fr = j.frames || [];
    var lines = ['【对标片基本盘】',
      '时长 ' + (m.duration ? fmt(m.duration) : '未知') + ' · 分辨率 ' + (m.w || '?') + '×' + (m.h || '?'),
      '镜头 ' + sc.length + ' 个 · 抽帧 ' + fr.length + ' 张',
      '', '【镜头节奏】'];
    sc.slice(0, 24).forEach(function (s) {
      lines.push('#' + s.idx + '  ' + fmt(s.start) + ' → ' + fmt(s.end) + '（' + fmt(s.dur) + '）');
    });
    var durs = sc.map(function (s) { return s.dur; });
    if (durs.length) {
      var avg = durs.reduce(function (a, b) { return a + b; }, 0) / durs.length;
      lines.push('', '平均镜头 ' + fmt(avg) + '，最短 ' + fmt(Math.min.apply(null, durs)) + '，最长 ' + fmt(Math.max.apply(null, durs)));
    }
    var tx = j.transcript;
    if (Array.isArray(tx) && tx.length) {
      lines.push('', '【语音逐句稿】');
      tx.slice(0, 30).forEach(function (x) { lines.push(typeof x === 'string' ? x : (x.text || '')); });
    }
    return lines.join('\n');
  }

  $('copyAn').addEventListener('click', function () {
    if (!state.analysis) { toast('先拆一个'); return; }
    copy(summaryText()); 
  });
  if ($('toPrompt')) $('toPrompt').addEventListener('click', function () {
    if (!state.analysis) { toast('先拆一个'); return; }
    var j = state.analysis, sc = j.scenes || [];
    var durs = sc.map(function (s) { return s.dur; });
    var avg = durs.length ? durs.reduce(function (a, b) { return a + b; }, 0) / durs.length : 0;
    $('idea').value = '按对标片结构复刻：' + (j.meta && j.meta.duration ? '总长 ' + fmt(j.meta.duration) + '，' : '')
      + sc.length + ' 个镜头，平均单镜 ' + fmt(avg) + '，节奏照抄'
      + (Array.isArray(j.transcript) && j.transcript.length ? '，话术结构参考逐句稿' : '');
    state.type = 'product'; state.duration = Math.min(10, Math.max(5, Math.round((j.meta && j.meta.duration) || 5)));
    state.cam = avg && avg < 1.4 ? '多镜头快切' : '缓慢推近特写';
    syncForm();
    gotoView('prompt');
    toast('已把节奏填进需求，补充产品信息后编译');
  });

  async function loadHist() {
    try {
      var j = await fetch(AN + '/history').then(function (r) { return r.json(); });
      loadHist._tries = 0;
      var list = (j.items || []).slice(0, 12);
      $('anHist').innerHTML = list.length ? list.map(function (it) {
        return '<div class="histitem" data-job="' + it.job + '">'
          + '<span class="mono">' + it.job.replace('job_', '') + '</span>'
          + '<span class="h">' + (it.scenes || 0) + ' 镜 · ' + (it.frames || 0) + ' 帧</span>'
          + '<span style="margin-left:auto" class="h">' + (it.time || '') + '</span></div>';
      }).join('') : '<div class="hint">还没有历史</div>';
      // 进来先自动载入最近一次拆解，避免右栏空着
      if (!state.analysis && list.length) {
        fetch(AN + '/history/' + list[0].job).then(function (r) { return r.json(); }).then(function (d) {
          state.analysis = d; renderAnalysis(d);
          setStatus('anStatus', 'anText', 'ok', '已自动载入最近一次拆解：' + list[0].job.replace('job_', ''));
        }).catch(function () {});
      }
      $('anHist').onclick = async function (e) {
        var it = e.target.closest('.histitem'); if (!it) return;
        setStatus('anStatus', 'anText', 'busy', '载入 ' + it.dataset.job + '…');
        try {
          var d = await fetch(AN + '/history/' + it.dataset.job).then(function (r) { return r.json(); });
          state.analysis = d; renderAnalysis(d);
          setStatus('anStatus', 'anText', 'ok', '✅ 已载入历史');
        } catch (err) { setStatus('anStatus', 'anText', 'err', '❌ ' + err.message); }
      };
    } catch (e) {
      loadHist._tries = (loadHist._tries || 0) + 1;
      if (loadHist._tries < 4) {
        $('anHist').innerHTML = '<div class="hint">历史读取失败：拆解服务可能正在自动重启，正在重试…（' + loadHist._tries + '/3）</div>';
        setTimeout(loadHist, 4000);
      } else {
        $('anHist').innerHTML = '<div class="hint">历史读取失败：拆解服务未就绪，点右上角「刷新」重试</div>';
      }
    }
  }
  $('loadHist').addEventListener('click', loadHist);

  /* ══════════ 历史记录收起 / 展开 ══════════ */
  function bindCollapse(btnId, listId) {
    var btn = $(btnId), list = $(listId);
    if (!btn || !list) return;
    btn.addEventListener('click', function () {
      var hidden = list.classList.toggle('collapsed');
      btn.textContent = hidden ? '展开' : '收起';
      btn.setAttribute('aria-expanded', String(!hidden));
    });
  }
  // 一键清空
  if ($('clearOut')) $('clearOut').addEventListener('click', function () {
    $('out').value = '';
    if (state.outTabs[state.outIdx]) state.outTabs[state.outIdx].body = '';
    $('outMeta').textContent = '已清空';
    toast('成品提示词已清空');
  });
  if ($('clearPrompt')) $('clearPrompt').addEventListener('click', function () {
    $('genPrompt').value = '';
    toast('镜头提示词已清空');
  });

  if ($('clearVid')) $('clearVid').addEventListener('click', function () {
    vidFile = null; $('vidFile').value = ''; $('vidPath').value = ''; $('vidName').textContent = '';
    $('resultPanel').style.display = 'none'; state.analysis = null; toast('已清空对标视频');
  });
  if ($('clearIdea')) $('clearIdea').addEventListener('click', function () {
    $('reProduct').value = ''; reImgData = ''; $('reThumb').innerHTML = ''; toast('已清空产品信息');
  });
  if ($('skillHead')) $('skillHead').addEventListener('click', function () {
    var b = $('skillBody'); if (!b) return;
    var hid = b.classList.toggle('collapsed');
    var chev = this.querySelector('.pChevron');
    if (chev) chev.textContent = hid ? '▸' : '▾';
  });
  if ($('collapseResult')) $('collapseResult').addEventListener('click', function () {
    var b = $('resultBody'); if (!b) return;
    var hidden = b.style.display === 'none';
    b.style.display = hidden ? 'block' : 'none';
    this.textContent = hidden ? '收起结果' : '展开结果';
  });
  (function () {
    var rp = $('resultPanel'); if (!rp) return;
    var t = rp.querySelector('.pHead h3');
    if (t) { t.style.cursor = 'pointer'; t.addEventListener('click', function () { if ($('collapseResult')) $('collapseResult').click(); }); }
  })();

  (function () {
    var head = document.querySelector('#view-an .panel .pHead h3');
    var panel = $('anHist') ? $('anHist').closest('.panel') : null;
    var hh = panel ? panel.querySelector('.pHead h3') : null;
    if (hh && $('anHist')) hh.style.cursor = 'pointer', hh.addEventListener('click', function () { $('histToggle').click(); });
  })();

  bindCollapse('histToggle', 'anHist');
  bindCollapse('skillToggle', 'skillGrid');
  // skillHeadClick：点技能市场标题同样可以折叠
  (function () {
    var grid = $('skillGrid'); if (!grid) return;
    var card = grid.closest ? grid.closest('.card') : null;
    var h2 = card ? card.querySelector('h2') : null;
    if (h2) {
      h2.style.cursor = 'pointer';
      h2.addEventListener('click', function () { if ($('skillToggle')) $('skillToggle').click(); });
    }
  })();
  bindCollapse('srvToggle', 'srvTasks');

  /* ══════════ 首页数据卡 + 两侧轨道 + 步骤卡 ══════════ */
  function renderStats() {
    var SK = H3C.SKILLS || {}, n = 0;
    ['cam', 'look', 'style', 'scene', 'music', 'transition', 'perform', 'emotion', 'partner', 'type'].forEach(function (k) {
      n += Object.keys(SK[k] || {}).length;
    });
    var rows = [[n, '技能条'], [28, '字段'], [H3C.TAXONOMY.scenes.length, '场景'], [3, '平台']];
    if ($('heroStats')) {
      $('heroStats').innerHTML = rows.map(function (r) {
        return '<div class="st"><b>' + r[0] + '</b><span>' + r[1] + '</span></div>';
      }).join('');
    }
    if ($('statSkillBadge')) $('statSkillBadge').textContent = (typeof SKILL_PACKS !== 'undefined' ? SKILL_PACKS.length : 0) + ' 个技能包 · ' + n + ' 条技能 · 逐项命中';
  }

  Array.prototype.forEach.call(document.querySelectorAll('#railL .railDot'), function (b) {
    b.addEventListener('click', function () { setView(b.dataset.view); });
  });

  function currentView() {
    var on = document.querySelector('.view.on');
    return on ? on.id.replace('view-', '') : 'prompt';
  }
  if ($('railTop')) $('railTop').addEventListener('click', function () {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  if ($('railCopy')) $('railCopy').addEventListener('click', function () {
    var v = currentView();
    var txt = v === 'prompt' ? $('out').value : v === 'gen' ? $('genPrompt').value : (state.analysis ? summaryText() : '');
    if (!txt) { toast('这里还没有内容'); return; }
    copy(txt);
  });
  if ($('railMain')) $('railMain').addEventListener('click', function () {
    var v = currentView();
    if (v === 'prompt') { compileFlow(); }
    else if (v === 'gen') { $('go').click(); }
    else if (v === 'lab') { $('labReload').click(); }
    else { $('analyze').click(); }
  });
  if ($('heroGo')) $('heroGo').addEventListener('click', function () {
    try { $('idea').scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
    $('idea').focus();
  });
  if ($('heroStatus')) $('heroStatus').addEventListener('click', function () {
    try { $('skillHits').scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
    toast('技能库已加载 ' + (function () {
      var SK = H3C.SKILLS || {}, n = 0;
      Object.keys(SK).forEach(function (k) { n += Object.keys(SK[k] || {}).length; });
      return n;
    })() + ' 条，编译后会在成品上方逐条列出');
  });
  Array.prototype.forEach.call(document.querySelectorAll('.step'), function (st) {
    st.addEventListener('click', function () {
      var go = st.dataset.go;
      if (go === 'idea') { gotoView('prompt'); setTimeout(function () { try { $('idea').focus(); } catch (e) {} }, 320); return; }
      if (go === 'loadHist' || go === 'toPrompt') { $(go).click(); return; }
      try { $(go).scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
    });
  });


  /* ══════════ 鼠标金色光 ══════════ */
  (function spotlight() {
    var sp = $('spotlight');
    if (!sp) return;
    document.addEventListener('mousemove', function (e) {
      document.documentElement.style.setProperty('--mx', e.clientX + 'px');
      document.documentElement.style.setProperty('--my', e.clientY + 'px');
      sp.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)';
      sp.style.opacity = '0.85';
    });
    document.addEventListener('mouseleave', function () { sp.style.opacity = '0'; });
    var lastCard = null;
    document.addEventListener('mousemove', function (e) {
      var c = e.target && e.target.closest ? e.target.closest('.card') : null;
      if (c !== lastCard) lastCard = c;
      if (c) {
        var r = c.getBoundingClientRect();
        c.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        c.style.setProperty('--my', (e.clientY - r.top) + 'px');
      }
    });
  })();

  /* ══════════ 技能市场 ══════════ */
  function skillPacks() { return (typeof SKILL_PACKS !== 'undefined') ? SKILL_PACKS : []; }
  function saveSkills() {
    var st = {};
    skillPacks().forEach(function (x) { if (x.on === false) st[x.id] = false; });
    try { localStorage.setItem('lumen.skills', JSON.stringify(st)); } catch (e) {}
  }
  function updateSkillCount() {
    var on = skillPacks().filter(function (p) { return p.on !== false; }).length;
    if ($('skillCount')) $('skillCount').textContent = on;
    if ($('skillTotal')) $('skillTotal').textContent = skillPacks().length;
  }
  function renderSkills() {
    var box = $('skillGrid'); if (!box) return;
    box.innerHTML = skillPacks().map(function (p) {
      var on = p.on !== false;
      return '<div class="skill' + (on ? ' on' : '') + '" data-id="' + p.id + '">'
        + '<div class="skTop"><span class="skIcon">' + p.icon + '</span><b>' + esc(p.name) + '</b><s>' + esc(p.tag) + '</s></div>'
        + '<p>' + esc(p.desc) + '</p>'
        + '<button class="btn ' + (on ? 'ghost' : '') + ' sm skBtn">' + (on ? '已安装 · 点此卸载' : '安装') + '</button>'
        + '</div>';
    }).join('');
    updateSkillCount();
    box.onclick = function (e) {
      var card = e.target.closest('.skill'); if (!card) return;
      var p = skillPacks().filter(function (x) { return x.id === card.dataset.id; })[0]; if (!p) return;
      p.on = (p.on === false);
      saveSkills(); renderSkills();
      toast(p.name + (p.on === false ? ' 已卸载' : ' 已安装'));
    };
  }
  function initSkills() {
    var saved = {};
    try { saved = JSON.parse(localStorage.getItem('lumen.skills') || '{}'); } catch (e) {}
    skillPacks().forEach(function (p) { if (saved[p.id] === false) p.on = false; });
    renderSkills();
    if ($('skillAll')) $('skillAll').addEventListener('click', function () {
      skillPacks().forEach(function (p) { p.on = true; }); saveSkills(); renderSkills(); toast('全部技能已安装');
    });
    if ($('skillNone')) $('skillNone').addEventListener('click', function () {
      skillPacks().forEach(function (p) { p.on = false; }); saveSkills(); renderSkills(); toast('全部技能已卸载');
    });
  }

  /* ══════════ 按对标结构复刻 ══════════ */
  state.reMode = '结构复刻';
  var reImgData = '';
  function initRecreate() {
    renderSkillCards();
    var box = $('reMode'); if (!box) return;
    ['结构复刻', '节奏复刻', '卖点改写'].forEach(function (m) {
      var b = document.createElement('span');
      b.className = 'chip' + (m === state.reMode ? ' on' : '');
      b.textContent = m;
      b.addEventListener('click', function () {
        state.reMode = m;
        Array.prototype.forEach.call(box.children, function (c) { c.classList.remove('on'); });
        b.classList.add('on');
      });
      box.appendChild(b);
    });
    if ($('reImgDrop')) $('reImgDrop').addEventListener('click', function () { $('reImg').click(); });
    if ($('reImg')) $('reImg').addEventListener('change', function () {
      var f = this.files[0]; if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        reImgData = fr.result;
        $('reThumb').innerHTML = '<figure><img src="' + reImgData + '" alt=""></figure>';
      };
      fr.readAsDataURL(f);
    });
    if ($('reCopy')) $('reCopy').addEventListener('click', function () {
      if (!$('reOut').value) { toast('还没有内容'); return; }
      copy($('reOut').value);
    });
    if ($('reClear')) $('reClear').addEventListener('click', function () {
      $('reOut').value = ''; toast('已清空');
    });
    if ($('recreate')) $('recreate').addEventListener('click', recreate);
  }

  function renderSkillCards() {
    var box = $('anSkillsCard'); if (!box) return;
    var list = (typeof ANALYSIS_SKILLS !== 'undefined') ? ANALYSIS_SKILLS : [];
    box.innerHTML = list.map(function (p) {
      var on = p.on !== false;
      return '<label class="skCard' + (on ? ' on' : '') + '" data-id="' + p.id + '">'
        + '<input type="checkbox"' + (on ? ' checked' : '') + ' />'
        + '<div class="skTxt"><b>' + p.icon + ' ' + esc(p.name) + '</b><em>' + esc(p.desc) + '</em></div>'
        + '<s>' + esc(p.tag || '拆解') + '</s></label>';
    }).join('');
    box.onchange = function (e) {
      var card = e.target.closest('.skCard'); if (!card) return;
      var p = ANALYSIS_SKILLS.filter(function (x) { return x.id === card.dataset.id; })[0]; if (!p) return;
      p.on = e.target.checked;
      card.classList.toggle('on', p.on);
      autoRecreate();
    };
  }

  var autoTimer = null;
  function autoRecreate() {
    if (!state.analysis) return;
    clearTimeout(autoTimer);
    autoTimer = setTimeout(function () {
      if (($('reProduct') && $('reProduct').value.trim()) || true) recreate();
    }, 600);
  }

  function denseExtract(file, step, maxFrames, onProgress) {
    return new Promise(function (resolve) {
      var v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.preload = 'auto';
      v.src = URL.createObjectURL(file);
      var out = [];
      v.onloadedmetadata = async function () {
        var dur = v.duration || 0;
        var total = Math.min(maxFrames, Math.max(1, Math.floor(dur / step)));
        var c = document.createElement('canvas');
        var w = Math.min(420, v.videoWidth || 360);
        c.width = w; c.height = Math.max(1, Math.round(w * (v.videoHeight || 640) / (v.videoWidth || 360)));
        var ctx = c.getContext('2d');
        for (var i = 0; i < total; i++) {
          v.currentTime = i * step;
          await new Promise(function (r) { v.onseeked = r; setTimeout(r, 400); });
          try { ctx.drawImage(v, 0, 0, c.width, c.height);
            out.push({ t: i * step, url: c.toDataURL('image/jpeg', 0.55) }); } catch (e) { }
          if (onProgress) onProgress(i + 1, total);
        }
        URL.revokeObjectURL(v.src);
        resolve(out);
      };
      v.onerror = function () { resolve(out); };
    });
  }

  function recreate() {
    var a = state.analysis;
    if (!a) { toast('先拆一条对标视频'); return; }
    var product = ($('reProduct') && $('reProduct').value || '').trim();
    if (!product) { toast('先写你的产品 / 卖点'); $('reProduct').focus(); return; }
    var sc = (a.scenes || []).slice(0, 24);
    if (!sc.length) { toast('这条片子没有切出镜头'); return; }
    var meta = a.meta || {};
    var total = meta.duration || sc[sc.length - 1].end || 0;
    var avg = total ? (total / sc.length) : 0;
    var trans = (a.transcript || []).filter(function (x) { return typeof x === 'string'; }).slice(0, 6);
    var L = [];

    if (typeof ANALYSIS_SKILLS !== 'undefined') {
      ANALYSIS_SKILLS.filter(function (p) { return p.on !== false; }).forEach(function (p) {
        try { L.push(p.build(a)); } catch (e) { }
      });
      L.push('');
    }
    L.push('【复刻说明】对标片 ' + sc.length + ' 个镜头，总长 ' + (total ? total.toFixed(1) : '?') + ' 秒，平均单镜 ' + avg.toFixed(2) + ' 秒；');
    L.push('本次把它换成我的产品：' + product + (reImgData ? '（已上传产品图，作为首帧一致性参考）' : '') + '。');
    L.push('只沿用它的镜头数量、时长比例与节奏，不复制原片画面。');
    L.push('');

    sc.forEach(function (s, k) {
      var d = s.dur || 0;
      var size = d < 0.9 ? '大特写快切' : d < 1.6 ? '近景' : d < 2.4 ? '中近景' : '中景慢推';
      var move = d < 0.9 ? '机位固定，硬切进来' : d < 1.6 ? '轻微推近' : d < 2.4 ? '匀速推近到近景' : '缓慢横移后推近';
      var beat = k === 0 ? '开场即钩子，第一秒必须抓住注意力' :
        k === sc.length - 1 ? '收尾定格，让产品与品牌信息停住' :
          '承接上一镜的动作或视线，保持同一空间轴线';

      L.push('第 ' + (k + 1) + ' 镜（' + s.start.toFixed(1) + '–' + s.end.toFixed(1) + ' 秒，' + d.toFixed(1) + ' 秒）');
      L.push('  镜头：' + size + '，' + move + '；' + beat + '。');
      if (state.reMode === '节奏复刻') L.push('  节奏：与对标片同位置同长度，剪辑点落在 ' + s.start.toFixed(1) + ' 秒，不拖拍。');
      if (state.reMode === '卖点改写') L.push('  内容：这一镜只讲一个卖点，用我的产品替换原片主体，动作与景别照搬。');
      L.push('  画面：我的产品 —— ' + product + '；保持瓶身造型、配色、标签与包装一致，不换色不变形。');
      L.push('  光线：沿用对标片的光位方向与色温，主体与背景亮度差 2 档以上，背景压暗半档。');
      L.push('  避免：产品变形、换色、镜头剧烈抖动、文字乱码、多余水印、人脸怪异。');
      L.push('');
    });

    if (trans.length) {
      L.push('【原片话术结构（只学句式，不抄内容）】');
      trans.forEach(function (t) { L.push('· ' + t); });
      L.push('把上述句式换成我的卖点，语速与停顿保持一致。');
    }
    var __txt = L.join('\n');
    $('reOut').value = __txt;
    try { $('reOut').textContent = __txt; } catch (e) {}
    toast('已按 ' + sc.length + ' 个镜头生成复刻提示词');
  }


  /* ══════════ 产品图：读色 + 构图，实时写进提示词 ══════════ */
  function hex(c) {
    return '#' + [c.r, c.g, c.b].map(function (v) {
      var s = Math.max(0, Math.min(255, v | 0)).toString(16);
      return s.length === 1 ? '0' + s : s;
    }).join('');
  }
  function readImage(file) {
    return new Promise(function (res) {
      var img = new Image();
      var url = URL.createObjectURL(file);
      img.onload = function () {
        var c = document.createElement('canvas');
        c.width = 48; c.height = 48;
        var x = c.getContext('2d');
        x.drawImage(img, 0, 0, 48, 48);
        var d = x.getImageData(0, 0, 48, 48).data, bk = {}, tot = 0, lum = 0;
        for (var k = 0; k < d.length; k += 4) {
          var r = d[k], g = d[k + 1], b = d[k + 2];
          var key = Math.round(r / 32) + ',' + Math.round(g / 32) + ',' + Math.round(b / 32);
          var o = bk[key] || (bk[key] = { n: 0, r: 0, g: 0, b: 0 });
          o.n++; o.r += r; o.g += g; o.b += b; tot++;
          lum += (r * 0.299 + g * 0.587 + b * 0.114);
        }
        var arr = Object.keys(bk).map(function (key) {
          var o = bk[key];
          return { n: o.n, r: o.r / o.n, g: o.g / o.n, b: o.b / o.n, p: o.n / tot };
        }).sort(function (a, b) { return b.n - a.n; });
        res({ top: arr.slice(0, 3), lum: lum / tot, w: img.width, h: img.height });
        URL.revokeObjectURL(url);
      };
      img.onerror = function () { res(null); };
      img.src = url;
    });
  }
  function describeImage(info) {
    if (!info) return '';
    var cs = info.top.map(function (c) { return hex(c) + '（' + Math.round(c.p * 100) + '%）'; });
    var bright = info.lum > 165 ? '整体高调偏亮' : info.lum > 95 ? '中间调、明暗均衡' : '整体低调偏暗';
    var shape = Math.abs(info.w / info.h - 1) < 0.1 ? '接近方形' : (info.w > info.h ? '横向构图' : '竖向构图');
    return '【产品图识别】主色 ' + cs[0] + (cs[1] ? '，辅色 ' + cs[1] : '') + (cs[2] ? '，点缀 ' + cs[2] : '')
      + '；原图 ' + info.w + '×' + info.h + '，' + shape + '，' + bright + '；生成时主体按主色补光，背景压暗半档，保持原有配色不变。';
  }
  function stripTag(text, tag) {
    return String(text || '').replace(new RegExp('\\n?' + tag + '[^\\n]*', 'g'), '');
  }
  var prodFile = null;

  function initProductImage() {
    if (!$('prodDrop')) return;
    var show = function () {
      $('prodWrap').style.display = state.image === '有图' ? 'block' : 'none';
    };
    show();
    $('prodDrop').addEventListener('click', function () { $('prodFile').click(); });
    $('prodFile').addEventListener('change', function () {
      var f = this.files[0]; if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        $('prodThumb').innerHTML = '<figure><img src="' + fr.result + '" alt=""></figure>';
      };
      fr.readAsDataURL(f);
      prodFile = f;
      readImage(f).then(function (info) {
        if (info) {
          $('prodPalette').innerHTML = info.top.map(function (c) {
            return '<span class="sw"><i style="background:' + hex(c) + '"></i>' + hex(c) + ' · ' + Math.round(c.p * 100) + '%</span>';
          }).join('');
        }
        state.image = '有图';
        syncForm(); show();
        if ($('prodReadMsg')) $('prodReadMsg').textContent = '已选图，点「识别这张图」让模型读，或直接编译';
        toast('产品图已选好');
      });
      this.value = '';
    });
  }

  /* ══════════ 提示词生成历史 ══════════ */
  function histKey() { return 'lumen.prompts'; }
  function loadPromptHist() {
    try { return JSON.parse(localStorage.getItem(histKey()) || '[]'); } catch (e) { return []; }
  }
  function pushPromptHist(intake, tab) {
    if (!tab || !tab.body) return;
    var list = loadPromptHist();
    list.unshift({
      t: Date.now(), idea: (intake.idea || '').slice(0, 40), len: tab.body.length,
      plat: tab.name, body: tab.body
    });
    list = list.slice(0, 12);
    try { localStorage.setItem(histKey(), JSON.stringify(list)); } catch (e) {}
    renderPromptHist();
  }
  function renderPromptHist() {
    var box = $('promptHist'); if (!box) return;
    var list = loadPromptHist();
    box.innerHTML = list.length ? list.map(function (it, i) {
      var d = new Date(it.t);
      var hm = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
      return '<div class="histitem" data-i="' + i + '">'
        + '<span class="mono">' + hm + '</span>'
        + '<span>' + esc(it.idea) + '</span>'
        + '<span class="h" style="margin-left:auto">' + it.plat + ' · ' + it.len + ' 字</span>'
        + '<button class="mini del" data-del="' + i + '" title="删除这条记录">删除</button></div>';
    }).join('') : '<div class="hint">还没有生成记录，编译一次就会出现。</div>';
    box.onclick = function (e) {
      var del = e.target.closest('[data-del]');
      if (del) {
        e.stopPropagation();
        var list2 = loadPromptHist();
        list2.splice(+del.dataset.del, 1);
        try { localStorage.setItem(histKey(), JSON.stringify(list2)); } catch (er) { }
        renderPromptHist();
        toast('已删除这条历史');
        return;
      }
      var it = e.target.closest('.histitem'); if (!it) return;
      var item = loadPromptHist()[+it.dataset.i]; if (!item) return;
      state.outTabs = [{ name: item.plat, body: item.body }];
      state.outIdx = 0;
      $('outTabs').innerHTML = '<div class="subtab on">' + esc(item.plat) + '</div>';
      $('out').value = item.body;
      $('outMeta').textContent = item.body.length + ' 字 · 来自历史';
      toast('已载入 ' + item.plat + ' 历史版本');
      try { $('outTabs').scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (er) {}
    };
  }
  if ($('phToggle')) bindCollapse('phToggle', 'promptHist');
  if ($('phClear')) $('phClear').addEventListener('click', function () {
    if (!confirm('清空全部生成历史？')) return;
    try { localStorage.setItem('lumen.prompts', '[]'); } catch (e) { }
    renderPromptHist();
    toast('历史已清空');
  });

  if ($('denseBtn')) $('denseBtn').addEventListener('click', function () {
    if (!vidFile) { toast('超密抽帧需要选过视频文件（路径模式不支持）'); return; }
    var btn = this; btn.disabled = true;
    $('denseMsg').textContent = '本地解码中…';
    denseExtract(vidFile, 0.1, 300, function (done, total) {
      $('denseMsg').textContent = '已抽 ' + done + ' / ' + total;
    }).then(function (frames) {
      btn.disabled = false;
      if (!frames.length) { toast('没有抽到帧'); return; }
      $('denseMsg').textContent = '超密 ' + frames.length + ' 帧';
      $('anFramesWrap').style.display = 'block';
      $('anFrames').innerHTML = frames.map(function (f) {
        return '<figure data-tc="' + f.t.toFixed(2) + ' 秒" title="点击复制时间码"><img src="' + f.url + '" alt=""><figcaption>' + f.t.toFixed(1) + 's</figcaption></figure>';
      }).join('');
      $('anTimesWrap').style.display = 'block';
      $('anTimes').innerHTML = frames.map(function (f) {
        return '<span class="tChip" data-t="' + f.t.toFixed(1) + '">' + f.t.toFixed(1) + 's</span>';
      }).join('');
      toast('本地超密抽帧完成：' + frames.length + ' 帧');
    });
  });

  if ($('copyTimes')) $('copyTimes').addEventListener('click', function () {
    var jj = state.analysis; if (!jj) return;
    var txt = (jj.frames || []).map(function (f) { return f.t.toFixed(1); }).join('、');
    copy('抽帧时刻（秒）：' + txt);
  });
  if ($('ghInstall')) $('ghInstall').addEventListener('click', function () {
    var repo = ($('ghRepo').value || '').trim(), pathIn = ($('ghPath').value || '').trim() || 'SKILL.md';
    if (!repo) { toast('填一个仓库，例如 owner/name'); return; }
    $('ghMsg').textContent = '正在从 GitHub 拉取…';
    fetch('/api/install-skill', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ repo: repo, path: pathIn }) })
      .then(function (r) { return r.json(); })
      .then(function (r) {
        if (!r.ok) throw new Error(r.error || '失败');
        $('ghMsg').textContent = '已装到本机：' + r.name + '（' + r.chars + ' 字符，分支 ' + r.branch + '）';
        toast('技能已安装到本机 skills/');
      })
      .catch(function (e) { $('ghMsg').textContent = '❌ ' + e.message; });
  });

  if ($('reProduct')) $('reProduct').addEventListener('input', autoRecreate);
  if ($('sendToGen')) $('sendToGen').addEventListener('click', function () {
    var txt = ($('reOut') && $('reOut').value || '').trim();
    if (!txt) { toast('先生成复刻提示词'); return; }
    $('genPrompt').value = txt;
    gotoView('gen');
    toast('已送入视频生成');
  });


  /* v14 逐镜生成器：每一镜都不同，按时间轴给产品动作、镜头语言、光线、声音 */
  var V14 = {
    sizeByDur: function (d) {
      if (d < 0.85) return '大特写';
      if (d < 1.4) return '近景';
      if (d < 2.2) return '中近景';
      if (d < 3.2) return '中景';
      return '中全景';
    },
    roles: ['钩子 · 英雄镜头', '氛围 · 材质铺陈', '动作 · 核心演示', '细节 · 微距巡礼', '转折 · 视角切换', '卖点 · 正面对峙', '情绪 · 人物反应', '收尾 · 定格落版'],
    moves: [
      { n: '极慢推近', d: '机位沿光轴推进，整镜只走画面 3%–5%，速度匀到几乎察觉不到', f: '90mm 微距' },
      { n: '微距横移', d: '机位平行左移约 12 厘米，主体大小不变，背景产生轻微视差', f: '100mm 微距' },
      { n: '轻微后拉', d: '从细节起幅，向后拉开露出完整主体与台面，幅度约 20%', f: '85mm' },
      { n: '固定机位 + 主体自转', d: '三脚架锁死，主体自己转动或内部产生变化，机位一动不动', f: '70mm' },
      { n: '缓升抬角', d: '机位从平视缓慢升到 15 度俯角，露出台面与主体关系', f: '50mm' },
      { n: '跟手运镜', d: '跟随手部动作小幅平移，手停即停，不抢焦点', f: '65mm' },
      { n: '浅景深摇移', d: '机位轻微左摇 8 度，焦点始终咬住主体正面', f: '90mm' }
    ],
    actions: [
      '主体静止不动，只让材质、标签与边缘高光被光扫过一遍',
      '手部从画面右侧入画，握住主体中段，缓慢抬离台面约 30 度后停住',
      '主体在台面上被顺时针转动 45 度，露出侧面与背面的包装信息',
      '瓶盖被拧开半圈，露出内部膏体与瓶口螺纹，动作停在半开状态',
      '膏体被挤出 2 厘米，在指尖与瓶口之间拉出一条不中断的细丝',
      '手背抹过主体表面，留下极薄的油光层，随即被光打出条状高光',
      '主体被轻轻放回台面，落下时产生一次极轻的接触震动与桌面反光晃动',
      '主体被推到画面前景，占据更多画面比例，背景彻底虚化'
    ],
    lights: [
      '左后方一盏暖琥珀主光，色温 3000K，把主体从暗背景里勾出一条金边，正面只用反光板补 1 档',
      '右上 45 度柔光罩作主光，左侧黑旗压暗，光比 1:3，阴影边缘柔化但有方向',
      '顶部条形柔光垂直落下，正前方补一块白卡，形成上下夹光，主体正面无阴影',
      '逆光从背面 160 度切入，形成 1.5 档过曝的轮廓线，正面靠环境反光曝光',
      '侧向硬光贴着主体边缘擦过，制造长条高光与硬朗投影，台面出现清晰影子',
      '整体压到接近全黑，只用一束窄光从左上扫过主体表面，其余靠微弱环境光辨形'
    ],
    sounds: [
      '低频脉冲底噪 + 一次极轻的玻璃接触声',
      '纸张摩擦与布料抖动，贴在动作起止点上',
      '液体/膏体的黏稠拉扯声，与挤出动作逐帧对齐',
      '一次短促的金属或塑料扣合声，作为这一镜的重音',
      '几乎无声，只留极低的房间噪声，让画面自己说话',
      '环境底噪 + 一次轻微的呼吸声，增加真实感'
    ],
    amps: ['画面几乎全黑，只有主体被光勾出轮廓', '背景是大面积暗部与一块湿黑台面', '背景保留暖色虚化灯点，不抢主体', '背景为浅色墙面，主体与背景亮度差 2 档'],
    neg: ['产品变形或换色', '镜头剧烈抖动', '文字乱码或多余水印', '人脸扭曲或表情怪异', '主体比例跳变', '出现未授权品牌标识']
  };

  function v14Pick(arr, i) { return arr[i % arr.length]; }

  function recreate() {
    var a = state.analysis;
    if (!a) { toast('先拆一条对标视频'); return; }
    var product = ($('reProduct') && $('reProduct').value || '').trim();
    if (!product) { toast('先写你的产品 / 卖点'); $('reProduct').focus(); return; }
    var sc = (a.scenes || []).slice(0, 30);
    if (!sc.length) { toast('这条片子没有切出镜头'); return; }

    var meta = a.meta || {};
    var total = meta.duration || sc[sc.length - 1].end || 0;
    var W = meta.w || meta.width || 1080, H = meta.h || meta.height || 1920;
    var ratio = Math.abs(W / H - 0.75) < 0.05 ? '3:4' : Math.abs(W / H - 0.5625) < 0.05 ? '9:16' : Math.abs(W / H - 1.777) < 0.1 ? '16:9' : (W + ':' + H);
    var fps = meta.fps ? (String(meta.fps).indexOf('/') > -1 ? Math.round(eval(String(meta.fps))) : Number(meta.fps) || 30) : 30;
    var trans = (a.transcript || []).filter(function (x) { return x && typeof x === 'object' && typeof x.start === 'number'; });
    var transStr = (a.transcript || []).filter(function (x) { return typeof x === 'string'; });
    var L = [];

    L.push('【制作参数】' + ratio + '，' + W + '×' + H + '；' + fps + 'fps；成片 ' + total.toFixed(1) + ' 秒，严格按 ' + sc.length + ' 镜时间表；'
      + '生成时长：每镜先生成 4–5 秒，再截取稳定动作，短于 1 秒的镜头不要直接生成短片；人物使用虚构、不可识别的普通人；'
      + '声音：不使用 AI 人声，只做拟音与环境声；产品事实只呈现包装可见信息，不做功效承诺。');
    L.push('');
    L.push('【视觉系统】背景压暗、保留一块湿黑或哑光台面；产品配色以实物为准，不改色不加假标识；'
      + '主光方向统一在左后或右上，光比 1:2–1:3，高光有形状、阴影有层次；镜头以 50–100mm 等效为主，浅景深，画面留白，不做均匀棚拍平光。');
    L.push('');
    L.push('【产品与卖点】' + product);
    L.push('');

    sc.forEach(function (s, i) {
      var d = s.dur || 0;
      var role = i === 0 ? V14.roles[0] : i === sc.length - 1 ? V14.roles[7] : V14.roles[1 + (i % 6)];
      var size = V14.sizeByDur(d);
      var mv = v14Pick(V14.moves, i * 3 + 1);
      var act = v14Pick(V14.actions, i * 5 + 2);
      var lt = v14Pick(V14.lights, i * 2 + (i % 3));
      var sd = v14Pick(V14.sounds, i * 4 + 1);
      var am = v14Pick(V14.amps, i);
      var pct = 40 + (i % 4) * 6;
      var line = '';
      for (var k = 0; k < trans.length; k++) {
        if (trans[k]._used) continue;
        if (trans[k].start >= s.start - 0.2 && trans[k].start < s.end) {
          var tx = String(trans[k].text || '').trim();
          if (tx.length >= 6) { line = tx.slice(0, 40); trans[k]._used = true; }
          break;
        }
      }

      L.push('镜 ' + (i + 1) + ' | ' + role + ' | ' + s.start.toFixed(1) + '–' + s.end.toFixed(1) + 's（' + d.toFixed(2) + 's）');
      var pShort = product.split(/[，,。；;]/)[0].slice(0, 24);
      L.push('  画面：' + pShort + ' —— ' + am + '；' + size + '取景，主体占画面高度约 ' + pct + '%；' + act + '。');
      L.push('  镜头：' + mv.n + '——' + mv.d + '；' + mv.f.replace(/\s+/g, '') + ' 等效，浅景深，焦点始终咬在主体正面最关键的信息点。');
      L.push('  光线：' + lt + '。');
      L.push('  声音：' + sd + '。');
      if (line) L.push('  原片对应文案（替换成你的卖点）：' + line);
      if (i === 0) L.push('  目标：这一镜要在 1 秒内让人知道"这是什么、质感如何"，不需要交代完整信息。');
      if (i === sc.length - 1) L.push('  目标：定格收尾，让产品与品牌信息停住 0.5 秒，便于后期落版。');
      L.push('  避免：' + V14.neg.slice(0, 4 + (i % 2)).join('、') + '。');
      L.push('');
    });

    L.push('【全片统一约束】');
    L.push('- 镜头数、每镜时长与剪辑点严格按上面时间表，允许 ±0.2 秒误差；');
    L.push('- 产品外观、标签、配色、包装比例全程一致，不换包装、不改颜色、不新增文字；');
    L.push('- 每个镜头只承担一个功能：钩子 / 铺陈 / 演示 / 细节 / 卖点 / 收尾，不要一镜塞两件事；');
    L.push('- 禁止：真人明星肖像、医疗或功效承诺、绝对化用语、未授权品牌与平台水印。');
    if (state.reMode) L.push('- 复刻浓度：' + state.reMode + '。');

    var __txt = L.join('\n');
    $('reOut').value = __txt;
    try { $('reOut').textContent = __txt; } catch (e) {}
    toast('已按 ' + sc.length + ' 个镜头生成逐镜提示词');
  }


  /* v15 画面实测：把抽出来的帧真读一遍，用像素数据写画面描述 */
  var V15 = { cache: null };

  function v15LoadImg(url) {
    return new Promise(function (res) {
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () { res(img); };
      img.onerror = function () { res(null); };
      img.src = url;
    });
  }

  function v15Measure(img) {
    var W = 72, H = Math.max(1, Math.round(W * img.height / img.width));
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var ctx = c.getContext('2d');
    try { ctx.drawImage(img, 0, 0, W, H); } catch (e) { return null; }
    var d;
    try { d = ctx.getImageData(0, 0, W, H).data; } catch (e) { return null; }
    var n = 0, sr = 0, sg = 0, sb = 0, sl = 0, sl2 = 0, ss = 0, warm = 0;
    var hi = { tl: 0, tr: 0, bl: 0, br: 0, cn: 0 };
    var buckets = {};
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        var k = (y * W + x) * 4;
        var r = d[k], g = d[k + 1], b = d[k + 2];
        var lum = 0.299 * r + 0.587 * g + 0.114 * b;
        var mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        var sat = mx === 0 ? 0 : (mx - mn) / mx;
        sr += r; sg += g; sb += b; sl += lum; sl2 += lum * lum; ss += sat;
        warm += (r - b);
        var key = (r >> 5) + ',' + (g >> 5) + ',' + (b >> 5);
        buckets[key] = (buckets[key] || 0) + 1;
        if (lum > 150) {
          if (x < W / 2 && y < H / 2) hi.tl++; else if (x >= W / 2 && y < H / 2) hi.tr++;
          else if (x < W / 2) hi.bl++; else hi.br++;
        }
        n++;
      }
    }
    var mean = sl / n;
    var sd = Math.sqrt(Math.max(0, sl2 / n - mean * mean));
    var arr = Object.keys(buckets).map(function (key) {
      var p = key.split(',').map(Number);
      return { r: p[0] * 32 + 16, g: p[1] * 32 + 16, b: p[2] * 32 + 16, n: buckets[key] };
    }).sort(function (a, b) { return b.n - a.n; });
    return {
      r: Math.round(sr / n), g: Math.round(sg / n), b: Math.round(sb / n),
      lum: Math.round(mean), sd: Math.round(sd),
      sat: Math.round(ss / n * 100), warm: Math.round(warm / n),
      top: arr.slice(0, 3).map(function (o) { return { r: o.r, g: o.g, b: o.b, p: Math.round(o.n / n * 100) }; }),
      hi: hi
    };
  }

  function v15Hex(c) {
    return '#' + [c.r, c.g, c.b].map(function (v) { v = Math.max(0, Math.min(255, v)); var s = v.toString(16); return s.length < 2 ? '0' + s : s; }).join('');
  }

  function v15Merge(list) {
    var v = list.filter(Boolean);
    if (!v.length) return null;
    var o = { r: 0, g: 0, b: 0, lum: 0, sd: 0, sat: 0, warm: 0, top: [], hi: { tl: 0, tr: 0, bl: 0, br: 0 } };
    v.forEach(function (x) {
      o.r += x.r; o.g += x.g; o.b += x.b; o.lum += x.lum; o.sd += x.sd; o.sat += x.sat; o.warm += x.warm;
      o.hi.tl += x.hi.tl; o.hi.tr += x.hi.tr; o.hi.bl += x.hi.bl; o.hi.br += x.hi.br;
      o.top = o.top.concat(x.top);
    });
    Object.keys(o).forEach(function (k) {
      if (typeof o[k] === 'number') o[k] = Math.round(o[k] / v.length);
    });
    o.top = o.top.slice(0, 3);
    return o;
  }

  var V15TXT = {
    lightPos: function (h) {
      var m = Math.max(h.tl, h.tr, h.bl, h.br);
      if (m === 0) return '高光很弱，整体接近无方向的环境光';
      if (m === h.tl) return '高光集中在左上，主光大概率来自左上方';
      if (m === h.tr) return '高光集中在右上，主光大概率来自右上方';
      if (m === h.bl) return '高光在左下，属于低角度补光或台面反光';
      return '高光在右下，属于侧逆或台面反射';
    },
    tone: function (m) {
      if (m.lum < 50) return '低调暗场';
      if (m.lum < 95) return '中间调偏暗';
      if (m.lum < 160) return '中间调';
      return '高明度高调';
    },
    contrast: function (m) {
      if (m.sd < 28) return '低对比、柔和';
      if (m.sd < 52) return '中等对比';
      return '高对比、明暗分明';
    },
    sat: function (m) {
      if (m.sat < 18) return '低饱和、接近灰调';
      if (m.sat < 34) return '饱和度克制';
      if (m.sat < 50) return '饱和度中等';
      return '高饱和、色彩浓烈';
    },
    temp: function (m) {
      if (m.warm > 18) return '明显偏暖（红黄占优）';
      if (m.warm > 6) return '略偏暖';
      if (m.warm > -6) return '接近中性白平衡';
      if (m.warm > -18) return '略偏冷';
      return '明显偏冷（青蓝占优）';
    }
  };

  function v15Describe(m) {
    if (!m) return '';
    var c1 = m.top[0] ? v15Hex(m.top[0]) + '（' + m.top[0].p + '%）' : '';
    var c2 = m.top[1] ? v15Hex(m.top[1]) + '（' + m.top[1].p + '%）' : '';
    return '实测色板 主色 ' + c1 + (c2 ? '、辅色 ' + c2 : '')
      + '；' + V15TXT.tone(m) + '（平均亮度 ' + m.lum + '/255）'
      + '，' + V15TXT.contrast(m) + '，' + V15TXT.sat(m)
      + '，' + V15TXT.temp(m)
      + '；' + V15TXT.lightPos(m.hi) + '。';
  }

  async function v15BuildMap(a) {
    var frames = a.frames || [];
    if (!frames.length) return null;
    var sc = a.scenes || [];
    var map = [];
    for (var i = 0; i < sc.length; i++) {
      var picked = frames.filter(function (f) { return f.t >= sc[i].start - 0.3 && f.t <= sc[i].end + 0.3; }).slice(0, 2);
      if (!picked.length) {
        var mid = (sc[i].start + sc[i].end) / 2;
        picked = frames.slice().sort(function (a1, b1) { return Math.abs(a1.t - mid) - Math.abs(b1.t - mid); }).slice(0, 1);
      }
      var imgs = [];
      for (var k = 0; k < picked.length; k++) {
        var u = picked[k].url.indexOf('http') === 0 ? picked[k].url : AN + picked[k].url;
        var img = await v15LoadImg(u);
        if (img) imgs.push(v15Measure(img));
      }
      map.push(v15Merge(imgs));
    }
    return map;
  }

  /* 覆盖 v14 的 recreate：加入实测数据 */
  async function recreate() {
    var a = state.analysis;
    if (!a) { toast('先拆一条对标视频'); return; }
    var product = ($('reProduct') && $('reProduct').value || '').trim();
    if (!product) { toast('先写你的产品 / 卖点'); $('reProduct').focus(); return; }
    var sc = (a.scenes || []).slice(0, 30);
    if (!sc.length) { toast('这条片子没有切出镜头'); return; }

    var meta = a.meta || {};
    var total = meta.duration || sc[sc.length - 1].end || 0;
    var W = meta.w || meta.width || 1080, H = meta.h || meta.height || 1920;
    var ratio = Math.abs(W / H - 0.75) < 0.05 ? '3:4' : Math.abs(W / H - 0.5625) < 0.05 ? '9:16' : Math.abs(W / H - 1.777) < 0.1 ? '16:9' : (W + ':' + H);
    var fpsV = 30;
    if (meta.fps) fpsV = String(meta.fps).indexOf('/') > -1 ? Math.round(eval(String(meta.fps))) : (Number(meta.fps) || 30);

    $('reOut').value = '正在读取每一镜的画面…';
    var vmap = null;
    try { vmap = await v15BuildMap(a); } catch (e) { vmap = null; }

    var trans = (a.transcript || []).filter(function (x) { return x && typeof x === 'object' && typeof x.start === 'number'; });
    var L = [];
    L.push('【制作参数】' + ratio + '，' + W + '×' + H + '；' + fpsV + 'fps；成片 ' + total.toFixed(1) + ' 秒，严格按 ' + sc.length + ' 镜时间表；'
      + '每镜先生成 4–5 秒再截取稳定动作；人物使用虚构、不可识别的普通人；不使用 AI 人声；产品只呈现包装可见信息，不做功效承诺。');
    L.push('');
    L.push('【视觉系统】全片沿用对标片实测的色调与光比，不另立风格；镜头以 50–100mm 等效为主，浅景深，高光有形状、阴影有层次。');
    L.push('');
    L.push('【产品与卖点】' + product);
    L.push('');

    sc.forEach(function (s, i) {
      var d = s.dur || 0;
      var m = vmap ? vmap[i] : null;
      var role = i === 0 ? '钩子 · 英雄镜头' : i === sc.length - 1 ? '收尾 · 定格' : (d < 0.9 ? '细节快切' : d < 1.6 ? '推进展示' : '叙事中景');
      var size = d < 0.85 ? '大特写' : d < 1.4 ? '近景' : d < 2.2 ? '中近景' : d < 3.2 ? '中景' : '中全景';
      var move = v14Pick(V14.moves, i * 3 + 1);
      var act = v14Pick(V14.actions, i * 5 + 2);
      var pct = 40 + (i % 4) * 6;
      var pShort = product.split(/[，,。；;]/)[0].slice(0, 24);

      L.push('镜 ' + (i + 1) + ' | ' + role + ' | ' + s.start.toFixed(1) + '–' + s.end.toFixed(1) + 's（' + d.toFixed(2) + 's）');
      L.push('  画面：' + pShort + '。' + (m ? v15Describe(m) : '（这一镜没有可用帧，按前后镜的色调推断）'));
      L.push('  构图：' + size + '取景，主体占画面高度约 ' + pct + '%，四周留出安全区；' + act + '。');
      L.push('  镜头：' + move.n + '——' + move.d + '；' + move.f.replace(/\s+/g, '') + ' 等效，焦点咬在主体正面最关键的信息点。');
      if (m) L.push('  光线：按实测' + V15TXT.lightPos(m.hi) + '；整体' + V15TXT.tone(m) + '，' + V15TXT.contrast(m) + '；色温' + V15TXT.temp(m) + '，复刻时保持同一光位与光比。');
      else L.push('  光线：沿用对标片光位方向，主体与背景亮度差 2 档以上。');
      L.push('  声音：' + v14Pick(V14.sounds, i * 4 + 1) + '。');
      var line = '';
      for (var k = 0; k < trans.length; k++) {
        if (trans[k]._used) continue;
        if (trans[k].start >= s.start - 0.2 && trans[k].start < s.end) {
          var tx = String(trans[k].text || '').trim();
          if (tx.length >= 6) { line = tx.slice(0, 40); trans[k]._used = true; }
          break;
        }
      }
      if (line) L.push('  原片文案（换成你的卖点）：' + line);
      if (i === 0) L.push('  目标：1 秒内让人看清"这是什么、质感如何"。');
      if (i === sc.length - 1) L.push('  目标：定格收尾，让产品与信息停住 0.5 秒。');
      L.push('  避免：' + V14.neg.slice(0, 4 + (i % 2)).join('、') + '。');
      L.push('');
    });

    L.push('【全片统一约束】');
    L.push('- 镜头数、每镜时长与剪辑点严格按上面时间表，允许 ±0.2 秒误差；');
    L.push('- 产品外观、标签、配色、包装比例全程一致；');
    L.push('- 每个镜头只承担一个功能，不要一镜塞两件事；');
    L.push('- 禁止真人明星肖像、医疗功效承诺、绝对化用语、未授权品牌与平台水印。');
    if (state.reMode) L.push('- 复刻浓度：' + state.reMode + '。');

    var txt = L.join('\n');
    $('reOut').value = txt;
    try { $('reOut').textContent = txt; } catch (e) { }
    toast('已生成 ' + sc.length + ' 镜' + (vmap ? '（含画面实测）' : '') + '，共 ' + txt.length + ' 字');
  }


  /* v16 视觉：让模型真的看一眼每一帧 */
  var V16 = { cache: {} };

  function v16FrameDataUrl(url) {
    return new Promise(function (res) {
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () {
        var w = Math.min(512, img.width || 512);
        var h = Math.round(w * (img.height || 1) / (img.width || 1));
        var c = document.createElement('canvas');
        c.width = w; c.height = Math.max(1, h);
        var ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, w, c.height);
        try { res(c.toDataURL('image/jpeg', 0.66)); } catch (e) { res(null); }
      };
      img.onerror = function () { res(null); };
      img.src = url;
    });
  }

  async function v16Caption(frameUrl, hint) {
    if (V16.cache[frameUrl]) return V16.cache[frameUrl];
    var dataUrl = await v16FrameDataUrl(frameUrl);
    if (!dataUrl) return '';
    try {
      var r = await fetch('/api/vision', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: dataUrl, hint: hint || '' })
      });
      var j = await r.json();
      if (j.ok && j.text) { V16.cache[frameUrl] = j.text; return j.text; }
    } catch (e) { }
    return '';
  }

  /* 覆盖 recreate：每镜先让模型看帧，再拼提示词 */
  async function recreate() {
    var a = state.analysis;
    if (!a) { toast('先拆一条对标视频'); return; }
    var product = ($('reProduct') && $('reProduct').value || '').trim();
    if (!product) { toast('先写你的产品 / 卖点'); $('reProduct').focus(); return; }
    var sc = (a.scenes || []).slice(0, 20);
    if (!sc.length) { toast('这条片子没有切出镜头'); return; }

    var meta = a.meta || {};
    var total = meta.duration || sc[sc.length - 1].end || 0;
    var W = meta.w || meta.width || 1080, H = meta.h || meta.height || 1920;
    var ratio = Math.abs(W / H - 0.75) < 0.05 ? '3:4' : Math.abs(W / H - 0.5625) < 0.05 ? '9:16' : Math.abs(W / H - 1.777) < 0.1 ? '16:9' : (W + ':' + H);
    var fpsV = 30;
    if (meta.fps) fpsV = String(meta.fps).indexOf('/') > -1 ? Math.round(eval(String(meta.fps))) : (Number(meta.fps) || 30);
    var productShort = product.split(/[，,。；;]/)[0].slice(0, 20);

    $('reOut').value = '正在让模型逐帧看画面（每镜约 3 秒）…';

    // 每镜挑一帧
    var frames = a.frames || [];
    var picks = sc.map(function (s) {
      var inShot = frames.filter(function (f) { return f.t >= s.start - 0.2 && f.t <= s.end + 0.2; });
      if (inShot.length) return inShot[Math.floor(inShot.length / 2)];
      var mid = (s.start + s.end) / 2;
      return frames.slice().sort(function (x, y) { return Math.abs(x.t - mid) - Math.abs(y.t - mid); })[0];
    });

    var caps = [];
    for (var i = 0; i < picks.length; i++) {
      $('reOut').value = '模型正在看第 ' + (i + 1) + ' / ' + picks.length + ' 镜…';
      var cap = '';
      if (picks[i]) {
        var u = picks[i].url.indexOf('http') === 0 ? picks[i].url : AN + picks[i].url;
        cap = await v16Caption(u, productShort);
      }
      caps.push(cap);
    }

    var trans = (a.transcript || []).filter(function (x) { return x && typeof x === 'object' && typeof x.start === 'number'; });
    var L = [];
    L.push('【制作参数】' + ratio + '，' + W + '×' + H + '；' + fpsV + 'fps；成片 ' + total.toFixed(1) + ' 秒，严格按 ' + sc.length + ' 镜时间表；'
      + '每镜先生成 4–5 秒再截取稳定动作；人物使用虚构、不可识别的普通人；不使用 AI 人声；产品只呈现包装可见信息。');
    L.push('');
    L.push('【视觉系统】沿用对标片逐镜实测的画面结构（主体位置、背景、光位、色调），把主体换成你的产品，风格不另立。');
    L.push('');
    L.push('【产品与卖点】' + product);
    L.push('');

    sc.forEach(function (s, i) {
      var d = s.dur || 0;
      var role = i === 0 ? '钩子 · 英雄镜头' : i === sc.length - 1 ? '收尾 · 定格' : (d < 0.9 ? '细节快切' : d < 1.6 ? '推进展示' : '叙事中景');
      var size = d < 0.85 ? '大特写' : d < 1.4 ? '近景' : d < 2.2 ? '中近景' : d < 3.2 ? '中景' : '中全景';
      var move = v14Pick(V14.moves, i * 3 + 1);
      var act = v14Pick(V14.actions, i * 5 + 2);
      var pct = 40 + (i % 4) * 6;
      L.push('镜 ' + (i + 1) + ' | ' + role + ' | ' + s.start.toFixed(1) + '–' + s.end.toFixed(1) + 's（' + d.toFixed(2) + 's）');
      L.push('  原片画面（模型看帧）：' + (caps[i] || '（这一镜没有可用帧）'));
      L.push('  替换后画面：' + productShort + '；保持原片的主体位置、背景层次与光位，把主体换成你的产品，占比约 ' + pct + '%。');
      L.push('  动作：' + act + '。');
      L.push('  景别与镜头：' + size + '取景；' + move.n + '——' + move.d + '；' + move.f.replace(/\s+/g, '') + ' 等效，焦点咬在主体正面最关键的信息点。');
      L.push('  声音：' + v14Pick(V14.sounds, i * 4 + 1) + '。');
      var line = '';
      for (var k = 0; k < trans.length; k++) {
        if (trans[k]._used) continue;
        if (trans[k].start >= s.start - 0.2 && trans[k].start < s.end) {
          var tx = String(trans[k].text || '').trim();
          if (tx.length >= 6) { line = tx.slice(0, 40); trans[k]._used = true; }
          break;
        }
      }
      if (line) L.push('  原片文案（换成你的卖点）：' + line);
      if (i === 0) L.push('  目标：1 秒内让人看清"这是什么、质感如何"。');
      if (i === sc.length - 1) L.push('  目标：定格收尾，让产品与信息停住 0.5 秒。');
      L.push('  避免：' + V14.neg.slice(0, 4 + (i % 2)).join('、') + '。');
      L.push('');
    });

    L.push('【全片统一约束】');
    L.push('- 镜头数、每镜时长与剪辑点严格按上面时间表，允许 ±0.2 秒误差；');
    L.push('- 产品外观、标签、配色、包装比例全程一致；');
    L.push('- 每镜只承担一个功能；禁止真人明星肖像、医疗功效承诺、绝对化用语、未授权品牌与水印。');
    if (state.reMode) L.push('- 复刻浓度：' + state.reMode + '。');

    var txt = L.join('\n');
    $('reOut').value = txt;
    try { $('reOut').textContent = txt; } catch (e) { }
    var okN = caps.filter(Boolean).length;
    toast('已生成 ' + sc.length + ' 镜，其中 ' + okN + ' 镜由模型读帧描述');
  }


  /* v17 产品入画：把「我的产品图 + 对标帧」一起给模型，让它写产品在画面里的位置 */
  async function v17Caption(frameUrl, productImage, hint) {
    var key = frameUrl + '|' + (productImage ? productImage.length : 0);
    if (V16.cache[key]) return V16.cache[key];
    var dataUrl = await v16FrameDataUrl(frameUrl);
    if (!dataUrl) return '';
    try {
      var r = await fetch('/api/vision', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: dataUrl, productImage: productImage || '', hint: hint || '' })
      });
      var jj = await r.json();
      if (jj.ok && jj.text) { V16.cache[key] = jj.text; return jj.text; }
    } catch (e) { }
    return '';
  }

  /* 覆盖 recreate：画面 = 模型写的「我的产品在这个位置」 */
  async function recreate() {
    var a = state.analysis;
    if (!a) { toast('先拆一条对标视频'); return; }
    var product = ($('reProduct') && $('reProduct').value || '').trim();
    if (!product) { toast('先写你的产品 / 卖点'); $('reProduct').focus(); return; }
    var sc = (a.scenes || []).slice(0, 20);
    if (!sc.length) { toast('这条片子没有切出镜头'); return; }

    var meta = a.meta || {};
    var total = meta.duration || sc[sc.length - 1].end || 0;
    var W = meta.w || meta.width || 1080, H = meta.h || meta.height || 1920;
    var ratio = Math.abs(W / H - 0.75) < 0.05 ? '3:4' : Math.abs(W / H - 0.5625) < 0.05 ? '9:16' : Math.abs(W / H - 1.777) < 0.1 ? '16:9' : (W + ':' + H);
    var fpsV = 30;
    if (meta.fps) fpsV = String(meta.fps).indexOf('/') > -1 ? Math.round(eval(String(meta.fps))) : (Number(meta.fps) || 30);
    var productShort = product.split(/[，,。；;]/)[0].slice(0, 20);
    var prodImg = (typeof reImgData === 'string' && reImgData.indexOf('data:image') === 0) ? reImgData : '';

    $('reOut').value = '模型正在逐镜排布你的产品' + (prodImg ? '（已带上产品图）' : '（没传产品图，只按文字）') + '…';

    var frames = a.frames || [];
    var picks = sc.map(function (s) {
      var inShot = frames.filter(function (f) { return f.t >= s.start - 0.2 && f.t <= s.end + 0.2; });
      if (inShot.length) return inShot[Math.floor(inShot.length / 2)];
      var mid = (s.start + s.end) / 2;
      return frames.slice().sort(function (x, y) { return Math.abs(x.t - mid) - Math.abs(y.t - mid); })[0];
    });

    var caps = [];
    for (var i = 0; i < picks.length; i++) {
      $('reOut').value = '模型正在排第 ' + (i + 1) + ' / ' + picks.length + ' 镜的产品位置…';
      var cap = '';
      if (picks[i]) {
        var u = picks[i].url.indexOf('http') === 0 ? picks[i].url : AN + picks[i].url;
        cap = await v17Caption(u, prodImg, product);
      }
      caps.push(cap);
    }

    var trans = (a.transcript || []).filter(function (x) { return x && typeof x === 'object' && typeof x.start === 'number'; });
    var L = [];
    L.push('【制作参数】' + ratio + '，' + W + '×' + H + '；' + fpsV + 'fps；成片 ' + total.toFixed(1) + ' 秒，共 ' + sc.length + ' 镜；每镜先生成 4–5 秒再截取稳定动作；不使用 AI 人声；产品只呈现包装可见信息。');
    L.push('');
    L.push('【产品】' + product + (prodImg ? '（已上传产品图，造型与配色以图为准）' : ''));
    L.push('');
    L.push('【全片原则】沿用对标片的构图、光位与背景层次，把主体换成我的产品；产品在每个镜头的落位、占比、朝向与受光，按下面逐镜执行。');
    L.push('');

    sc.forEach(function (s, i) {
      var d = s.dur || 0;
      var role = i === 0 ? '钩子 · 产品英雄镜头' : i === sc.length - 1 ? '收尾 · 产品定格' : (d < 0.9 ? '细节快切 · 产品微距' : d < 1.6 ? '推进展示 · 产品入画' : '叙事中景 · 产品在场');
      var size = d < 0.85 ? '大特写' : d < 1.4 ? '近景' : d < 2.2 ? '中近景' : d < 3.2 ? '中景' : '中全景';
      var move = v14Pick(V14.moves, i * 3 + 1);
      var act = v14Pick(V14.actions, i * 5 + 2);
      L.push('镜 ' + (i + 1) + ' | ' + role + ' | ' + s.start.toFixed(1) + '–' + s.end.toFixed(1) + 's（' + d.toFixed(2) + 's）');
      L.push('  画面：' + (caps[i] ? caps[i] : productShort + '按原构图居中偏下放置，占画面高度约 ' + (40 + (i % 4) * 6) + '%，正面朝向镜头，主光从左后方勾边。'));
      L.push('  产品动作：' + act + '。');
      L.push('  景别与镜头：' + size + '取景；' + move.n + '——' + move.d + '；' + move.f.replace(/\s+/g, '') + ' 等效，焦点咬在产品正面最关键的信息点。');
      L.push('  声音：' + v14Pick(V14.sounds, i * 4 + 1) + '。');
      var line = '';
      for (var k = 0; k < trans.length; k++) {
        if (trans[k]._used) continue;
        if (trans[k].start >= s.start - 0.2 && trans[k].start < s.end) {
          var tx = String(trans[k].text || '').trim();
          if (tx.length >= 6) { line = tx.slice(0, 40); trans[k]._used = true; }
          break;
        }
      }
      if (line) L.push('  原片文案（换成你的卖点）：' + line);
      if (i === 0) L.push('  目标：第一眼看清我的产品是什么、什么质感。');
      if (i === sc.length - 1) L.push('  目标：产品定格 0.5 秒，logo 与卖点可读。');
      L.push('  避免：产品变形或换色、比例失真、光线与背景不匹配、文字乱码、镜头剧烈抖动。');
      L.push('');
    });

    L.push('【一致性】产品外观、标签、配色、包装比例全程一致；每个镜头只承担一个功能；禁止真人明星肖像、医疗功效承诺、绝对化用语。');
    if (state.reMode) L.push('【复刻浓度】' + state.reMode);

    var txt = L.join('\n');
    $('reOut').value = txt;
    try { $('reOut').textContent = txt; } catch (e) { }
    var okN = caps.filter(Boolean).length;
    toast('已生成 ' + sc.length + ' 镜，' + okN + ' 镜由模型排布产品位置');
  }


  /* v18 并行：4 路并发、进度独立、工坊产品图也能被模型识别 */
  function v18MapLimit(items, limit, fn, onTick) {
    return new Promise(function (resolve) {
      var out = new Array(items.length), idx = 0, done = 0, live = 0;
      function next() {
        if (idx >= items.length && live === 0) return resolve(out);
        while (live < limit && idx < items.length) {
          (function (i) {
            live++;
            Promise.resolve(fn(items[i], i)).then(function (r) {
              out[i] = r;
            }, function () { out[i] = ''; }).then(function () {
              live--; done++;
              if (onTick) onTick(done, items.length);
              next();
            });
          })(idx++);
        }
      }
      if (!items.length) return resolve(out);
      next();
    });
  }

  /* 覆盖 recreate：4 路并行 + 独立进度 */
  async function recreate() {
    var a = state.analysis;
    if (!a) { toast('先拆一条对标视频'); return; }
    var product = ($('reProduct') && $('reProduct').value || '').trim();
    if (!product) { toast('先写你的产品 / 卖点'); $('reProduct').focus(); return; }
    var sc = (a.scenes || []).slice(0, 20);
    if (!sc.length) { toast('这条片子没有切出镜头'); return; }

    var meta = a.meta || {};
    var total = meta.duration || sc[sc.length - 1].end || 0;
    var W = meta.w || meta.width || 1080, H = meta.h || meta.height || 1920;
    var ratio = Math.abs(W / H - 0.75) < 0.05 ? '3:4' : Math.abs(W / H - 0.5625) < 0.05 ? '9:16' : Math.abs(W / H - 1.777) < 0.1 ? '16:9' : (W + ':' + H);
    var fpsV = 30;
    if (meta.fps) fpsV = String(meta.fps).indexOf('/') > -1 ? Math.round(eval(String(meta.fps))) : (Number(meta.fps) || 30);
    var productShort = product.split(/[，,。；;]/)[0].slice(0, 20);
    var prodImg = (typeof reImgData === 'string' && reImgData.indexOf('data:image') === 0) ? reImgData : '';

    var prog = $('reProgress'), progWrap = $('reProgWrap'), progBar = $('reBar');
    if (progWrap) progWrap.style.display = 'block';
    if (progBar) progBar.style.width = '2%';
    if (prog) prog.textContent = '准备中：共 ' + sc.length + ' 镜，先取每镜关键帧…';
    if ($('recreate')) $('recreate').disabled = true;
    $('reOut').value = '';

    var frames = a.frames || [];
    var picks = sc.map(function (s) {
      var inShot = frames.filter(function (f) { return f.t >= s.start - 0.2 && f.t <= s.end + 0.2; });
      if (inShot.length) return inShot[Math.floor(inShot.length / 2)];
      var mid = (s.start + s.end) / 2;
      return frames.slice().sort(function (x, y) { return Math.abs(x.t - mid) - Math.abs(y.t - mid); })[0];
    });

    var caps = await v18MapLimit(picks, 6, async function (f) {
      if (!f) return '';
      var u = f.url.indexOf('http') === 0 ? f.url : AN + f.url;
      return await v17Caption(u, prodImg, product);
    }, function (d, t) {
      var pct = Math.max(3, Math.round(d / t * 96));
      if (progBar) progBar.style.width = pct + '%';
      if (prog) prog.textContent = '模型正在看画面、写产品落位：' + d + ' / ' + t + ' 镜（' + pct + '%）';
    });
    if ($('recreate')) $('recreate').disabled = false;

    var trans = (a.transcript || []).filter(function (x) { return x && typeof x === 'object' && typeof x.start === 'number'; });
    var L = [];
    L.push('【制作参数】' + ratio + '，' + W + '×' + H + '；' + fpsV + 'fps；成片 ' + total.toFixed(1) + ' 秒，共 ' + sc.length + ' 镜；每镜先生成 4–5 秒再截取稳定动作；不使用 AI 人声；产品只呈现包装可见信息。');
    L.push('');
    L.push('【产品】' + product + (prodImg ? '（已上传产品图，造型与配色以图为准）' : ''));
    L.push('');
    L.push('【全片原则】沿用对标片的构图、光位与背景层次，把主体换成我的产品；产品在每个镜头的落位、占比、朝向与受光，按下面逐镜执行。');
    L.push('');

    sc.forEach(function (s, i) {
      var d = s.dur || 0;
      var role = i === 0 ? '钩子 · 产品英雄镜头' : i === sc.length - 1 ? '收尾 · 产品定格' : (d < 0.9 ? '细节快切 · 产品微距' : d < 1.6 ? '推进展示 · 产品入画' : '叙事中景 · 产品在场');
      var size = d < 0.85 ? '大特写' : d < 1.4 ? '近景' : d < 2.2 ? '中近景' : d < 3.2 ? '中景' : '中全景';
      var move = v14Pick(V14.moves, i * 3 + 1);
      var act = v14Pick(V14.actions, i * 5 + 2);
      L.push('镜 ' + (i + 1) + ' | ' + role + ' | ' + s.start.toFixed(1) + '–' + s.end.toFixed(1) + 's（' + d.toFixed(2) + 's）');
      L.push('  画面：' + (caps[i] ? caps[i] : productShort + '按原构图居中偏下放置，占画面高度约 ' + (40 + (i % 4) * 6) + '%，正面朝向镜头，主光从左后方勾边。'));
      L.push('  产品动作：' + act + '。');
      L.push('  景别与镜头：' + size + '取景；' + move.n + '——' + move.d + '；' + move.f.replace(/\s+/g, '') + ' 等效，焦点咬在产品正面最关键的信息点。');
      L.push('  声音：' + v14Pick(V14.sounds, i * 4 + 1) + '。');
      var line = '';
      for (var k = 0; k < trans.length; k++) {
        if (trans[k]._used) continue;
        if (trans[k].start >= s.start - 0.2 && trans[k].start < s.end) {
          var tx = String(trans[k].text || '').trim();
          if (tx.length >= 6) { line = tx.slice(0, 40); trans[k]._used = true; }
          break;
        }
      }
      if (line) L.push('  原片文案（换成你的卖点）：' + line);
      if (i === 0) L.push('  目标：第一眼看清我的产品是什么、什么质感。');
      if (i === sc.length - 1) L.push('  目标：产品定格 0.5 秒，logo 与卖点可读。');
      L.push('  避免：产品变形或换色、比例失真、光线与背景不匹配、文字乱码、镜头剧烈抖动。');
      L.push('');
    });

    L.push('【一致性】产品外观、标签、配色、包装比例全程一致；每个镜头只承担一个功能；禁止真人明星肖像、医疗功效承诺、绝对化用语。');
    if (state.reMode) L.push('【复刻浓度】' + state.reMode);

    var txt = L.join('\n');
    $('reOut').value = txt;
    try { $('reOut').textContent = txt; } catch (e) { }
    var okN = caps.filter(Boolean).length;
    if (progBar) progBar.style.width = '100%';
    if (prog) prog.textContent = '✅ 完成：' + sc.length + ' 镜 · ' + okN + ' 镜有模型画面描述 · 共 ' + txt.length + ' 字';
    if ($('recreate')) $('recreate').disabled = false;
    setTimeout(function () { if (progWrap) progWrap.style.display = 'none'; }, 8000);
    toast('已生成 ' + sc.length + ' 镜（' + okN + ' 镜模型排布），' + txt.length + ' 字');
  }

  /* 工坊：产品图交给模型识别 */
  async function v18ReadProduct(file) {
    var dataUrl = await new Promise(function (res) {
      var fr = new FileReader();
      fr.onload = function () { res(fr.result); };
      fr.onerror = function () { res(''); };
      fr.readAsDataURL(file);
    });
    if (!dataUrl) return '';
    try {
      var r = await fetch('/api/vision', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: dataUrl, mode: 'product' })
      });
      var jj = await r.json();
      return (jj.ok && jj.text) ? jj.text : '';
    } catch (e) { return ''; }
  }


  /* v20 手动识别：上传只预览，点按钮才让模型读 */
  if ($('prodRead')) $('prodRead').addEventListener('click', function () {
    if (!prodFile) { toast('先选一张产品图'); return; }
    var btn = this; btn.disabled = true;
    if ($('prodReadMsg')) $('prodReadMsg').textContent = '模型正在读图…';
    v18ReadProduct(prodFile).then(function (desc) {
      btn.disabled = false;
      if (!desc) {
        if ($('prodReadMsg')) $('prodReadMsg').textContent = '识别失败，可只用颜色信息';
        toast('识别失败');
        return;
      }
      var base = stripTag($('charDetail').value, '【产品识别】');
      $('charDetail').value = (base ? base + '\n' : '') + '【产品识别】' + desc;
      if ($('prodReadMsg')) $('prodReadMsg').textContent = '已识别 ' + desc.length + ' 字，点「编译三平台提示词」';
      toast('模型已读图，可以编译了');
    });
  });


  /* v21 底部独立参考图（可选） */
  if ($('refDrop')) {
    $('refDrop').addEventListener('click', function () { $('refFile').click(); });
    ['dragenter', 'dragover'].forEach(function (e) {
      $('refDrop').addEventListener(e, function (ev) { ev.preventDefault(); $('refDrop').classList.add('over'); });
    });
    ['dragleave', 'drop'].forEach(function (e) {
      $('refDrop').addEventListener(e, function (ev) { ev.preventDefault(); $('refDrop').classList.remove('over'); });
    });
    function takeRef(f) {
      if (!f) return;
      prodFile = f;
      var fr = new FileReader();
      fr.onload = function () { $('refThumb').innerHTML = '<figure><img src="' + fr.result + '" alt=""></figure>'; };
      fr.readAsDataURL(f);
      state.image = '有图';
      syncForm();
      toast('参考图已选，编译时会按首帧处理');
    }
    $('refFile').addEventListener('change', function () { takeRef(this.files[0]); this.value = ''; });
    $('refDrop').addEventListener('drop', function (ev) { takeRef(ev.dataTransfer.files[0]); });
  }


  /* v26 编译流程：选了口播但没写台词 → 先让模型按镜头写 */
  async function compileFlow() {
    var intake = collect();
    if (intake.dialogue && !(intake.lines || []).length) {
      toast('正在按镜头写台词…');
      try {
        var ls = await genLines();
        if (ls.length) toast('台词已按 ' + ls.length + ' 个镜头生成');
      } catch (e) { if ($('linesMsg')) $('linesMsg').textContent = e.message; }
    }
    compile();
  }


  /* v27 台词：独立按钮生成 */
  async function genLines() {
    var intake = collect();
    var shots = H3C.planShots({ duration: intake.duration }).map(function (s) { return (s.end - s.start).toFixed(1); });
    var r = await fetch('/api/script', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(90000),
      body: JSON.stringify({
        product: ($('charDetail').value || intake.idea || ''),
        shots: shots,
        lang: (intake.languages && intake.languages[0]) || '中文'
      })
    });
    var jj = await r.json();
    if (jj.ok && jj.lines && jj.lines.length) {
      $('lines').value = jj.lines.join('\n');
      if ($('linesMsg')) $('linesMsg').textContent = '已写 ' + jj.lines.length + ' 句';
      return jj.lines;
    }
    throw new Error(jj.error || (r.ok ? '台词服务没有返回内容，请重试或手动填写。' : '台词服务返回 HTTP ' + r.status));
  }

  if ($('labReload')) $('labReload').addEventListener('click', function () {
    var f = $('labFrame'); if (f) f.src = '/p/lab/?from=desktop&t=' + Date.now();
    toast('已刷新展馆');
  });


  /* v31 右栏：配置 / 命中 / 产品图 实时更新 */
  function renderSide() {
    function A(x) { return Array.isArray(x) ? x : (x == null || x === "" ? [] : [x]); }
    var box = $('sideCfg'); if (!box) return;
    var st = state;
    var typeLbl = { product: '产品 / 广告', ad: '产品 / 广告', brand: '品牌宣传片', ugc: 'UGC 口播', vlog: '真人随拍', drama: '剧情短片', travel: '旅行 / 城市', anime: '3D / 动画' }[st.type] || st.type || '';
    var platLbl = A(st.platform).map(function (x) { return { h3: 'H3', kling: '可灵', doubao: '豆包' }[x] || x; }).join(' / ');
    var rows = [
      ['类型', typeLbl],
      ['平台', platLbl],
      ['时长', st.duration ? st.duration + ' 秒' : ''],
      ['画幅', st.ratio],
      ['对话', st.dialogue ? '有口播' : '无对白'],
      ['语言', A(st.lang).join(' / ')],
      ['人群', st.cast],
      ['场景', A(st.scene).slice(0, 2).join('、')],
      ['风格', st.style],
      ['运镜', st.cam],
      ['光影', A(st.look).join('、')],
      ['配乐', st.music],
      ['转场', st.transition],
      ['表演', st.perform],
      ['表情', A(st.emotion).join('、')],
      ['互动', st.partner]
    ];
    box.innerHTML = rows.map(function (r) {
      var v = r[1] && r[1] !== '不指定' && r[1] !== '由你定' ? esc(r[1]) : '自动';
      var cls = v === '自动' ? ' class="auto"' : '';
      return '<div class="r"><i>' + r[0] + '</i><b' + cls + '>' + v + '</b></div>';
    }).join('');

    var hits = $('sideHits');
    if (hits) {
      var src = $('skillHits');
      var labels = src ? Array.prototype.slice.call(src.querySelectorAll('.hit')).map(function (x) {
        var i = x.querySelector('i'); var t = x.textContent.trim();
        return t;
      }) : [];
      hits.innerHTML = labels.length ? labels.map(function (t) { return '<span class="hit">' + esc(t) + '</span>'; }).join('') : '<span class="hint">编译后显示</span>';
    }

    var prod = $('sideProd');
    if (prod) {
      var img = $('prodThumb') && $('prodThumb').querySelector('img');
      prod.innerHTML = img ? '<img src="' + img.src + '" alt="">' : '<span class="hint">还没选图</span>';
    }
  }


  /* v33 右栏交互：补场景 / 体量预估 */
  (function () {
    var box = $('sideScenes');
    if (box) box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-add]'); if (!b) return;
      var idea = $('idea');
      idea.value = (idea.value ? idea.value.replace(/[，,]\s*$/, '') + '，' : '') + b.dataset.add;
      b.classList.toggle('on');
      compileFlow();
      toast('已把场景补进想法');
    });
  })();

  function v33Size() {
    var n = (H3C.planShots({ duration: state.duration || 5 }) || []).length;
    var lo = n * 380, hi = n * 450;
    if ($('sideShotN')) $('sideShotN').textContent = n + ' 个';
    if ($('sideCharN')) $('sideCharN').textContent = lo + '–' + hi + ' 字';
  }


  /* v34 右栏实时：点一下左边，右边立刻跟着变 */
  (function () {
    var fw = document.querySelector('.formMain');
    if (!fw) return;
    var timer = null;
    function bump() {
      clearTimeout(timer);
      timer = setTimeout(function () {
        try { renderSide(); v33Size(); } catch (e) { }
      }, 40);
    }
    fw.addEventListener('click', bump, true);
    fw.addEventListener('input', bump, true);
    fw.addEventListener('change', bump, true);
  })();

  /* ══════════ 启动 ══════════ */
  initPromptForm();
  initSkills();
  initProductImage();
  renderPromptHist();
  initRecreate();
  renderStats();
  loadToken();
  loadModels().then(loadSrvTasks);
  loadHist();
  // 上次没等完的生成任务：自动接着查（刷新页面也不会丢）
  try {
    var rawLast = localStorage.getItem(GEN_TASK_KEY);
    if (rawLast) {
      var lt = JSON.parse(rawLast);
      if (!lt || !lt.task) { clearLastTask(); }
      else if (Date.now() - (lt.t0 || 0) > 6 * 3600 * 1000) { clearLastTask(); }
      else {
        showTaskId(lt.task);
        setTimeout(function () {
          setStatus('genStatus', 'genText', 'busy', '↻ 继续查询上次未完成的任务 ' + lt.task.slice(0, 8) + ' …');
          poll(lt.task, lt.token, { kind: lt.kind || '', id: lt.id || '' }, { t0: lt.t0, est: lt.est || null });
        }, 900);
      }
    }
  } catch (e) {}
  try { setView((location.hash || '').slice(1) || 'prompt', true); } catch (e) {}
  setTimeout(function () { renderSide(); v33Size(); }, 60);
  // ?demo=1 直接跑示例，方便一进来就看到成品
  try {
    if (/[?&]demo=1/.test(location.search)) { $('demoPrompt').click(); $('compile').click(); }
    if (/[?&]gen=1/.test(location.search)) {
      setTimeout(function () {
        if ($('reProduct')) $('reProduct').value = '壹养玖豪 颈肩腰腿痛保健贴，深朱红盒身配金色竖排标题，走暗场高端质感';
        // gen=1-test：把一张帧当作产品图，验证双图链路
        if (state.analysis && state.analysis.frames && state.analysis.frames.length) {
          fetch(AN + state.analysis.frames[0].url).then(r => r.blob()).then(b => {
            var fr = new FileReader();
            fr.onload = function () { reImgData = fr.result; recreate(); };
            fr.readAsDataURL(b);
          }).catch(function () { recreate(); });
        } else if (state.analysis) { recreate(); }
      }, 3000);
    }
  } catch (e) {}
})();

/* ── 登录态小胶囊：右下角显示已登录号码 + 退出 ── */
(function () {
  try {
    if (typeof fetch !== 'function' || typeof document === 'undefined' || !document.body) return;
    fetch('/api/auth/me', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !j.phone) return;
        var chip = document.createElement('div');
        chip.id = 'h3AccountChip';
        chip.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:99999;display:flex;align-items:center;gap:10px;padding:8px 12px;border-radius:999px;border:1px solid rgba(217,179,106,.35);background:rgba(10,12,18,.82);backdrop-filter:blur(10px);color:#cdb98b;font:12px/1.2 system-ui,"Microsoft YaHei",sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35)';
        var who = document.createElement('span');
        who.textContent = '已登录 ' + (j.masked || j.phone);
        var out = document.createElement('a');
        out.textContent = '退出';
        out.href = '#';
        out.style.cssText = 'color:#d9b36a;text-decoration:none;cursor:pointer';
        out.onclick = function (ev) {
          if (ev && ev.preventDefault) ev.preventDefault();
          fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' })
            .then(function () { location.href = '/login'; })
            .catch(function () { location.href = '/login'; });
        };
        chip.appendChild(who);
        chip.appendChild(out);
        document.body.appendChild(chip);
      })
      .catch(function () {});
  } catch (e) {}
})();
