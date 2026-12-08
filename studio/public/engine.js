/* H3-SkillPack / compiler.js
 * 确定性视频提示词编译器 —— 规则驱动，不依赖任何 LLM。
 * 浏览器：window.H3C    Node：require('./compiler.js')
 */
var H3C = (function () {
  'use strict';

  var VERSION = '1.0.0';

  /* ── 取值域（与 skills/intake-schema 的 28 字段一一对应） ───────────── */
  var T = {
    types: [
      { k: 'product', cn: '产品 / 广告', en: 'Cinematic product film', style: '高端产品广告片' },
      { k: 'story', cn: '3D / 故事动画', en: 'Cinematic narrative animation', style: '电影感叙事短片' },
      { k: 'brand', cn: '品牌宣传片', en: 'Cinematic brand promo', style: '品牌宣传片' },
      { k: 'ad', cn: '极简产品广告', en: 'Minimal product ad film', style: '极简产品广告片' },
      { k: 'game', cn: '合作游戏 / 开场', en: 'Stylized game intro animation', style: '游戏开场动画' },
      { k: 'handdrawn', cn: '手绘 + 实拍混搭', en: 'Hand-drawn mixed with live action', style: '手绘实拍混搭短片' },
      { k: 'mv', cn: '歌词 / 音乐 MV', en: 'Lyrics-driven music video', style: '歌词音乐视频' },
      { k: 'collage', cn: '拼贴画', en: 'Paper-collage explainer', style: '拼贴画解说' },
      { k: 'paper', cn: '纸艺定格', en: 'Papercraft stop-motion', style: '纸艺定格解说' },
      { k: 'explainer', cn: '解说 / 科普', en: 'Cinematic explainer visuals', style: '知识解说视频' },
      { k: 'vlog', cn: '真人随拍 Vlog', en: 'Handheld vlog footage', style: '真人随拍 Vlog' },
      { k: 'travel', cn: '旅行 / 城市漫游', en: 'Cinematic travel city walk', style: '旅行城市漫游片' },
      { k: 'ugc', cn: 'UGC 口播 / 测评', en: 'UGC talking-head review', style: 'UGC 口播测评' },
      { k: 'retro', cn: '复古 DV / 怀旧录像', en: 'Retro DV home video', style: '复古 DV 家庭录像' },
      { k: 'doc', cn: '纪实 / 纪录片', en: 'Observational documentary', style: '纪实纪录片' },
      { k: 'fashion', cn: '时尚 / 穿搭片', en: 'Fashion editorial film', style: '时尚穿搭大片' },
      { k: 'food', cn: '美食 / ASMR', en: 'Food ASMR macro film', style: '美食 ASMR 特写' },
      { k: 'pet', cn: '宠物 / 动物主角', en: 'Animal-led cinematic short', style: '宠物主角短片' },
      { k: 'drama', cn: '剧情短片 / 微电影', en: 'Narrative short film', style: '剧情微电影' },
      { k: 'grid', cn: '分镜图 / 九宫格转视频', en: 'Storyboard-grid to video', style: '分镜图转视频' },
      { k: 'other', cn: '其他创意', en: 'Cinematic visual sequence', style: '创意短片' }
    ],
    scenes: [
      '高端影棚', '家居客厅', '阳台 / 庭院', '都市街头', '办公室', '浴室 / 洗漱台',
      '户外自然', '旅行 / 度假', '厨房 / 餐厅', '卧室 / 梳妆台', '美容院 / 理发店', '商超 / 货架',
      '咖啡馆 / 甜品店', '健身房 / 运动区', '海边 / 泳池', '酒店 / 客房', '车内 / 驾驶座', '天台 / 屋顶花园',
      '夜市 / 霓虹街', '森林 / 山野',
      '公园 / 草地', '乡间 / 田野', '老街 / 古镇', '山间民宿', '湖畔 / 河岸', '海边公路 / 自驾',
      '露营地 / 篝火', '花田 / 山坡', '旧书店 / 唱片店', '复古旅馆 / 老房子', '市集 / 路边摊', '便利店 / 深夜',
      '车站 / 机场', '雨夜 / 雨后街道', '校园 / 操场', '游乐场 / 旋转木马', '沙漠公路', '雪山 / 冬季',
      '地下通道 / 天桥', '天台夜景 / 城市远眺'
    ],
    langs: ['英语', '马来语', '中文', '印尼语', '泰语', '西班牙语', '阿拉伯语'],
    cast: ['中国人', '欧美白人', '东南亚', '中东', '拉丁裔', '非裔', '东亚（日韩）', '多国籍外籍群像'],
    styles: ['3D 皮克斯动画', '电影写实', '极简高级', '剪纸 / 纸艺', '水彩插画', '2D 动漫', '赛博朋克', '粘土定格'],
    cams: ['缓慢推近特写', '环绕运镜', '手持跟拍', '宏大航拍感', '多镜头快切', '静止固定机位'],
    perf: ['自然生活化', '轻喜剧 / 俏皮', '文艺克制', '高级质感', '热闹欢乐'],
    partner: ['闺蜜 / 朋友', '家人', '独处', '路人', '宠物'],
    emotion: ['自然微笑', '轻松放松', '俏皮', '惊讶', '温柔有神', '自信'],
    mood: ['温暖治愈', '轻松有趣', '高级冷静', '清新明亮', '复古国潮', '深夜安静'],
    transition: ['自然长镜头', '硬切明快', '叠化柔和', '甩镜 / 白闪', '定格收尾'],
    look: ['自然光通透', '柔和暖光', '逆光轮廓光', '微景深虚化', '干净明亮', '胶片颗粒感'],
    music: ['温暖钢琴', '史诗管弦', '欢快俏皮', '科技电子', '纯音效无音乐'],
    negHard: ['口型与声音不同步', '机械 / 电子合成音', '回音 / 混响', '表情怪异 / 恐怖', '产品变形 / 换色', '镜头剧烈晃动 / 抖动', '人物动作僵硬'],
    negOpt: ['过度磨皮 / 塑料感', '画面畸变 / 人体变形', '画面过暗 / 过曝', '字幕 / 文字乱码', '多余文字 / 水印', '路人入镜 / 杂乱背景'],
    speech: ['不说话', '画中人开口说话', '画外旁白 / 配音'],
    speechTiming: ['贯穿全片', '开头一小段', '中段', '结尾收束'],
    speechQuality: ['吐字清晰', '自然流畅像真人', '口型与声音完全同步', '语速与全片节奏匹配', '语气不生硬不机械'],
    durations: [5, 10, 15, 20],
    ratios: ['16:9', '9:16', '1:1'],
    finish: ['标准版', '精细版']
  };

  /* ── 运镜词表：用于数运镜、判超载 ───────────────────────────────── */
  var MOVES = [
    { k: '推', re: /推近|推进|前推|推镜|dolly\s*in|push\s*in/i },
    { k: '拉', re: /后拉|拉远|拉镜|dolly\s*out|pull\s*out/i },
    { k: '摇', re: /摇移|横摇|摇镜|pan\b/i },
    { k: '移', re: /横移|平移|轨道|tracking|truck/i },
    { k: '跟', re: /跟拍|跟随|跟镜|follow/i },
    { k: '升', re: /升起|上升|抬升|crane\s*up|rise/i },
    { k: '降', re: /下降|落下|crane\s*down/i },
    { k: '环', re: /环绕|360|orbit/i },
    { k: '甩', re: /甩镜|甩动|whip/i },
    { k: '变焦', re: /变焦|滑动变焦|zoom|dolly\s*zoom/i },
    { k: '手持', re: /手持|handheld/i },
    { k: '固定', re: /固定机位|机位固定|三脚架|static|locked\s*off/i }
  ];

  /* ── 工具 ─────────────────────────────────────────────────────── */
  function uniq(a) { var s = {}, o = []; (a || []).forEach(function (x) { if (x && !s[x]) { s[x] = 1; o.push(x); } }); return o; }
  function arr(x) { return Array.isArray(x) ? x.filter(Boolean) : (x ? [x] : []); }
  function has(a, v) { return arr(a).indexOf(v) > -1; }
  function typeOf(k) { for (var i = 0; i < T.types.length; i++) if (T.types[i].k === k) return T.types[i]; return T.types[T.types.length - 1]; }
  function j(a) { return a.join('、'); }
  function je(a) { return a.join(', '); }

  function analyzeMoves(text) {
    var t = String(text || ''), out = [];
    MOVES.forEach(function (m) {
      var g = t.match(new RegExp(m.re.source, 'gi'));
      if (g) out.push({ k: m.k, n: g.length });
    });
    // "固定机位"与其它运镜互斥，不算运动；
    // 计数按"运镜种类"而非命中次数——同一段里出现两次"轨道"仍是一次运镜。
    var moving = out.filter(function (o) { return o.k !== '固定'; });
    return { all: out, moving: moving, count: moving.length, verbs: moving.map(function (o) { return o.k; }) };
  }

  function planShots(intake) {
    var dur = intake.duration || 5, shots = [];
    if (dur <= 10) { shots.push({ i: 1, start: 0, end: dur }); return shots; }
    var chunk = 5, t = 0, i = 1;
    while (t < dur) { var e = Math.min(t + chunk, dur); shots.push({ i: i++, start: t, end: e }); t = e; }
    return shots;
  }

  /* ── 诊断：把"隐形的坑"显形 ───────────────────────────────────── */
  function diagnose(intake) {
    var d = [], dur = intake.duration || 5, moves = analyzeMoves(intake.idea || '');
    var hasDlg = intake.dialogue === true || intake.dialogue === '有';
    var scenes = arr(intake.scenes);

    if (!intake.idea) d.push({ level: 'error', code: 'E01', msg: '想法为空', fix: '至少给一句主体描述' });

    if (moves.count >= 3) d.push({
      level: 'error', code: 'E02',
      msg: '运镜过载：单镜出现 ' + moves.count + ' 段运镜（' + moves.verbs.join('/') + '）',
      fix: '单镜只留 1 段主运镜。实测同类提示词曾等待 903 秒后超时失败（cgt-20261030173015-jmfkk）。用 simplify() 自动降级。'
    });
    else if (moves.count === 2 && dur <= 5) d.push({ level: 'warn', code: 'W01', msg: '5 秒内 2 段运镜，易糊', fix: '保留主运镜，另一段改"轻微呼吸感"' });

    if (hasDlg && dur < 4) d.push({ level: 'warn', code: 'W02', msg: '口播镜头 ' + dur + 's 太短，口型对不上', fix: '加时长到 ≥4s，或改"画外旁白"' });
    if (hasDlg && !arr(intake.lines).length) d.push({ level: 'error', code: 'E03', msg: '开了对话却没有台词', fix: '写一句台词，或改回无对话/画外音' });
    if (hasDlg && arr(intake.languages).length >= 3) d.push({ level: 'warn', code: 'W03', msg: '一句台词三种语言必串', fix: '正文锁一种主语言，其它语言走字幕分版' });

    if (scenes.length >= 3 && dur <= 6) d.push({ level: 'warn', code: 'W04', msg: scenes.length + ' 个场景塞进 ' + dur + ' 秒', fix: '砍到 2 个场景，或用多镜分开生成' });
    if (scenes.length >= 2 && !has(intake.transition, '自然长镜头') && dur <= 5) d.push({ level: 'warn', code: 'W05', msg: '多场景 + 短时长，转场没地方放', fix: '改"自然长镜头"或拆镜' });

    if (intake.type === 'product' && intake.imageMode !== '有图' && !intake.charDetail) d.push({ level: 'warn', code: 'W06', msg: '产品片既无参考图也无造型描述', fix: '补配色/材质/标签/包装，否则产品必漂' });

    if (dur > 10) d.push({ level: 'info', code: 'I01', msg: dur + 's 超过单次出片上限', fix: '已自动拆为 ' + planShots(intake).length + ' 个镜头（各 ≤5s），生成后拼接' });

    if (has(intake.music, '科技电子') && has(intake.negatives, '机械 / 电子合成音'))
      d.push({ level: 'warn', code: 'W07', msg: '「科技电子」配乐与「禁机械合成音」互斥', fix: '配乐保留，负向只禁人声' });
    if (intake.paperlike || (intake.type === 'paper' && has(intake.negatives, '人物动作僵硬')))
      d.push({ level: 'warn', code: 'W08', msg: '定格动画本就逐帧僵硬', fix: '剔除「人物动作僵硬」负向' });
    if (intake.type === 'retro' && (has(intake.negatives, '镜头剧烈晃动 / 抖动') || has(intake.negatives, '画面畸变 / 人体变形')))
      d.push({ level: 'warn', code: 'W09', msg: '复古 DV 的年代感正来自抖动与畸变', fix: '剔除这两条负向' });

    if (has(intake.perform === undefined ? [] : [], '')) { /* noop */ }
    if (intake.expressionSafe === '允许夸张' && intake.allowWeird !== true)
      d.push({ level: 'info', code: 'I02', msg: '表情放开后恐怖谷风险上升', fix: '保留"避免怪异"为软约束，或改回自然' });

    if (arr(intake.negatives).length > 10) d.push({ level: 'warn', code: 'W10', msg: '负向 ' + arr(intake.negatives).length + ' 条，超过 10 条会稀释主体', fix: '删掉泛泛而谈的项' });

    return d;
  }

  /* ── 简化：把多运镜压到 ≤2 ──────────────────────────────────── */
  function simplify(text, maxMoves) {
    maxMoves = maxMoves || 2;
    var parts = String(text || '').split(/(?<=[，。；])/);
    var kept = [], dropped = [], seen = 0, mv = MOVES.filter(function (m) { return m.k !== '固定'; });
    parts.forEach(function (p) {
      var hits = mv.filter(function (m) { return m.re.test(p); });
      if (!hits.length) { kept.push(p); return; }
      if (seen < maxMoves) { kept.push(p); seen++; } else dropped.push(p.trim());
    });
    var out = kept.join('');
    if (!out.trim()) out = text;
    return { text: out, dropped: dropped, movesBefore: analyzeMoves(text).count, movesAfter: analyzeMoves(out).count };
  }

  /* ══════════════════════════════════════════════════════════════
     技能库（全中文）
     每一项都是一条可执行的中文描写：景别 / 运镜 / 光影 / 色彩 / 材质
     / 表演 / 场景 / 声音 / 转场。用户选中哪一项，就展开哪一条。
     ══════════════════════════════════════════════════════════════ */
  var SK = {};

  SK.cam = {
    '缓慢推近特写': {
      t: '匀速推近',
      spec: '机位沿光轴匀速向前推进，推进速率约每秒 4%–6% 画面占比，起幅保留主体完整轮廓与台面陈设，落幅让标签与材质纹理占满画面三分之二。全程焦点锁定主体正面，焦平面不漂移，透视压缩自然，背景随推进缓慢变虚。',
      ban: '禁止手持抖动、禁止忽快忽慢、禁止中途反向。'
    },
    '环绕运镜': {
      t: '360° 环绕',
      spec: '以主体为圆心、半径约 1.2 米做 360° 匀速环绕，主体始终压在画面中心安全区，背景陈设随视角连续滑动形成视差。产品高光沿轮廓滚动，转到正面时自动获得一次完整的材质展示。',
      ban: '禁止忽快忽慢、禁止半径变化、禁止环绕中俯仰乱晃。'
    },
    '手持跟拍': {
      t: '手持跟拍',
      spec: '半身跟随，摄影机与主体保持约 1.5 米距离同步移动，允许 ±2° 的自然呼吸感晃动与轻微对焦呼吸，画面带真实临场感与轻微不完美。主体始终位于画面中心偏上，背景以中等速度后退。',
      ban: '禁止剧烈抖动、禁止跑焦、禁止无意义甩动。'
    },
    '宏大航拍感': {
      t: '高位横移',
      spec: '机位升至主体上方约 45° 俯角，以缓慢匀速水平横移，地平线保持水平，画面呈大景深。主体压在下三分之一，环境层次由近及远依次铺开。',
      ban: '禁止快速推拉、禁止大角度翻滚、禁止地平线倾斜。'
    },
    '多镜头快切': {
      t: '多机位快切',
      spec: '拆成 3–5 个机位，每镜停留 1.5–2 秒，景别按全景→中景→特写递进，剪辑点落在动作发力瞬间。前后镜共用同一空间轴线与同一光线方向，靠动作匹配完成衔接。',
      ban: '禁止越轴、禁止跳切、禁止同景别连切。'
    },
    '静止固定机位': {
      t: '固定机位',
      spec: '三脚架锁死，机位与焦段全程不变，零抖动。完全靠主体动作、光影移动与材质反光推动画面，单镜停留足够长，让观众把细节看清。',
      ban: '禁止任何推拉摇移、禁止焦点变化、禁止空镜过长。'
    }
  };

  SK.look = {
    '自然光通透': '主光来自侧向大窗，色温约 5600 开尔文，光比控制在 1:2，阴影过渡柔和，暗部保留纹理不死黑，空气中有极淡的体积光。',
    '柔和暖光': '主光为 3200–3800 开尔文 的大面积柔光，光源面积大于主体，阴影边缘完全柔化、无硬边，整体包裹感强。',
    '逆光轮廓光': '主光置于主体侧后方，形成 1–1.5 档过曝的轮廓高光，沿边缘勾出亮线，正面用反光板补 1 档，主体与背景彻底分离。',
    '微景深虚化': '等效 50毫米、光圈 1.8–2.0 的大光圈，焦点落在主体正面，焦外过渡奶油般柔滑、无双线，前后景拉开纵深，背景高光化作柔和光斑。',
    '干净明亮': '高调布光，白场干净无偏色，阴影很浅但保留层次，画面无杂色、无脏灰，呼吸感强。',
    '胶片颗粒感': '高光柔和滚降不刺眼，暗部略带青色，全画面覆一层细腻胶片颗粒，边缘轻微失光，模拟 35毫米 胶片的化学反应。'
  };

  SK.style = {
    '极简高级': '大面积留白，主体占比不超过画面三分之一，配色克制到两到三色，构图靠几何线条支撑，质感靠材质本身而非装饰。',
    '电影写实': '35毫米 电影镜头语言，青橙分离调色，高光滚降、暗部提亮，皮肤与材质保留真实纹理与微小瑕疵，不做塑料磨皮。',
    '3D 皮克斯动画': '造型圆润，材质带柔和次表面散射，全局光照干净，色彩高饱和但不刺眼，表情夸张而结构准确。',
    '剪纸 / 纸艺': '纸张纤维清晰可见，层叠产生真实投影，边缘是手工裁剪的轻微不规则，色块之间靠纸张厚度制造纵深。',
    '水彩插画': '湿画法晕染，边缘自然渗色，纸纹可见，颜色透明叠加，留白处即高光。',
    '2D 动漫': '平涂上色，描边干净，高光为赛璐璐式硬边色块，背景简化但透视准确。',
    '赛博朋克': '品红与青蓝霓虹作主光源，湿地面形成镜面反射，高对比、强逆光，空气中带雾气，暗部保留蓝紫调。',
    '粘土定格': '表面有指纹与捏压痕迹，布景是微缩模型，每帧有极轻微位移抖动，光线来自小型片场点光源。'
  };

  SK.scene = {
    '高端影棚': '无缝背景纸或纯黑绒布，顶部大柔光箱加左右双灯勾边，地面有极淡的倒影。',
    '家居客厅': '原木地板、亚麻沙发、纱帘透进来的散射光，茶几上散落日常小物，画面有生活痕迹。',
    '阳台 / 庭院': '清晨侧逆光穿过栏杆形成条状光影，绿植叶片透光，墙面有水磨石或旧砖肌理。',
    '都市街头': '玻璃幕墙反射的冷调环境光，行人虚化，路面有轻微反光，背景霓虹与车灯形成散景。',
    '办公室': '大面积落地窗侧光，桌面金属与屏幕冷光，背景工位虚化成层次。',
    '浴室 / 洗漱台': '纯白岩板台面、哑光瓷砖墙、镜前灯自上而下打亮主体，水汽在光柱里可见，金属龙头与玻璃器皿形成冷调反光。',
    '户外自然': '自然光为唯一光源，树叶缝隙漏下的斑驳光影，空气中带薄雾与飞尘。',
    '旅行 / 度假': '强日照与硬阴影，远处天空通透，画面有暖调与饱和的色彩。',
    '厨房 / 餐厅': '暖色吊灯作主光，木质台面与陶瓷器皿，蒸汽与油光在光下可见。',
    '卧室 / 梳妆台': '床边纱帘漫射的柔光，木质与布艺材质，桌面有香氛、首饰等小物。',
    '美容院 / 理发店': '镜前环形灯形成正面均匀光，金属器械与玻璃瓶身反光锐利。',
    '商超 / 货架': '顶部灯管形成顶光，货架灯条侧向补光，背景有规则的产品阵列。',
    '咖啡馆 / 甜品店': '暖色台灯与窗光混合，木质桌面、陶瓷杯、拉花特写。',
    '健身房 / 运动区': '顶光与镜面反射，金属器械冷硬，汗液与皮肤有高光。',
    '海边 / 泳池': '强日照与水面波光，水面折光投射到主体上，色彩通透。',
    '酒店 / 客房': '暖色床头灯加窗帘漫射光，丝绒与棉麻材质，空间安静整洁。',
    '车内 / 驾驶座': '车窗外的流动环境光，仪表盘微光，玻璃上有反光与外界映像。',
    '天台 / 屋顶花园': '开阔天空作背景，黄昏侧光，风带动衣物与植物。',
    '夜市 / 霓虹街': '多重霓虹光源互相干扰，油烟与蒸汽让光线变软，地面湿反射。',
    '森林 / 山野': '树冠过滤的绿色环境光，体积光穿过雾层，苔藓与岩石有湿润质感。',
    '公园 / 草地': '午后自然光，草地纹理与树影，远处虚化的人与建筑。',
    '乡间 / 田野': '大面积天空与低地平线，作物随风摆动，土路有车辙痕迹。',
    '老街 / 古镇': '青石板反光、木质门帘、檐下红灯笼的暖光，墙面有斑驳水渍。',
    '山间民宿': '木结构与石材，大窗框住山景，室内暖光与室外冷光形成对比。',
    '湖畔 / 河岸': '水面镜面反射天空，波纹细碎，岸边砂石与芦苇。',
    '海边公路 / 自驾': '公路延伸线引导视线，海面高光，车窗外景色快速后退。',
    '露营地 / 篝火': '篝火作唯一暖光源，火星升腾，帐篷布料透出内部灯光。',
    '花田 / 山坡': '大面积色块铺满画面，前景虚化的花枝，逆光让花瓣透亮。',
    '旧书店 / 唱片店': '书架构成纵深，斜射进来的灰尘光束，纸张与封套有年代感。',
    '复古旅馆 / 老房子': '木质护墙板、旧地毯、黄铜灯具的暖光，画面偏暖偏灰。',
    '市集 / 路边摊': '悬挂灯泡的杂色光，蒸汽与人群，桌面有食物与铜器反光。',
    '便利店 / 深夜': '冷白灯管形成高调光，玻璃门反射街景，货架排列整齐。',
    '车站 / 机场': '大面积玻璃幕墙与指示灯光，人流虚化，地面抛光反光。',
    '雨夜 / 雨后街道': '湿路面镜面反射霓虹，雨滴在光下可见，伞面与水面有高光。',
    '校园 / 操场': '开阔天空与跑道线条，午后侧光，远处树影与人影。',
    '游乐场 / 旋转木马': '彩色灯泡串成光点，旋转产生拖影，氛围梦幻。',
    '沙漠公路': '强反光的热浪与沙粒，极简构图，公路延伸至地平线。',
    '雪山 / 冬季': '大面积白色与蓝色阴影，雪面反射天空，呼吸产生白雾。',
    '地下通道 / 天桥': '顶部条形灯形成规律光带，墙面涂鸦与瓷砖，空间有回声感。',
    '天台夜景 / 城市远眺': '城市灯海作背景散景，人物或被摄体被远处光线勾边。'
  };

  SK.music = {
    '温暖钢琴': '一架近场拾音的钢琴，慢速，和弦铺底加零星单音，音量始终压在人声之下，结尾收在一个干净的长音上。',
    '史诗管弦': '低音弦乐固定音型铺底，铜管渐强推进，定音鼓在重拍给点，中段留白，末段全奏收束。',
    '欢快俏皮': '拨弦加马林巴的轻快点状旋律，带手拍节奏，速度偏快，情绪上扬，结尾干脆收住。',
    '科技电子': '滤波合成器琶音叠低频 Sub 与紧实底鼓，中段做一次滤波上行，尾音带数字质感。',
    '纯音效无音乐': '全片不使用任何配乐，只保留现场声与拟音，靠声音的疏密制造节奏。'
  };

  SK.transition = {
    '自然长镜头': '不切，一镜到底，靠机位移动与主体走位完成转换，转换点藏在遮挡或光线变化里。',
    '硬切明快': '直接切，不做过渡，节奏靠密集的剪辑点推进，每切一次换一个景别或视角。',
    '叠化柔和': '前一画面淡出的同时后一画面淡入，时长约 0.5–0.8 秒，用于时间流逝或情绪转折。',
    '甩镜 / 白闪': '用一次快速甩镜或一帧白闪遮住切换，制造冲击与眩晕感，切换后立即稳住构图。',
    '定格收尾': '最后一帧完全静止 0.5 秒，主体定格，作为收尾强调。'
  };

  SK.perform = {
    '自然生活化': '不做表演，像被随手拍到：动作有停顿、有犹豫，眼神不刻意看镜头，呼吸与微表情都在。',
    '轻喜剧 / 俏皮': '节奏轻快，带一点夸张的小动作与表情，反应比正常快半拍，情绪外放但不油腻。',
    '文艺克制': '情绪收着演，动作小而慢，眼神停留时间长，靠留白与呼吸传达情绪。',
    '高级质感': '体态挺拔，动作干净利落，手势少而准，表情自信克制，全程控制住多余的小动作。',
    '热闹欢乐': '多人互动，动作幅度大，笑声与肢体接触自然，画面充满能量与温度。'
  };

  SK.emotion = {
    '自然微笑': '嘴角轻提、眼睛微弯，笑意到眼睛',
    '轻松放松': '眉眼下垂、面部肌肉松弛，没有紧张感',
    '俏皮': '一侧嘴角上扬，眼神带一点挑逗',
    '惊讶': '眼睛睁大、眉毛抬起、嘴唇微张',
    '温柔有神': '目光柔和但聚焦，眼神有内容',
    '自信': '下巴微收，目光平视镜头，表情稳定'
  };

  SK.partner = {
    '闺蜜 / 朋友': '两人并排，互相看一眼再回到镜头，动作有来有回',
    '家人': '长辈与晚辈的自然互动，动作亲昵但不刻意',
    '独处': '全程单人，动作自洽，不与他人互动',
    '路人': '背景有虚化路人经过，主体不与其互动',
    '宠物': '宠物在画面内活动，主体与它有一次自然的互动'
  };

  SK.type = {
    product: '产品广告结构：钩子特写 → 产品亮相 → 细节巡礼 → 使用场景 → 卖点定格',
    story: '叙事短片结构：建立 → 触发 → 升级 → 转折 → 落点',
    brand: '品牌片结构：氛围空镜 → 品牌符号 → 理念场景 → 产品定格',
    ad: '极简广告结构：留白 → 主体出现 → 一处卖点 → 定格',
    game: '游戏开场结构：世界观铺垫 → 角色登场 → 动作高光 → 标题收尾',
    handdrawn: '手绘混搭结构：实拍场景 → 线条生长 → 形态变形 → 回到实拍',
    mv: 'MV 结构：卡节拍切镜 → 歌词排版 → 情绪堆叠 → 收束',
    collage: '拼贴结构：素材层叠 → 观点推进 → 拼贴拆解 → 结论定格',
    paper: '纸艺定格结构：平面搭建 → 逐帧动作 → 层叠纵深 → 收尾',
    explainer: '解说结构：提出问题 → 分解演示 → 对比结果 → 结论',
    vlog: 'Vlog 结构：随手开场 → 过程记录 → 主体互动 → 收尾',
    travel: '旅行片结构：地点交代 → 漫游过程 → 细节特写 → 情绪收尾',
    ugc: '口播结构：钩子 → 痛点 → 产品植入 → 实测 → 行动号召',
    retro: '复古录像结构：开机噪点 → 家庭场景 → 自动对焦搜索 → 结束',
    doc: '纪实结构：环境交代 → 观察跟随 → 关键瞬间 → 留白收尾',
    fashion: '时尚片结构：氛围 → 造型展示 → 细节 → 姿态定格',
    food: '美食片结构：食材特写 → 制作动作 → 成品展示 → 入口瞬间',
    pet: '宠物片结构：萌点开场 → 行为过程 → 互动 → 收尾定格',
    drama: '剧情结构：铺垫 → 冲突 → 升级 → 反转 → 悬念',
    grid: '分镜转视频：逐格还原 → 镜间运动衔接 → 一致性锁定',
    other: '创意结构：钩子 → 展开 → 变化 → 收束'
  };

  SK.sound = {
    product: '干净可控的室内环境声，瓶盖旋转、玻璃接触、布料摩擦等材质声与手部动作严丝合缝，音量低于人声，无电流声与底噪。',
    food: '近距离的食物质感声：煎炸的滋滋声、倾倒的液体声、咬下的脆响，全部与画面对齐。',
    travel: '目标地点的环境声：远处车流、脚步声、风声与人声，层次清楚但不盖住人声。',
    ugc: '近场收录的人声，空间感小、干净无混响，环境声压到极低。',
    drama: '场景内的真实环境声与拟音，关键时刻做静音处理以突出情绪。',
    brand: '低频铺底的空间感，配合画面节奏做呼吸式的强弱变化。',
    other: '干净的房间底噪，动作声清晰可辨，无突然的音量跳变。'
  };

  function skPick(map, key) { return map && map[key] ? map[key] : null; }
  function skText(map, key) {
    var v = skPick(map, key);
    if (!v) return '';
    return typeof v === 'string' ? v : (v.spec || '');
  }

  /* 技能命中：返回用户每个选择对应的技能条目，供界面展示 */
  function skillHits(intake) {
    var hits = [], i = normalize(intake);
    var c = skPick(SK.cam, i.cam);
    if (c) hits.push({ g: '运镜', n: i.cam, d: c.spec });
    arr(i.look).forEach(function (l) { if (SK.look[l]) hits.push({ g: '光影', n: l, d: SK.look[l] }); });
    if (SK.style[i.style]) hits.push({ g: '风格', n: i.style, d: SK.style[i.style] });
    arr(i.scenes).forEach(function (s) { if (SK.scene[s]) hits.push({ g: '场景', n: s, d: SK.scene[s] }); });
    if (SK.music[i.music]) hits.push({ g: '配乐', n: i.music, d: SK.music[i.music] });
    if (SK.transition[i.transition]) hits.push({ g: '转场', n: i.transition, d: SK.transition[i.transition] });
    if (SK.perform[i.perform]) hits.push({ g: '表演', n: i.perform, d: SK.perform[i.perform] });
    if (SK.type[i.type]) hits.push({ g: '结构', n: typeOf(i.type).cn, d: SK.type[i.type] });
    return hits;
  }

  function negList(intake) {
    var base = T.negHard.slice(), extra = arr(intake.negatives).filter(function (x) { return T.negHard.indexOf(x) < 0; });
    return uniq(base.concat(extra));
  }

  function soundscape(intake) {
    return SK.sound[intake.type] || SK.sound.other;
  }

  /* ── 公共描写块 ─────────────────────────────────────────────── */
  function sceneBlock(intake) {
    var sc = arr(intake.scenes);
    if (!sc.length) return '场景按类型自动匹配，光线与陈设保持统一。';
    return sc.map(function (s) {
      return '「' + s + '」' + (SK.scene[s] || '环境细节自然，光源方向明确。');
    }).join('　');
  }

  function lookBlock(intake) {
    var lk = arr(intake.look);
    if (!lk.length) return '主光加柔光补光，光比自然，阴影通透，光源方向明确且前后镜一致。';
    return lk.map(function (l) { return SK.look[l] || ''; }).filter(Boolean).join(' ');
  }

  function gradeBlock(intake) {
    return SK.style[intake.style] || '影调统一，色彩克制，高光不溢出、暗部不死黑。';
  }

  function performBlock(intake) {
    var p = [];
    if (SK.perform[intake.perform]) p.push(SK.perform[intake.perform]);
    var emo = arr(intake.emotion).map(function (e) { return SK.emotion[e]; }).filter(Boolean);
    if (emo.length) p.push('表情：' + emo.join('；') + '。');
    if (SK.partner[intake.partner]) p.push('互动：' + SK.partner[intake.partner] + '。');
    return p.join(' ');
  }

  function shotList(intake, dur) {
    var shots = planShots(intake), out = [];
    shots.forEach(function (s) {
      var span = Math.max(1, s.end - s.start);
      var beats = [];
      var n = span <= 5 ? 3 : 4;
      var step = span / n;
      var pool = ['起幅：主体进入画面，动作预备，环境先交代半秒', '发力：核心动作完成，材质与细节全部露出', '展示：主体转向或抬升，卖点正对镜头', '收势：动作停住，画面稳住收尾'];
      for (var i = 0; i < n; i++) {
        var a = (i * step).toFixed(1).replace('.0', '');
        var b = ((i + 1) * step).toFixed(1).replace('.0', '');
        beats.push(a + '–' + b + ' 秒' + pool[i % pool.length]);
      }
      out.push('镜头 ' + s.i + '（' + s.start + '–' + s.end + ' 秒）：' + beats.join('；') + '。');
    });
    return out.join('\n');
  }

  /* ── 六段专业扩写：让提示词从"能看"变成"能拍" ─────────────── */
  var FOCAL = { '缓慢推近特写': 50, '环绕运镜': 50, '手持跟拍': 35, '宏大航拍感': 24, '多镜头快切': 35, '静止固定机位': 85 };
  var APER = { '微景深虚化': '1.8', '逆光轮廓光': '2.0', '柔和暖光': '2.8', '自然光通透': '2.8', '胶片颗粒感': '2.8', '干净明亮': '4.0' };

  /* 已安装的技能包优先生效；没有则退回内置六段 */
  function packSections(intake) {
    if (typeof SKILL_PACKS !== "undefined" && SKILL_PACKS && SKILL_PACKS.length) {
      return SKILL_PACKS.filter(function (p) { return p.on !== false; }).map(function (p) {
        try { return p.build(intake); } catch (e) { return ""; }
      }).filter(Boolean);
    }
    return deepSections(intake);
  }

  function deepSections(intake) {
    var dur = intake.duration || 5;
    var lk = arr(intake.look);
    var focal = FOCAL[intake.cam] || 50;
    var ap = '2.8';
    lk.forEach(function (l) { if (APER[l]) ap = APER[l]; });
    var keyK = has(lk, '柔和暖光') ? 3400 : has(lk, '胶片颗粒感') ? 4800 : 5600;
    var S = [];

    S.push('【摄影参数】全画幅等效机身，' + focal + ' 毫米定焦，光圈 ' + ap + '，快门 1/48 秒（180° 开口角），感光度 400，24 帧，'
      + (intake.ratio || '9:16') + ' 画幅，' + dur + ' 秒；码率不低于 40 兆比特每秒，10 位色深，不做降噪涂抹。');

    var key = has(lk, '逆光轮廓光') ? '主光置于主体侧后方 135°，距 2 米，硬光加蜂窝格栅'
      : has(lk, '柔和暖光') ? '主光为 1.2 米柔光罩，位于 45° 侧上方，距主体 1.8 米，全面漫射'
        : has(lk, '自然光通透') ? '主光来自侧向大窗，相当于 6×4 米柔光面，距主体 2.5 米'
          : '主光为顶侧 45° 大柔光箱，距主体 2 米';
    S.push('【光位与光比】' + key + '；正面用白色反光板补 1 档，光比 1:2；轮廓光从背面 160° 打 1–1.5 档过曝勾边；'
      + '背景单独一层压暗半档，色温 ' + keyK + ' 开尔文，主体与背景亮度差拉开 2 档以上。');

    S.push('【材质与反射】按真实物理特性处理：金属有方向性拉丝反射与锐利高光，玻璃与液体有折射和内部散射，'
      + '哑光面只有漫反射与大范围柔和过渡；所有高光有形状、边缘有厚度，接触面有真实投影与轻微环境光遮蔽。');

    var cm = SK.cam[intake.cam];
    S.push('【运动曲线】' + (cm ? cm.t + '——' : '') + '起幅 0–0.5 秒缓入，中段匀速，落幅最后 0.5 秒缓出，加速度全程不突变；'
      + '抖动幅度小于 0.3°，焦点呼吸小于 2%，任何时刻不出现果冻效应与卷帘畸变。');

    S.push('【声音三层】环境层铺底约 -18 分贝，交代空间；拟音层与每一个动作逐帧对齐，约 -12 分贝，让材质可听；'
      + '音乐层压在 -22 分贝以下，人声出现时自动下潜 3分贝；整体响度控制在 -14（广播标准），真峰值不超过 -1 分贝。');

    var grade = (SK.style[intake.style] || '影调统一、高光滚降自然、暗部保留细节').replace(/。$/,'');
    S.push('【后期与交付】按「' + (intake.style || '电影写实') + '」调色：' + grade
      + '；对比做轻微柔和曲线，颗粒与锐化克制，不做过度磨皮；输出常规压缩格式，24 帧，字幕单独交付成文件，不烧录进画面。');

    return S;
  }
  /* ── 编译：MiniMax H3（三字段，全中文正文） ─────────────────── */
  function buildH3(intake) {
    var ty = typeOf(intake.type), dur = intake.duration || 5;
    var sc = arr(intake.scenes), lg = arr(intake.languages);
    var idea = (intake.idea || '').replace(/\s+/g, ' ').trim();
    var cam = skPick(SK.cam, intake.cam);
    var neg = negList(intake);
    var L = [];

    var zh = intake.h3Zh !== false;   // 默认纯中文结构
    var F = zh
      ? { pic: '参考图', shot: '镜头 1', body: '【画面描述】', snd: '【环境声】', mus: '【配乐】' }
      : { pic: '<Picture 1>', shot: '[Shot 1]', body: 'integrated_multimodal_description:', snd: 'overall_soundscape:', mus: 'non_diegetic_music:' };

    if (intake.imageMode === '有图') {
      L.push(zh
        ? '目标视频从 0.00 秒起，以第一张参考图为唯一依据（对应镜头 1），主体的造型、比例、配色与材质不得自由发挥。'
        : 'For the target video, at 0.00 seconds into the target video, <Picture 1> (from [Shot 1]) is fully referenced.');
      L.push('');
    }

    L.push(F.body);
    L.push('【片种与规格】' + ty.style + '；时长 ' + dur + ' 秒；' + (intake.ratio || '9:16') + ' 画幅；' + planShots(intake).length + ' 个连续镜头；帧率稳定，无卡顿与掉帧。');
    L.push('【结构】' + (SK.type[intake.type] || SK.type.other) + '。');
    L.push('【主体与动作】' + idea + '。主体是画面唯一视觉中心，动作有明确的起势、发力、收势三段，不是摆拍式静止。');
    L.push('【场景】' + sceneBlock(intake) + (sc.length > 1 ? ' 镜头之间自然转场，空间关系与光线方向保持连续。' : ''));

    if (cam) {
      L.push('【运镜执行】' + cam.t + '：' + cam.spec);
      L.push('【运镜禁忌】' + cam.ban);
    } else {
      L.push('【运镜执行】单一稳定机位，缓慢匀速，全程无抖动，运镜服从主体动作。');
    }

    L.push('【光影方案】' + lookBlock(intake));
    L.push('【色彩与影调】' + gradeBlock(intake));
    L.push('【材质与质感】主体表面保留真实微观纹理：高光有形状、边缘有厚度、缝隙有阴影；不出现塑料感、不糊、不糊成一团。');
    L.push('【构图】主体位于画面视觉中心或三分交点，前景有虚化元素做框，背景保留可辨识的环境层次，画面四边留出安全区。');

    var perf = performBlock(intake);
    if (perf) L.push('【表演与情绪】' + perf);

    if (intake.dialogue) {
      var line = arr(intake.lines).join(' ') || '（台词待补）';
      var q = arr(intake.speechQuality).join('、') || '吐字清晰、口型与声音完全同步';
      L.push('【人物语言】画中人开口说话，语言为' + (lg.length ? lg[0] : '中文') + '，台词：「' + line + '」。要求：' + q + '；口型与发音逐字对齐，下颌、面颊与舌位有真实运动，不是简单的张嘴动画。');
    } else {
      L.push('【人物语言】全片无台词、无旁白、无口型，人物不做说话动作。');
    }

    if (intake.transition) L.push('【转场】' + (SK.transition[intake.transition] || intake.transition));

    L.push('【一致性约束】主体的造型、配色、材质、标签、包装与文字内容，从首帧到末帧保持像素级一致；光线方向、色温与景深在镜头之间不跳变。');
    L.push('【画面文字】如需出现品牌名或卖点文字，必须是清晰规整的中文，笔画完整、不扭曲、不乱码、不出现多余字符。');
    packSections(intake).forEach(function (s) { L.push(s); });
    L.push('');
    L.push(shotList(intake, dur));
    L.push('');
    L.push(F.snd + soundscape(intake) + (intake.dialogue ? '人声近场收录，空间感小、干净无混响。' : ''));
    L.push('');
    L.push(F.mus + (SK.music[intake.music] || '克制的配乐，音量压在人声之下，随画面节奏做轻微起伏。'));
    L.push('');
    L.push('避免：' + j(neg) + '。');

    return { platform: 'MiniMax H3', body: L.join('\n'), negatives: neg };
  }

  /* ── 编译：可灵（分段，全中文） ─────────────────────────────── */
  function buildKling(intake) {
    var ty = typeOf(intake.type), dur = intake.duration || 5, lg = arr(intake.languages);
    var cam = skPick(SK.cam, intake.cam);
    var L = [];

    L.push('【画面总述】' + ty.style + '，' + (intake.ratio || '9:16') + ' 画幅，时长 ' + dur + ' 秒。' + (intake.idea || ''));
    L.push('【结构】' + (SK.type[intake.type] || SK.type.other) + '。');
    L.push('【首帧】' + (intake.imageMode === '有图'
      ? '以上传的参考图作为首帧，锁定产品造型、配色、材质、标签与包装，全程不漂移、不换色、不变形。'
      : '无首帧参考，按文字描述直接生成，主体造型在第一帧即确定并保持稳定。'));
    L.push('【场景】' + sceneBlock(intake));
    L.push('【景别与构图】起幅交代环境与主体关系，落幅收紧到细节；主体压在画面视觉中心或三分交点，四边留安全区，前景有虚化层次。');
    L.push('【运镜】' + (cam ? cam.t + '：' + cam.spec : '单一稳定运镜，缓慢匀速，全程无抖动。'));
    if (cam) L.push('【运镜禁忌】' + cam.ban);
    L.push('【光影】' + lookBlock(intake));
    L.push('【色彩与影调】' + gradeBlock(intake));
    L.push('【材质细节】表面保留真实纹理与高光形状，缝隙有阴影，不做过度磨皮与塑料化处理。');

    var perf = performBlock(intake);
    if (perf) L.push('【表演与情绪】' + perf);

    L.push('【动作时间轴】' + shotList(intake, dur).replace(/镜头 \d+（[^）]*）：/g, '').replace(/\n/g, ' '));

    if (intake.dialogue) {
      L.push('【台词】' + (arr(intake.lines).join(' / ') || '（待补）') + '；语言：' + (lg.length ? lg[0] : '中文') + '；口型与声音严格同步，语气自然不生硬。');
    } else {
      L.push('【台词】无台词、无旁白、无口型。');
    }

    L.push('【声音设计】' + soundscape(intake));
    L.push('【配乐】' + (SK.music[intake.music] || '低调铺底，不抢画面。'));
    if (intake.transition) L.push('【转场】' + (SK.transition[intake.transition] || intake.transition));
    var dp = packSections(intake);
    dp.slice(0, 3).forEach(function (s) { L.push(s); });
    L.push('【负向提示词】' + negList(intake).join('，'));

    return { platform: '可灵 Kling', body: L.join('\n'), negatives: negList(intake) };
  }

  /* ── 编译：豆包 / Seedance（段落 + 时间轴，全中文） ──────────── */
  function buildDoubao(intake) {
    var ty = typeOf(intake.type), dur = intake.duration || 5, lg = arr(intake.languages);
    var cam = skPick(SK.cam, intake.cam);
    var L = [];

    L.push('【主体】' + (intake.idea || '') + '。主体是画面唯一视觉中心，动作分起势、发力、收势三段。');
    L.push('【片种】' + ty.style + '；' + (intake.ratio || '9:16') + ' 画幅；' + dur + ' 秒；结构：' + (SK.type[intake.type] || SK.type.other) + '。');
    L.push('【场景】' + sceneBlock(intake));
    L.push('【镜头】' + (cam ? cam.t + '：' + cam.spec : '单一稳定机位，缓慢匀速。'));
    L.push('【光影】' + lookBlock(intake));
    L.push('【色彩】' + gradeBlock(intake));
    L.push('【材质】真实纹理，高光有形、缝隙有影，不做塑料磨皮。');

    var perf = performBlock(intake);
    if (perf) L.push('【表演】' + perf);

    L.push('【时间轴】' + shotList(intake, dur).replace(/镜头 \d+（[^）]*）：/g, '').replace(/\n/g, ' '));
    L.push(intake.dialogue
      ? '【口播】' + (arr(intake.lines).join(' / ') || '（待补）') + '（' + (lg.length ? lg[0] : '中文') + '）；口型同步，语气自然。'
      : '【口播】无口播、无口型，全片纯画面加声音设计。');
    L.push('【声音】' + soundscape(intake) + '配乐：' + (SK.music[intake.music] || '低调铺底。'));
    L.push(packSections(intake)[0] || "");
    L.push('【避免】' + negList(intake).join('、') + '。');

    return { platform: '豆包 Seedance', body: L.join('\n'), negatives: negList(intake) };
  }


  /* ── 主入口 ─────────────────────────────────────────────────── */
  function normalize(intake) {
    var o = {}, src = intake || {};
    Object.keys(src).forEach(function (k) { o[k] = src[k]; });
    o.duration = Number(o.duration) || 5;
    o.ratio = o.ratio || '9:16';
    o.type = o.type || 'product';
    o.dialogue = o.dialogue === true || o.dialogue === '有' || o.dialogue === '有对话';
    o.languages = arr(o.languages); o.scenes = arr(o.scenes); o.look = arr(o.look);
    o.lines = arr(o.lines); o.negatives = arr(o.negatives);
    return o;
  }

  /* 用户没选时，按片种补一套默认技能，保证输出始终是"大块"而不是空壳 */
  var DEF = {
    product: { cam: '缓慢推近特写', style: '极简高级', look: ['柔和暖光', '微景深虚化'], music: '温暖钢琴' },
    ad: { cam: '静止固定机位', style: '极简高级', look: ['干净明亮', '微景深虚化'], music: '温暖钢琴' },
    brand: { cam: '宏大航拍感', style: '电影写实', look: ['自然光通透', '逆光轮廓光'], music: '史诗管弦' },
    story: { cam: '多镜头快切', style: '电影写实', look: ['逆光轮廓光', '胶片颗粒感'], music: '史诗管弦' },
    drama: { cam: '多镜头快切', style: '电影写实', look: ['逆光轮廓光', '胶片颗粒感'], music: '史诗管弦' },
    ugc: { cam: '手持跟拍', style: '电影写实', look: ['自然光通透'], music: '纯音效无音乐' },
    vlog: { cam: '手持跟拍', style: '电影写实', look: ['自然光通透', '胶片颗粒感'], music: '纯音效无音乐' },
    travel: { cam: '手持跟拍', style: '电影写实', look: ['自然光通透', '胶片颗粒感'], music: '温暖钢琴' },
    food: { cam: '静止固定机位', style: '电影写实', look: ['柔和暖光', '微景深虚化'], music: '纯音效无音乐' },
    fashion: { cam: '环绕运镜', style: '电影写实', look: ['逆光轮廓光', '胶片颗粒感'], music: '科技电子' },
    game: { cam: '多镜头快切', style: '赛博朋克', look: ['逆光轮廓光'], music: '科技电子' },
    mv: { cam: '多镜头快切', style: '赛博朋克', look: ['逆光轮廓光', '胶片颗粒感'], music: '欢快俏皮' },
    paper: { cam: '静止固定机位', style: '剪纸 / 纸艺', look: ['干净明亮'], music: '欢快俏皮' },
    collage: { cam: '静止固定机位', style: '剪纸 / 纸艺', look: ['干净明亮'], music: '欢快俏皮' },
    handdrawn: { cam: '静止固定机位', style: '水彩插画', look: ['干净明亮'], music: '温暖钢琴' },
    retro: { cam: '手持跟拍', style: '电影写实', look: ['胶片颗粒感', '柔和暖光'], music: '纯音效无音乐' },
    doc: { cam: '手持跟拍', style: '电影写实', look: ['自然光通透'], music: '纯音效无音乐' },
    explainer: { cam: '缓慢推近特写', style: '极简高级', look: ['干净明亮'], music: '温暖钢琴' },
    pet: { cam: '手持跟拍', style: '电影写实', look: ['自然光通透', '柔和暖光'], music: '欢快俏皮' },
    grid: { cam: '静止固定机位', style: '电影写实', look: ['自然光通透'], music: '温暖钢琴' },
    other: { cam: '缓慢推近特写', style: '电影写实', look: ['自然光通透'], music: '温暖钢琴' }
  };

  function withDefaults(i) {
    var d = DEF[i.type] || DEF.other, auto = [];
    if (!i.cam && d.cam) { i.cam = d.cam; auto.push('运镜'); }
    if (!i.style && d.style) { i.style = d.style; auto.push('风格'); }
    if (!arr(i.look).length && d.look) { i.look = d.look.slice(); auto.push('光影'); }
    if (!i.music && d.music) { i.music = d.music; auto.push('配乐'); }
    if (!i.transition) { i.transition = (i.type === 'drama' || i.type === 'story') ? '硬切明快' : i.type === 'travel' ? '自然长镜头' : '自然长镜头'; auto.push('转场'); }
    if (!i.perform) { i.perform = (i.type === 'ugc' || i.type === 'vlog') ? '自然生活化' : i.type === 'brand' ? '高级质感' : '自然生活化'; auto.push('表演'); }
    if (!arr(i.emotion).length) { i.emotion = (i.type === 'product' || i.type === 'ad' || i.type === 'brand') ? ['自信'] : ['自然微笑']; auto.push('表情'); }
    if (!i.partner) { i.partner = (i.type === 'ugc' || i.type === 'vlog') ? '独处' : (i.type === 'drama' ? '家人' : '独处'); auto.push('互动'); }
    if (!i.cast) { i.cast = '中国人'; auto.push('人群'); }
    if (!arr(i.languages).length) { i.languages = ['中文']; auto.push('语言'); }
    if (i.dialogue && !i.speech) { i.speech = '画中人开口说话'; auto.push('说话方式'); }
    i._auto = auto;
    return i;
  }

  function compile(intake) {
    var i = withDefaults(normalize(intake));
    var d = diagnose(i);
    var out = { version: VERSION, intake: i, diagnostics: d };
    out.h3 = buildH3(i);
    out.kling = buildKling(i);
    out.doubao = buildDoubao(i);
    out.meta = {
      shots: planShots(i).length,
      moves: analyzeMoves(i.idea).count,
      errors: d.filter(function (x) { return x.level === 'error'; }).length,
      warns: d.filter(function (x) { return x.level === 'warn'; }).length
    };
    return out;
  }

  /* 诊断一段"别人写的"提示词（用于复盘既有稿） */
  function diagnosePrompt(text) {
    var mv = analyzeMoves(text), d = [], len = String(text || '').length;
    if (mv.count >= 3) d.push({ level: 'error', code: 'E02', msg: '单镜 ' + mv.count + ' 段运镜（' + mv.verbs.join('/') + '）', fix: '拆镜，或只留一段主运镜' });
    if (len > 400) d.push({ level: 'warn', code: 'W11', msg: '提示词 ' + len + ' 字，单镜信息过载', fix: '删掉形容词堆叠，只留可执行量' });
    if (!/<Picture|首帧|参考图/.test(text)) d.push({ level: 'info', code: 'I03', msg: '没有首帧锚定', fix: '产品片建议挂参考图并写锚定句' });
    if (!/s\s*[:：]|秒|\d+\s*-\s*\d+/i.test(text)) d.push({ level: 'info', code: 'I04', msg: '没有时间轴', fix: '补 0-2s / 2-5s 的动作节拍' });
    if (!/Avoid|负向|避免|不要/.test(text)) d.push({ level: 'warn', code: 'W12', msg: '没有负向约束', fix: '至少补 7 条硬底线' });
    return { moves: mv, length: len, findings: d };
  }


  /* v19 时间轴分镜：给视频模型直接读的排版，产品细节必须进正文 */
  function v19Detail(intake) {
    var d = (intake.charDetail || '').trim();
    if (!d) return '';
    return d.replace(/^【产品图识别】[^\n]*\n?/m, '').replace(/^【产品识别】[^\n]*\n?/m, '').trim();
  }

  function v19Shots(intake) {
    var dur = intake.duration || 5;
    var shots = planShots(intake);
    var n = shots.length;
    var detail = v19Detail(intake);
    var cam = SK.cam[intake.cam] || null;
    var out = [];
    shots.forEach(function (s, i) {
      var span = Math.max(1, s.end - s.start);
      var beat = span <= 5 ? 3 : 4;
      var step = span / beat;
      var lines = [];
      var beats = [];
      for (var k = 0; k < beat; k++) {
        var a = (s.start + k * step).toFixed(1);
        var b = (s.start + (k + 1) * step).toFixed(1);
        beats.push(a + '–' + b + 's ' + ['起势：主体入画、环境先交代', '发力：核心动作完成、材质全露', '展示：主体转向或抬升、卖点正对镜头', '收势：动作停住、画面稳住'][k % 4]);
      }
      out.push('【镜头 ' + (i + 1) + '｜' + s.start.toFixed(1) + '–' + s.end.toFixed(1) + ' 秒】');
      out.push('画面：' + (intake.ideal || intake.idea || '') + '。' + (detail ? ('产品：' + detail + '。') : ''));
      out.push('镜头：' + (cam ? cam.t + '，' + cam.spec : '单一稳定运镜，匀速，无抖动。'));
      out.push('光线：' + (arr(intake.look).length ? arr(intake.look).map(function (l) { return SK.look[l] || ''; }).filter(Boolean).join(' ') : '自然主光加柔光补光，光比 1:2。'));
      out.push('动作节奏：' + beats.join('；') + '。');
      out.push('');
    });
    return out.join('\n');
  }

  function v19Head(intake) {
    var ty = typeOf(intake.type);
    return '【总设定】' + ty.style + '；' + (intake.ratio || '9:16') + ' 画幅；成片 ' + (intake.duration || 5) + ' 秒；共 ' + planShots(intake).length + ' 个镜头；'
      + (intake.style ? '视觉风格：' + intake.style + '；' : '')
      + (intake.cam ? '运镜：' + intake.cam + '；' : '')
      + (intake.dialogue ? '人物语言：' + (arr(intake.languages)[0] || '中文') + '；' : '无台词、无旁白、无口型。');
  }

  /* 覆盖三个 builder：时间轴在前、技术参数在后且压缩 */
  function buildH3(intake) {
    var dur = intake.duration || 5;
    var neg = negList(intake);
    var L = [];
    if (intake.imageMode === '有图') {
      L.push('目标视频从 0.00 秒起，以第一张参考图为唯一依据，主体的造型、比例、配色与材质不得自由发挥。');
      L.push('');
    }
    L.push('【画面描述】');
    L.push(v19Head(intake));
    L.push('');
    L.push(v19Shots(intake));
    if (intake.dialogue) {
      L.push('【台词】' + (arr(intake.lines).join(' ') || '待补') + '；口型与发音逐字对齐。');
      L.push('');
    }
    var dp = packSections(intake).slice(0, 3);
    if (dp.length) { L.push('【技术参数】'); dp.forEach(function (x) { L.push(x); }); L.push(''); }
    L.push('【一致性】主体的造型、配色、材质、标签与包装从首帧到末帧保持一致；光线方向与色温在镜头之间不跳变。');
    L.push('');
    L.push('【环境声】' + soundscape(intake));
    L.push('');
    L.push('【配乐】' + (SK.music[intake.music] || '克制的配乐，音量压在人声之下，随画面节奏做轻微起伏。'));
    L.push('');
    L.push('避免：' + j(neg) + '。');
    return { platform: 'MiniMax H3', body: L.join('\n'), negatives: neg };
  }

  function buildKling(intake) {
    var dur = intake.duration || 5;
    var neg = negList(intake);
    var L = [];
    L.push('【画面总述】' + typeOf(intake.type).style + '，' + (intake.ratio || '9:16') + ' 画幅，' + dur + ' 秒。' + (intake.idea || ''));
    L.push('【首帧】' + (intake.imageMode === '有图' ? '以参考图为首帧，锁定造型、配色、材质与标签。' : '无首帧，按文字生成。'));
    L.push('');
    L.push(v19Shots(intake));
    var dp = packSections(intake).slice(0, 2);
    if (dp.length) { L.push('【技术参数】'); dp.forEach(function (x) { L.push(x); }); L.push(''); }
    L.push('【负向提示词】' + neg.join('，'));
    return { platform: '可灵 Kling', body: L.join('\n'), negatives: neg };
  }

  function buildDoubao(intake) {
    var dur = intake.duration || 5;
    var neg = negList(intake);
    var L = [];
    L.push('【主体】' + (intake.idea || '') + (v19Detail(intake) ? '。产品：' + v19Detail(intake) : '') + '。');
    L.push(v19Head(intake));
    L.push('');
    L.push(v19Shots(intake));
    L.push('【避免】' + neg.join('、') + '。');
    return { platform: '豆包 Seedance', body: L.join('\n'), negatives: neg };
  }


  /* v22 逐镜长文：场景 + 产品 + 前中后景 + 光色 + 声音 + 节奏，每镜 400-600 字 */
  var V22 = {
    roles: ['钩子 · 产品英雄镜头', '铺陈 · 环境与材质', '演示 · 核心动作', '细节 · 微距巡礼', '转折 · 视角切换', '卖点 · 正面对峙', '情绪 · 人物反应', '收尾 · 定格落版'],
    moves: [
      { n: '极慢推近', d: '机位沿光轴匀速向前推进，整镜只走画面 3%–5%，速度匀到几乎察觉不到', f: '90 毫米微距' },
      { n: '微距横移', d: '机位平行左移约 12 厘米，主体大小不变，背景产生轻微视差', f: '100 毫米微距' },
      { n: '轻微后拉', d: '从细节起幅向后拉开，露出完整主体与台面，幅度约 20%', f: '85 毫米' },
      { n: '固定机位 + 主体自转', d: '三脚架锁死，主体自己转动，机位一动不动', f: '70 毫米' },
      { n: '缓升抬角', d: '机位从平视缓慢升到 15 度俯角，露出台面与主体关系', f: '50 毫米' },
      { n: '跟手运镜', d: '跟随手部动作小幅平移，手停即停，不抢焦点', f: '65 毫米' },
      { n: '浅景深摇移', d: '机位轻微左摇 8 度，焦点始终咬住主体正面', f: '90 毫米' }
    ],
    acts: [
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
      '主光为左侧大窗散射光，色温约 5600 开尔文，光比 1:2，暗部保留纹理不死黑，空气中有一层极淡的体积光',
      '主光为右上 45 度柔光罩，距主体 1.8 米，光比 1:3，阴影边缘柔化但有明确方向',
      '主光从背面 160 度切入，形成 1.5 档过曝的轮廓线，正面靠一块白色反光板补 1 档',
      '顶部条形柔光垂直落下，正前方补白卡，形成上下夹光，主体正面几乎没有阴影',
      '侧向硬光贴着主体边缘擦过，制造长条高光与硬朗投影，台面上有清晰影子',
      '整体压到接近全黑，只用一束窄光从左上扫过主体表面，其余靠微弱环境光辨形'
    ],
    looks: [
      '整体低饱和、明度均匀，高光柔和滚降，暗部带一点冷调',
      '冷暖分离：高光偏暖、阴影偏青，肤色与材质都保留真实感',
      '对比拉高、暗部压深，高光有明确的形状而不是一片死白',
      '色彩克制到两到三色，材质本身承担质感，不靠装饰',
      '轻微胶片颗粒，高光边缘有极淡的光晕，暗部不死黑',
      '白场干净通透，阴影极浅但仍保留层次，画面透气'
    ],
    sounds: [
      '室内底噪 + 瓶盖旋转与玻璃接触声，与手部动作逐帧对齐',
      '纸张摩擦与布料抖动，贴在动作起止点上',
      '膏体黏稠拉扯声，与挤出动作同步',
      '一次短促的塑料或金属扣合声，作为这一镜的重音',
      '几乎无声，只留极低的房间噪声，让画面自己说话',
      '环境底噪 + 一次轻微呼吸声，增加真实感'
    ],
    textures: [
      '高光落在标签边缘与瓶身转折处，形成一条细长的亮线，缝隙里有真实阴影',
      '表面能看出极细的拉丝方向，光扫过时高光随纹理流动',
      '透明材质的折射让背后的场景轻微变形，边缘有 1–2 毫米的亮边',
      '哑光部分的漫反射均匀，只在棱角处收出一条窄高光',
      '接触面上有一层薄薄的接触阴影，产品像是真的压在台面上',
      '标签纸的纤维在侧光下可见，印刷边缘干净不糊'
    ]
  };

  function v22Ctx(intake) {
    var detail = v19Detail(intake);
    return {
      idea: (intake.idea || '').trim(),
      product: detail || (intake.idea || '').trim(),
      scenes: arr(intake.scenes),
      cam: SK.cam[intake.cam] || null,
      style: SK.style[intake.style] || '',
      looks: arr(intake.look).map(function (l) { return SK.look[l] || ''; }).filter(Boolean),
      music: SK.music[intake.music] || '',
      sound: SK.sound[intake.type] || SK.sound.other,
      ratio: intake.ratio || '9:16',
      dur: intake.duration || 5
    };
  }

  function v22Shots(intake) {
    var c = v22Ctx(intake);
    var shots = planShots(intake);
    var n = shots.length;
    var out = [];
    shots.forEach(function (s, i) {
      var d = s.end - s.start;
      var scene = c.scenes.length ? c.scenes[i % c.scenes.length] : null;
      var role = i === 0 ? V22.roles[0] : i === n - 1 ? V22.roles[7] : V22.roles[1 + (i % 6)];
      var mv = V22.moves[i % V22.moves.length];
      var act = V22.acts[i % V22.acts.length];
      var lt = V22.lights[i % V22.lights.length];
      var lk = V22.looks[i % V22.looks.length];
      var sd = V22.sounds[i % V22.sounds.length];
      var tx = V22.textures[i % V22.textures.length];
      var size = d < 0.9 ? '大特写' : d < 1.6 ? '近景' : d < 2.6 ? '中近景' : '中景';
      var pct = 42 + (i % 4) * 5;
      var beats = 3;
      var step = d / beats;
      var b = [];
      for (var k = 0; k < beats; k++) {
        var a1 = (s.start + k * step).toFixed(1);
        var b1 = (s.start + (k + 1) * step).toFixed(1);
        b.push(a1 + '–' + b1 + 's ' + ['起势：主体入画、环境先交代', '发力：核心动作完成、材质全露', '收势：动作停住、画面稳住'][k]);
      }
      out.push('【镜头 ' + (i + 1) + '｜' + role + '｜' + s.start.toFixed(1) + '–' + s.end.toFixed(1) + ' 秒（' + d.toFixed(1) + ' 秒）】');
      if (scene) out.push('场景：' + scene + '——' + (SK.scene[scene] || '环境细节自然，光源方向明确。'));
      out.push('画面：' + c.product + ' 作为画面唯一主体，占画面高度约 ' + pct + '%，' + (i === 0 ? '正面朝向镜头、略低于视线' : i % 2 ? '与镜头成 20 度夹角、标签可读' : '侧面朝向、露出包装厚度') + '；'
        + (scene ? '前景放一件与场景同材质的道具做虚化框，中景是产品，背景保留可辨识的环境层次；' : '前景留一片虚化区域，中景是产品，背景保留层次；')
        + '动作：' + act + '。');
      out.push('镜头：' + size + '起幅；' + mv.n + '——' + mv.d + '；' + mv.f + ' 等效，光圈 2.0，焦点锁在产品正面最关键的信息点，焦平面不漂移；' + c.ratio + ' 画幅，四边留安全区。');
      out.push('光线：' + lt + '。');
      out.push('质感：' + tx + '。' + '色彩：' + lk + '。');
      out.push('声音：' + sd + '；' + (c.music ? '配乐参考：' + c.music.replace(/。$/, '') : '音乐压在人声与拟音之下') + '。');
      out.push('节奏：' + b.join('；') + '。');
      out.push('');
    });
    return out.join('\n');
  }

  function v22Head(intake) {
    var c = v22Ctx(intake);
    return '【总设定】' + typeOf(intake.type).style + '；' + c.ratio + ' 画幅；成片 ' + c.dur + ' 秒；共 ' + planShots(intake).length + ' 个镜头；'
      + (intake.style ? '视觉风格：' + intake.style + '；' : '')
      + (intake.cam ? '主运镜：' + intake.cam + '；' : '')
      + (c.scenes.length ? '场景：' + c.scenes.join('、') + '；' : '')
      + (intake.dialogue ? '人物语言：' + (arr(intake.languages)[0] || '中文') + '。' : '无台词、无旁白、无口型。');
  }

  /* 覆盖三个 builder：用 v22 */
  function buildH3(intake) {
    var neg = negList(intake);
    var L = [];
    if (intake.imageMode === '有图') {
      L.push('目标视频从 0.00 秒起，以第一张参考图为唯一依据，主体的造型、比例、配色与材质不得自由发挥。');
      L.push('');
    }
    L.push('【画面描述】');
    L.push(v22Head(intake));
    L.push('');
    L.push(v22Shots(intake));
    if (intake.dialogue) { L.push('【台词】' + (arr(intake.lines).join(' ') || '待补') + '；口型与发音逐字对齐。'); L.push(''); }
    var dp = packSections(intake).slice(0, 3);
    if (dp.length) { L.push('【技术参数】'); dp.forEach(function (x) { L.push(x); }); L.push(''); }
    L.push('【一致性】产品造型、配色、材质、标签与包装从首帧到末帧保持一致；光线方向与色温在镜头之间不跳变。');
    L.push('');
    L.push('【环境声】' + soundscape(intake));
    L.push('');
    L.push('【配乐】' + (SK.music[intake.music] || '克制的配乐，音量压在人声之下，随画面节奏做轻微起伏。'));
    L.push('');
    L.push('避免：' + j(neg) + '。');
    return { platform: 'MiniMax H3', body: L.join('\n'), negatives: neg };
  }

  function buildKling(intake) {
    var neg = negList(intake);
    var c = v22Ctx(intake);
    var L = [];
    L.push('【画面总述】' + typeOf(intake.type).style + '，' + c.ratio + ' 画幅，' + c.dur + ' 秒。' + c.idea);
    L.push('【首帧】' + (intake.imageMode === '有图' ? '以参考图为首帧，锁定造型、配色、材质与标签。' : '无首帧，按文字生成。'));
    L.push('');
    L.push(v22Shots(intake));
    var dp = packSections(intake).slice(0, 2);
    if (dp.length) { L.push('【技术参数】'); dp.forEach(function (x) { L.push(x); }); L.push(''); }
    L.push('【负向提示词】' + neg.join('，'));
    return { platform: '可灵 Kling', body: L.join('\n'), negatives: neg };
  }

  function buildDoubao(intake) {
    var neg = negList(intake);
    var L = [];
    L.push(v22Head(intake));
    L.push('');
    L.push(v22Shots(intake));
    L.push('【避免】' + neg.join('、') + '。');
    return { platform: '豆包 Seedance', body: L.join('\n'), negatives: neg };
  }


  /* v24 全选项落地：用户勾的每一项都要出现在正文里 */
  function v24Ctx(intake) {
    var c = v22Ctx(intake);
    c.looks = arr(intake.look).map(function (l) { return SK.look[l] || ''; }).filter(Boolean);
    c.trans = SK.transition[intake.transition] || '';
    c.perf = SK.perform[intake.perform] || '';
    c.emo = arr(intake.emotion).map(function (x) { return SK.emotion[x] || ''; }).filter(Boolean);
    c.partner = SK.partner[intake.partner] || '';
    c.cast = intake.cast || '';
    c.lang = arr(intake.languages);
    c.speech = intake.speech || '';
    return c;
  }

  function v24Shots(intake) {
    var c = v24Ctx(intake);
    var shots = planShots(intake);
    var n = shots.length;
    var out = [];
    shots.forEach(function (s, i) {
      var d = s.end - s.start;
      var scene = c.scenes.length ? c.scenes[i % c.scenes.length] : null;
      var role = i === 0 ? V22.roles[0] : i === n - 1 ? V22.roles[7] : V22.roles[1 + (i % 6)];
      var mv = V22.moves[i % V22.moves.length];
      var act = V22.acts[i % V22.acts.length];
      var lt = V22.lights[i % V22.lights.length];
      var lk = V22.looks[i % V22.looks.length];
      var sd = V22.sounds[i % V22.sounds.length];
      var tx = V22.textures[i % V22.textures.length];
      var size = d < 0.9 ? '大特写' : d < 1.6 ? '近景' : d < 2.6 ? '中近景' : '中景';
      var pct = 42 + (i % 4) * 5;
      var step = d / 3;
      var b = [];
      for (var k = 0; k < 3; k++) {
        var a1 = (s.start + k * step).toFixed(1);
        var b1 = (s.start + (k + 1) * step).toFixed(1);
        b.push(a1 + '–' + b1 + 's ' + ['起势：主体入画、环境先交代', '发力：核心动作完成、材质全露', '收势：动作停住、画面稳住'][k]);
      }
      out.push('【镜头 ' + (i + 1) + '｜' + role + '｜' + s.start.toFixed(1) + '–' + s.end.toFixed(1) + ' 秒（' + d.toFixed(1) + ' 秒）】');
      if (scene) out.push('场景：' + scene + '——' + (SK.scene[scene] || '环境细节自然，光源方向明确。'));
      out.push('画面：' + c.product + ' 作为画面唯一主体，占画面高度约 ' + pct + '%，'
        + (i === 0 ? '正面朝向镜头、略低于视线' : i % 2 ? '与镜头成 20 度夹角、标签可读' : '侧面朝向、露出包装厚度')
        + '；' + (scene ? '前景放一件与场景同材质的道具做虚化框，中景是产品，背景保留可辨识的环境层次' : '前景留虚化区域，中景是产品，背景保留层次')
        + '；动作：' + act + '。');
      out.push('镜头：' + size + '起幅；' + mv.n + '——' + mv.d + '；' + mv.f + ' 等效，光圈 2.0，焦点锁在产品正面最关键的信息点，焦平面不漂移；' + c.ratio + ' 画幅，四边留安全区。');
      out.push('光线：' + lt + (lk ? '；' + lk : '') + '。');
      out.push('质感：' + tx + '。色彩：' + (c.style ? c.style.replace(/。$/, '') + '。' : '') + '。'.repeat(0));
      if (c.perf || c.emo.length || c.partner) {
        out.push('表演：' + [c.perf, c.emo.length ? '表情：' + c.emo.join('；') : '', c.partner ? '互动：' + c.partner : ''].filter(Boolean).join(' ') + '。');
      }
      out.push('声音：' + sd + '；' + (c.music ? '配乐参考：' + c.music.replace(/。$/, '') : '音乐压在人声与拟音之下') + '。');
      if (c.trans) out.push('转场：本镜结束时' + c.trans.replace(/。$/, '') + '。');
      out.push('节奏：' + b.join('；') + '。');
      out.push('');
    });
    return out.join('\n');
  }

  function v24Head(intake) {
    var c = v24Ctx(intake);
    return '【总设定】' + typeOf(intake.type).style + '；' + c.ratio + ' 画幅；成片 ' + c.dur + ' 秒；共 ' + planShots(intake).length + ' 个镜头；'
      + (intake.style ? '视觉风格：' + intake.style + '；' : '')
      + (intake.cam ? '主运镜：' + intake.cam + '；' : '')
      + (c.scenes.length ? '场景：' + c.scenes.join('、') + '；' : '')
      + (c.cast ? '出镜人群：' + c.cast + '；' : '')
      + (c.lang.length ? '语言：' + c.lang.join('/') + '；' : '')
      + (c.trans ? '转场基调：' + intake.transition + '；' : '')
      + (intake.dialogue ? '人物语言：' + (c.lang[0] || '中文') + '。' : '无台词、无旁白、无口型。');
  }

  function buildH3(intake) {
    var neg = negList(intake);
    var L = [];
    if (intake.imageMode === '有图') {
      L.push('目标视频从 0.00 秒起，以第一张参考图为唯一依据，主体的造型、比例、配色与材质不得自由发挥。');
      L.push('');
    }
    L.push('【画面描述】');
    L.push(v24Head(intake));
    L.push('');
    L.push(v24Shots(intake));
    if (intake.dialogue) { L.push('【台词】' + (arr(intake.lines).join(' ') || '待补') + '；' + (intake.speech ? '说话方式：' + intake.speech + '；' : '') + '口型与发音逐字对齐。'); L.push(''); }
    var dp = packSections(intake).slice(0, 3);
    if (dp.length) { L.push('【技术参数】'); dp.forEach(function (x) { L.push(x); }); L.push(''); }
    L.push('【一致性】产品造型、配色、材质、标签与包装从首帧到末帧保持一致；光线方向与色温在镜头之间不跳变。');
    L.push('');
    L.push('【环境声】' + soundscape(intake));
    L.push('');
    L.push('【配乐】' + (SK.music[intake.music] || '克制的配乐，音量压在人声之下，随画面节奏做轻微起伏。'));
    L.push('');
    L.push('避免：' + j(neg) + '。');
    return { platform: 'MiniMax H3', body: L.join('\n'), negatives: neg };
  }

  function buildKling(intake) {
    var neg = negList(intake);
    var c = v24Ctx(intake);
    var L = [];
    L.push('【画面总述】' + typeOf(intake.type).style + '，' + c.ratio + ' 画幅，' + c.dur + ' 秒。' + c.idea);
    L.push('【首帧】' + (intake.imageMode === '有图' ? '以参考图为首帧，锁定造型、配色、材质与标签。' : '无首帧，按文字生成。'));
    L.push('');
    L.push(v24Shots(intake));
    var dp = packSections(intake).slice(0, 2);
    if (dp.length) { L.push('【技术参数】'); dp.forEach(function (x) { L.push(x); }); L.push(''); }
    L.push('【负向提示词】' + neg.join('，'));
    return { platform: '可灵 Kling', body: L.join('\n'), negatives: neg };
  }

  function buildDoubao(intake) {
    var neg = negList(intake);
    var L = [];
    L.push(v24Head(intake));
    L.push('');
    L.push(v24Shots(intake));
    L.push('【避免】' + neg.join('、') + '。');
    return { platform: '豆包 Seedance', body: L.join('\n'), negatives: neg };
  }

  return {
    VERSION: VERSION, TAXONOMY: T, MOVES: MOVES, SKILLS: SK,
    compile: compile, diagnose: diagnose, diagnosePrompt: diagnosePrompt,
    simplify: simplify, analyzeMoves: analyzeMoves, planShots: planShots,
    normalize: normalize, typeOf: typeOf, negList: negList, skillHits: skillHits
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = H3C;
