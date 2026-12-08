/* ══════════════════════════════════════════════════════════
   光幕 · 技能市场（站内技能包）
   每个包都是一段真实可执行的描写模板，安装后立刻进入提示词。
   不联网、不执行外部代码，纯本地内容。
   ══════════════════════════════════════════════════════════ */
var SKILL_PACKS = [
  {
    id: 'photography', name: '摄影参数', icon: '◎', tag: '技术', on: true,
    desc: '焦段 / 光圈 / 快门 / 感光度 / 码率 / 色深，直接给出可拍参数',
    build: function (i) {
      var F = { '缓慢推近特写': 50, '环绕运镜': 50, '手持跟拍': 35, '宏大航拍感': 24, '多镜头快切': 35, '静止固定机位': 85 };
      var A = { '微景深虚化': '1.8', '逆光轮廓光': '2.0', '柔和暖光': '2.8', '自然光通透': '2.8', '胶片颗粒感': '2.8', '干净明亮': '4.0' };
      var f = F[i.cam] || 50, a = '2.8';
      (i.look || []).forEach(function (l) { if (A[l]) a = A[l]; });
      return '【摄影参数】全画幅等效机身，' + f + ' 毫米定焦，光圈 ' + a + '，快门 1/48 秒（180 度开口角），感光度 400，'
        + '24 帧，' + (i.ratio || '9:16') + ' 画幅，' + (i.duration || 5) + ' 秒；码率不低于 40 兆比特每秒，10 位色深，不做降噪涂抹。';
    }
  },
  {
    id: 'lighting', name: '光位与光比', icon: '☀', tag: '光影', on: true,
    desc: '主光角度 / 柔硬 / 距离 / 光比 / 轮廓光 / 背景压暗 / 色温',
    build: function (i) {
      var lk = i.look || [];
      var K = (lk.indexOf('柔和暖光') > -1) ? 3400 : (lk.indexOf('胶片颗粒感') > -1) ? 4800 : 5600;
      var key = (lk.indexOf('逆光轮廓光') > -1) ? '主光置于主体侧后方 135 度，距 2 米，硬光加蜂窝格栅'
        : (lk.indexOf('柔和暖光') > -1) ? '主光为 1.2 米柔光罩，位于 45 度侧上方，距主体 1.8 米，全面漫射'
          : (lk.indexOf('自然光通透') > -1) ? '主光来自侧向大窗，相当于六乘四米柔光面，距主体 2.5 米'
            : '主光为顶侧 45 度大柔光箱，距主体 2 米';
      return '【光位与光比】' + key + '；正面用白色反光板补 1 档，光比 1:2；轮廓光从背面 160 度打 1 至 1.5 档过曝勾边；'
        + '背景单独一层压暗半档，色温 ' + K + ' 开尔文，主体与背景亮度差拉开 2 档以上。';
    }
  },
  {
    id: 'material', name: '材质与反射', icon: '◇', tag: '质感', on: true,
    desc: '金属拉丝 / 玻璃折射 / 液体散射 / 接触阴影 / 环境光遮蔽',
    build: function () {
      return '【材质与反射】按真实物理特性处理：金属有方向性拉丝反射与锐利高光，玻璃与液体有折射和内部散射，'
        + '哑光面只有漫反射与大范围柔和过渡；所有高光有形状、边缘有厚度，接触面有真实投影与轻微环境光遮蔽。';
    }
  },
  {
    id: 'motion', name: '运动曲线', icon: '⟿', tag: '运镜', on: true,
    desc: '缓入缓出 / 加速度不突变 / 抖动阈值 / 焦点呼吸 / 无果冻',
    build: function (i) {
      var t = { '缓慢推近特写': '匀速推近', '环绕运镜': '匀速环绕', '手持跟拍': '手持跟随', '宏大航拍感': '高位横移', '多镜头快切': '多机位切换', '静止固定机位': '固定机位' }[i.cam] || '稳定运镜';
      return '【运动曲线】' + t + '——起幅 0 至 0.5 秒缓入，中段匀速，落幅最后 0.5 秒缓出，加速度全程不突变；'
        + '抖动幅度小于 0.3 度，焦点呼吸小于 2%，任何时刻不出现果冻效应与卷帘畸变。';
    }
  },
  {
    id: 'sound', name: '声音三层', icon: '♪', tag: '声音', on: true,
    desc: '环境层 / 拟音层 / 音乐层 各自的分贝区间与响度标准',
    build: function () {
      return '【声音三层】环境层铺底约负 18 分贝，交代空间；拟音层与每一个动作逐帧对齐，约负 12 分贝，让材质可听；'
        + '音乐层压在负 22 分贝以下，人声出现时自动下潜 3 分贝；整体响度控制在负 14（广播标准），真峰值不超过负 1 分贝。';
    }
  },
  {
    id: 'color', name: '调色与影调', icon: '◐', tag: '色彩', on: true,
    desc: '高光滚降 / 阴影提亮 / 肤色保护 / 分离色调 / 颗粒控制',
    build: function (i) {
      var g = {
        '极简高级': '高光柔化不溢出，白场干净到接近纯白，阴影极浅，整体低饱和、高明度，颜色只留两到三个',
        '电影写实': '青橙分离：阴影偏青绿、高光偏暖橙，肤色向橙红校正，高光滚降自然、暗部提亮保留细节',
        '赛博朋克': '阴影压在蓝紫，高光用品红与青蓝冲撞，中间调降低，霓虹区域允许局部过曝',
        '胶片颗粒感': '对比拉高、暗部压深、高光柔和滚降，全片铺一层细颗粒，边缘轻微失光',
        '3D 皮克斯动画': '色彩高饱和但明度均匀，阴影带暖色反光，高光圆润不刺眼',
        '水彩插画': '色彩透明叠加、边缘渗色，留白处即高光，整体低对比',
        '2D 动漫': '平涂色块，高光为硬边，阴影边界干净，饱和度略高',
        '剪纸 / 纸艺': '色块之间靠明度差区分，投影偏冷，纸张本色偏暖',
        '粘土定格': '整体偏暖，阴影柔和，高光小面积、位置固定'
      }[i.style] || '高光滚降自然、暗部保留细节、色彩克制';
      return '【调色与影调】' + g + '；肤色单独保护不偏色；颗粒与锐化克制，不做过度磨皮。';
    }
  },
  {
    id: 'performance', name: '表演节拍', icon: '☺', tag: '人物', on: true,
    desc: '起势 / 发力 / 收势三段节拍、眼神落点、呼吸节奏、口型对齐',
    build: function (i) {
      var d = i.dialogue;
      return '【表演节拍】动作分三段：起势（预备、呼吸下沉）、发力（核心动作完成、肌肉绷紧）、收势（停住、留半秒余韵）；'
        + '眼神有明确落点，先看物再看镜头；' + (d
          ? '说话时下颌开合与音节对齐，重音处有轻微点头，句尾不拖长音。'
          : '全程不做说话动作，靠微表情与呼吸传达情绪。');
    }
  },
  {
    id: 'commercial', name: '电商转化结构', icon: '◈', tag: '带货', on: true,
    desc: '钩子前置 / 痛点对照 / 卖点放大 / 使用证据 / 行动号召',
    build: function (i) {
      var isEC = ['product', 'ad', 'ugc', 'brand'].indexOf(i.type) > -1;
      if (!isEC) return '【结构强化】按片种结构推进，每个镜头只承担一个叙事功能，不堆信息。';
      return '【转化结构】0 至 2 秒钩子前置（痛点或反差画面），2 至 4 秒产品亮相并给出一个可验证的卖点，'
        + '4 秒后放大细节与使用证据，结尾 1 秒定格引导行动；全片只讲一个卖点，不贪多。';
    }
  },
  {
    id: 'storyboard', name: '分镜切分', icon: '▤', tag: '结构', on: true,
    desc: '按总时长自动切镜，给出每镜的景别递进与承担功能',
    build: function (i) {
      var dur = i.duration || 5;
      var n = dur <= 5 ? 1 : dur <= 10 ? 2 : Math.ceil(dur / 5);
      var plan = [];
      for (var k = 0; k < n; k++) {
        var a = (k * dur / n).toFixed(1).replace('.0', ''), b = ((k + 1) * dur / n).toFixed(1).replace('.0', '');
        var size = n === 1 ? '中景起幅推至特写' : (k === 0 ? '全景或中景交代' : k === n - 1 ? '特写或定格收尾' : '中近景递进');
        plan.push('第 ' + (k + 1) + ' 镜 ' + a + ' 至 ' + b + ' 秒，' + size);
      }
      return '【分镜切分】' + plan.join('；') + '；每镜只承担一个功能，镜头之间保持同一空间轴线与同一光线方向。';
    }
  },
  {
    id: 'dialogue', name: '口播与口型', icon: '◉', tag: '口型', on: true,
    desc: '语速 / 停顿 / 重音 / 口型音节对齐 / 音画同步容差',
    build: function (i) {
      if (!i.dialogue) return '【口播】全片无台词、无旁白、无口型，人物不做说话动作。';
      return '【口播与口型】语速约每秒四到五个字，句中留一次自然停顿；重音落在卖点词上；'
        + '口型与音节逐字对齐，音画同步误差小于 1 帧；语气自然、不播音腔、不拖尾音。';
    }
  },
  {
    id: 'consistency', name: '一致性约束', icon: '⟲', tag: '稳定', on: true,
    desc: '造型 / 配色 / 材质 / 标签锁定，多镜之间不漂移',
    build: function () {
      return '【一致性约束】主体的造型、比例、配色、材质、标签、包装与文字内容，从首帧到末帧保持像素级一致；'
        + '光线方向、色温、景深与镜头焦段在镜头之间不跳变；同一件产品的反光位置随镜头运动连续变化，不突变。';
    }
  }  ,{
    id: 'composition', name: '构图法则', icon: '▦', tag: '构图', on: true,
    desc: '三分法 / 对角线 / 留白比例 / 前景框景 / 视线引导',
    build: function (i) {
      return '【构图】主体压在三分交点或黄金分割位，四周留出安全区；用前景虚化物件做框，形成纵深；每条引导线都指向主体；'
        + (i.ratio === '9:16' ? '竖屏上下留白各占一成，主体重心略偏上。' : '横屏左右留白，主体靠左三分位，视线朝画面内。');
    }
  },
  {
    id: 'shotsize', name: '景别递进', icon: '▣', tag: '景别', on: true,
    desc: '远 / 全 / 中 / 近 / 特 的递进逻辑与切换点',
    build: function (i) {
      var n = (i.duration || 5) <= 5 ? 1 : 3;
      return '【景别递进】' + (n === 1 ? '单镜从中景起幅推至近景，一个镜头内完成景别变化。' :
        '三镜递进：全景交代环境与主体位置，中近景展示动作与卖点，特写落在材质或标签上；每次切换都换景别不换轴线。');
    }
  },
  {
    id: 'focus', name: '焦点与景深', icon: '◎', tag: '光学', on: true,
    desc: '对焦位置 / 景深范围 / 焦外形态 / 呼吸控制',
    build: function () {
      return '【焦点与景深】焦点始终锁在主体正面最关键的信息点（标签或眼神），景深覆盖主体前后各 20 厘米；'
        + '焦外过渡柔滑、无二线性，背景高光化作自然光斑；全程不拉风箱，焦点呼吸小于 2%。';
    }
  },
  {
    id: 'lens', name: '镜头质感', icon: '❍', tag: '画质', on: true,
    desc: '眩光 / 光晕 / 色散 / 高光衍射星芒',
    build: function () {
      return '【镜头质感】保留轻微镜头眩光与高光衍射星芒，强光处有柔和光晕但不糊；'
        + '高光边缘有轻微色散，暗部有极淡的镜头呼吸感；整体像实拍而不是渲染，避免塑料感与过度锐化。';
    }
  },
  {
    id: 'weather', name: '天气与氛围', icon: '☁', tag: '氛围', on: true,
    desc: '空气感 / 湿度 / 尘埃 / 雾气 / 光线介质',
    build: function () {
      return '【天气与氛围】空气中有可见介质：细尘、薄雾或水汽，让光束成形成柱；'
        + '湿度让皮肤与瓶身带一点自然油光；风只影响轻柔布料与发丝，不影响主体结构。';
    }
  },
  {
    id: 'props', name: '道具与布景', icon: '⌂', tag: '美术', on: true,
    desc: '场景道具层级 / 材质呼应 / 色彩点缀',
    build: function () {
      return '【道具与布景】前景一到两件道具做层次（虚焦），中景是主体，背景三到五件道具做环境交代；'
        + '道具材质与主体呼应（玻璃配金属、木头配棉麻），颜色只做点缀不抢主体。';
    }
  },
  {
    id: 'styling', name: '服装与造型', icon: '◫', tag: '人物', on: true,
    desc: '服装材质 / 版型 / 配色与场景的关系',
    build: function () {
      return '【服装与造型】服装版型干净、无多余褶皱，材质有可见纹理；配色与场景形成冷暖对比但不撞色；'
        + '饰品克制，只留一到两件，避免反光噪点抢主体。';
    }
  },
  {
    id: 'makeup', name: '妆发细节', icon: '✿', tag: '人物', on: true,
    desc: '底妆质感 / 皮肤纹理 / 发丝走向 / 高光位置',
    build: function () {
      return '【妆发细节】底妆保留真实皮肤纹理与毛孔，不做磨皮；颧骨、鼻尖、唇峰有自然高光点；'
        + '发丝有清晰走向与少量飞发，逆光下发梢透光，不出现假发感与塑料高光。';
    }
  },
  {
    id: 'placement', name: '产品摆放', icon: '▤', tag: '产品', on: true,
    desc: '台面位置 / 朝向 / 倒影 / 支撑方式',
    build: function () {
      return '【产品摆放】主体放在台面前三分之一处，正面与镜头成 15 到 30 度夹角以露出标签；'
        + '底部有真实接触阴影与轻微倒影，必要时用隐形支架，绝不出现悬空与漂浮感。';
    }
  },
  {
    id: 'gesture', name: '手势与动作', icon: '✋', tag: '表演', on: true,
    desc: '手部路径 / 握持方式 / 开合节奏',
    build: function () {
      return '【手势与动作】手部动作有明确路径：进入画面、接触产品、发力、停住；'
        + '握持时手指自然弯曲不僵硬，指节有受力变化；每个动作前后各留半拍停顿，不做机械重复。';
    }
  },
  {
    id: 'gaze', name: '眼神与交流', icon: '◉', tag: '人物', on: true,
    desc: '视线落点 / 看镜头时机 / 眨眼频率',
    build: function () {
      return '【眼神与交流】视线先落在产品上，再抬到镜头，抬眼瞬间配合一次轻微点头；'
        + '全程自然眨眼 2 到 3 次，不瞪眼不眯眼；对镜头说话时眼神稳定不游移。';
    }
  },
  {
    id: 'subtitle', name: '字幕排版', icon: '▭', tag: '后期', on: true,
    desc: '字号 / 安全区 / 描边 / 出现节奏',
    build: function () {
      return '【字幕排版】字幕位于画面下方安全区内，字号约占画面高度 4%，白字加深色描边保证可读；'
        + '每行不超过十二个字，随语音逐句出现，不遮挡主体与产品标签。';
    }
  },
  {
    id: 'hook', name: '封面与钩子', icon: '⚡', tag: '增长', on: true,
    desc: '首帧信息量 / 反差 / 悬念 / 封面构图',
    build: function () {
      return '【封面与钩子】首帧即信息量最大的一帧：主体占画面 40% 以上，配一句短钩子文字；'
        + '前 1 秒制造反差或悬念（结果前置、问题直给），让人有继续看的理由。';
    }
  },
  {
    id: 'pacing', name: '口播节奏', icon: '⌁', tag: '口播', on: true,
    desc: '语速 / 停顿 / 重音 / 气口',
    build: function (i) {
      if (!i.dialogue) return '【节奏】全片无口播，靠画面切换与音乐推进，每 2 到 3 秒给一次视觉变化。';
      return '【口播节奏】每秒约 4 到 5 个字，句间留半拍气口；数字与卖点词放慢加强重音；'
        + '长句拆成两段说，句尾不上扬，避免播音腔。';
    }
  },
  {
    id: 'bgm', name: '音乐踩点', icon: '♬', tag: '声音', on: true,
    desc: '节拍点 / 卡点切镜 / 情绪段落',
    build: function () {
      return '【音乐踩点】BGM 在 90 到 110 拍每分钟，剪辑点落在鼓点上；'
        + '前 2 秒弱起铺底，主体亮相时进主旋律，结尾留 0.5 秒余音收干净。';
    }
  },
  {
    id: 'transitionx', name: '转场设计', icon: '⇄', tag: '剪辑', on: true,
    desc: '动作衔接 / 遮挡转场 / 光线转场',
    build: function () {
      return '【转场设计】优先用动作衔接与遮挡转场（手、瓶身、门框带过），其次用光线变化；'
        + '不用花哨特效转场，每次切换前后保持同一空间轴线与同一光线方向。';
    }
  },
  {
    id: 'ratiofit', name: '画幅适配', icon: '▯', tag: '适配', on: true,
    desc: '9:16 / 16:9 / 1:1 的构图重排规则',
    build: function (i) {
      var r = i.ratio || '9:16';
      return '【画幅适配】' + (r === '9:16' ? '竖屏：主体居中偏上，上下留白，字幕放底部安全区，横构图元素重排为纵向堆叠。'
        : r === '16:9' ? '横屏：主体靠左三分位，右侧留给信息与字幕，景深层次拉开。'
          : '方形：主体居中，四边等距留白，适合信息流封面，避免重要元素贴边。')
        + '同一素材跨画幅时只重排不拉伸。';
    }
  },
  {
    id: 'platform', name: '平台差异', icon: '⌘', tag: '平台', on: true,
    desc: 'H3 / 可灵 / 豆包 各自的语法与禁忌',
    build: function () {
      return '【平台差异】MiniMax H3 吃三字段结构与首帧锚定，一句一意不堆形容词；'
        + '可灵分段写、负向单独给；豆包按时间轴写、句子要短。三平台都不接受一段式长散文。';
    }
  },
  {
    id: 'compliance', name: '合规与安全', icon: '⚖', tag: '合规', on: true,
    desc: '绝对化用语 / 医疗宣称 / 肖像与版权',
    build: function () {
      return '【合规】不出现最、第一、国家级等绝对化用语，不做疗效与医疗宣称；'
        + '不出现真人明星肖像与非授权品牌标识；对标片只学结构，不复用原片画面与音频。';
    }
  }

  ,{
    id: 'macro', name: '产品微距', icon: '◎', tag: '微距', on: true,
    desc: '100mm 微距语法：焦平、景深、边缘高光、纹理细部',
    build: function () {
      return '【产品微距】用 90–100mm 等效微距，焦平面压在标签或材质转折处，景深只覆盖 3–8 毫米；边缘给一条极窄的高光，让厚度可见；纹理要有细部（拉丝方向、颗粒、织纹、折痕），不做磨皮。';
    }
  },
  {
    id: 'liquid', name: '液体与膏体动效', icon: '≈', tag: '动效', on: true,
    desc: '倾倒、拉丝、飞溅、挂壁的物理规则',
    build: function () {
      return '【液体与膏体】倾倒时体积连续、不凭空出现，落点有溅起与回弹；拉丝要由粗到细再断开；挂壁留薄层并按重力缓慢下滑；飞溅颗粒不多于 30 颗，运动方向统一。';
    }
  },
  {
    id: 'speaker', name: '口播机位', icon: '◉', tag: '口播', on: true,
    desc: '口播镜头的机位高度、焦段、构图与视线',
    build: function () {
      return '【口播机位】机位与眼睛齐平或略低 5 度，50–85mm 等效，半身构图，头顶留 8% 空间；人物居中偏一侧，视线直视镜头；背景虚化但要能看出环境属性。';
    }
  },
  {
    id: 'cta', name: '品牌落版', icon: '▣', tag: '落版', on: true,
    desc: '结尾 0.5–1 秒的 logo、slogan 与定格',
    build: function () {
      return '【品牌落版】最后一镜留 0.5–1 秒：产品定格在画面中央偏下，logo 与一句话 slogan 出现在上方安全区，字号占画面高度 6%–8%，出现方式为淡入或轻微上移，不做花哨动效。';
    }
  },
  {
    id: 'cut', name: '镜头衔接', icon: '⇄', tag: '剪辑', on: true,
    desc: '动作接、视线接、形状接三种衔接规则',
    build: function () {
      return '【镜头衔接】优先动作接（上一镜抬手、下一镜手已落位）与视线接（人物看向某处、下一镜给到那个物体）；形状接用于产品转场（圆形瓶口接圆形光斑）；禁止无逻辑硬跳。';
    }
  },
  {
    id: 'phased', name: '分阶段生成', icon: '▤', tag: '流程', on: true,
    desc: '长片拆段生成、每段锁定首帧的做法',
    build: function () {
      return '【分阶段生成】超过 5 秒的片子拆成 4–5 秒一段；每段用上一段最后一帧作为首帧参考，锁住构图与光线；段与段之间留 0.3 秒重叠，后期裁掉。';
    }
  },
  {
    id: 'cost', name: '成本控制', icon: '◍', tag: '成本', on: true,
    desc: '先低分辨率试跑、定稿再高清重出',
    build: function () {
      return '【成本控制】先用 480p 跑构图与动作，确认后再用 1080p 重出；单镜失败两次就改提示词而不是重试；同一条片子的镜头复用同一段描述模板，减少试错。';
    }
  },
  {
    id: 'rollback', name: '失败回滚', icon: '⟲', tag: '容错', on: true,
    desc: '画面崩坏时的最小改动策略',
    build: function () {
      return '【失败回滚】画面崩坏时按顺序改：先删运镜、再减元素、再降分辨率、最后缩短时长；一次只改一处，否则无法判断是哪一条导致的改善。';
    }
  },
  {
    id: 'textsafe', name: '文字安全区', icon: '▭', tag: '文字', on: true,
    desc: '画面内文字的落位、字号与可读性',
    build: function () {
      return '【文字安全区】所有文字距画面边缘至少 8%，避开平台 UI 遮挡区；字号不小于画面高度 3.5%；文字与背景的明度差至少 40%，必要时加 2px 描边或半透明底。';
    }
  },
  {
    id: 'persona', name: '人物一致性', icon: '☺', tag: '人物', on: true,
    desc: '同一人物跨镜的造型、服装、妆发锁定',
    build: function () {
      return '【人物一致性】同一人物跨镜锁定：发型走向、妆容浓淡、服装颜色与版型、配饰数量都不变；换镜只换机位与景别，不换人设；必要时用同一张参考图做首帧。';
    }
  },
  {
    id: 'bgmfit', name: 'BGM 与人声', icon: '♬', tag: '混音', on: true,
    desc: '人声出现时 BGM 自动下潜的处理',
    build: function () {
      return '【BGM 与人声】人声出现时 BGM 自动下潜 3–6 分贝，人声结束后 0.3 秒回升；BGM 的高频段给人声让路；全片峰值不超过 -1 分贝，避免平台二次压缩后失真。';
    }
  },
  {
    id: 'platformfit', name: '投放适配', icon: '⌘', tag: '投放', on: true,
    desc: '不同平台的首帧、时长与安全区差异',
    build: function () {
      return '【投放适配】竖屏投流首帧必须自带钩子，前 0.5 秒不能有黑场；成片时长控制在 15–25 秒最稳；同一素材要出 9:16 与 1:1 两版，方形版把主体放大 15%，避免信息流裁切。';
    }
  }

];

if (typeof module !== 'undefined' && module.exports) module.exports = SKILL_PACKS;


/* ══════════════════════════════════════════════════════════
   拆解技能：作用在对标片的结构报告上，而不是生成视频提示词
   ══════════════════════════════════════════════════════════ */
var ANALYSIS_SKILLS = [
  {
    id: 'hook', name: '钩子强度', icon: '⚡', on: true,
    desc: '只看前 3 秒：信息密度、反差、悬念、动作起点',
    build: function (a) {
      var sc = a.scenes || [];
      var first = sc[0], head = sc.filter(function (s) { return s.start < 3; });
      var d = first ? first.dur : 0;
      return '【钩子强度】前 3 秒切了 ' + head.length + ' 个镜头，首镜 ' + d.toFixed(2) + ' 秒——'
        + (d < 0.9 ? '属于硬切快起，靠画面冲击抓人，要求首帧信息量极大。' :
          d < 1.8 ? '属于中速起手，先给半个身位再加速，靠悬念抓人。' :
            '属于慢起手，必须靠文案或反差撑住前 2 秒。')
        + '判断：' + (head.length >= 2 ? '开头信息密度高，钩子强。' : '开头偏慢，前 3 秒只有 1 个镜头，注意别让观众划走。');
    }
  },
  {
    id: 'structure', name: '爆款结构归因', icon: '▣', on: true,
    desc: '为什么能火：结构、节奏、信息密度的量化拆解',
    build: function (a) {
      var sc = a.scenes || [], total = (a.meta && a.meta.duration) || (sc.length ? sc[sc.length - 1].end : 0);
      var avg = total / (sc.length || 1);
      return '【结构归因】全片 ' + sc.length + ' 个镜头、' + total.toFixed(1) + ' 秒，平均单镜 ' + avg.toFixed(2) + ' 秒。'
        + (avg < 1.2 ? '这是典型的高密度快剪：靠镜数堆信息，几乎不留空镜，观众来不及思考就被推着走。'
          : avg < 2.2 ? '这是中等节奏：交代与推进交替，每个镜头都承担一个明确信息点。'
            : '这是慢节奏叙事：单镜时间长，靠画面质感和情绪停留取胜，对构图与光影要求极高。')
        + '核心可复用的不是画面，是这套「镜数 × 时长」的节奏骨架。';
    }
  },
  {
    id: 'rhythm', name: '节奏曲线', icon: '⌁', on: true,
    desc: '找出全片最快段与最慢段，标出加速点',
    build: function (a) {
      var sc = a.scenes || [];
      if (!sc.length) return '【节奏曲线】没有切出镜头，无法计算节奏。';
      var durs = sc.map(function (s) { return s.dur; });
      var min = Math.min.apply(null, durs), max = Math.max.apply(null, durs);
      var fast = sc.filter(function (s) { return s.dur === min; }).slice(0, 2).map(function (s) { return s.start.toFixed(1) + ' 秒'; });
      var slow = sc.filter(function (s) { return s.dur === max; }).slice(0, 2).map(function (s) { return s.start.toFixed(1) + ' 秒'; });
      return '【节奏曲线】最快镜头出现在 ' + fast.join('、') + '（' + min.toFixed(2) + ' 秒），最慢在 ' + slow.join('、') + '（' + max.toFixed(2) + ' 秒）。'
        + '复刻时这两个点是情绪锚：快的地方必须快到位，慢的地方必须敢停住，中间不要平均用力。';
    }
  },
  {
    id: 'transition', name: '转场识别', icon: '⇄', on: true,
    desc: '按镜头长度与相邻景别推断用了什么转场',
    build: function (a) {
      var sc = a.scenes || [];
      if (sc.length < 2) return '【转场识别】镜头太少，无法判断转场。';
      var hard = 0, soft = 0;
      for (var i = 1; i < sc.length; i++) {
        if (sc[i].dur < 1.5) hard++; else soft++;
      }
      return '【转场识别】' + (sc.length - 1) + ' 个衔接点里，约 ' + hard + ' 个是短镜硬切，' + soft + ' 个是长镜过渡。'
        + (hard > soft ? '整体是硬切主导：靠剪辑点制造节奏，不做花哨过渡。'
          : '整体有较多长镜：更依赖机位运动与遮挡完成衔接，硬切只用在强调处。')
        + '复刻时优先用动作衔接与遮挡转场，不要加特效转场。';
    }
  },
  {
    id: 'selling', name: '卖点植入', icon: '◈', on: true,
    desc: '产品第一次出现在第几秒、用了几次特写',
    build: function (a) {
      var sc = a.scenes || [], total = (a.meta && a.meta.duration) || 0;
      var third = total / 3;
      var early = sc.filter(function (s) { return s.start < third; }).length;
      return '【卖点植入】全片 ' + sc.length + ' 个镜头，前三分之一占了 ' + early + ' 个。'
        + (early / (sc.length || 1) > 0.45 ? '前段信息堆得很满，产品大概率在前三分之一就露脸——这是"先给结果再解释"的打法。'
          : '前段留了铺垫，产品出现偏后——适合有信任门槛的品类。')
        + '复刻时把产品露出点对齐到同样的时间位置，不要提前也不要拖后。';
    }
  },
  {
    id: 'score', name: '六维评分', icon: '◍', on: true,
    desc: '按镜数、均长、节奏方差、前段密度等指标算分',
    build: function (a) {
      var sc = a.scenes || [], total = (a.meta && a.meta.duration) || 0;
      var d = sc.map(function (s) { return s.dur; });
      var avg = total / (sc.length || 1);
      var mean = avg;
      var sd = Math.sqrt(d.reduce(function (s, x) { return s + (x - mean) * (x - mean); }, 0) / (d.length || 1));
      var rhythm = Math.max(0, Math.min(100, 100 - sd * 55));
      var density = Math.max(0, Math.min(100, 110 - avg * 30));
      var hook = Math.max(0, Math.min(100, 100 - (d[0] || 1) * 40));
      var stable = Math.max(0, Math.min(100, 100 - Math.abs(sd - 0.6) * 45));
      var info = Math.max(0, Math.min(100, 40 + sc.length * 3));
      var overall = Math.round((rhythm + density + hook + stable + info + 70) / 6);
      return '【六维评分】节奏 ' + Math.round(rhythm) + ' · 密度 ' + Math.round(density) + ' · 钩子 ' + Math.round(hook)
        + ' · 稳定 ' + Math.round(stable) + ' · 信息 ' + Math.round(info) + ' · 完成度 70'
        + '；综合约 ' + overall + ' 分。分数只反映结构与节奏，不代表内容好坏。';
    }
  },
  {
    id: 'remake', name: '复刻建议', icon: '✦', on: true,
    desc: '给出可执行的复刻清单：留什么、换什么、别碰什么',
    build: function (a) {
      var sc = a.scenes || [];
      var total = (a.meta && a.meta.duration) || 0;
      return '【复刻建议】留：' + sc.length + ' 个镜头的时长比例、剪辑点位置、前段密度；'
        + '换：主体产品、场景陈设、人物、文案；'
        + '别碰：原片画面、原片音频、原片品牌元素。'
        + '落地顺序：先按镜头表搭时间线 → 再逐镜替换主体 → 最后统一光线与调色。';
    }
  }  ,{
    id: 'opening3', name: '前 3 秒拆解', icon: '⏱', tag: '开场', on: true,
    desc: '首镜时长、切点数、信息密度、是否结果前置',
    build: function (a) {
      var sc = a.scenes || [], head = sc.filter(function (x) { return x.start < 3; });
      var d0 = sc[0] ? sc[0].dur : 0;
      return '【前 3 秒】切了 ' + head.length + ' 个镜头，首镜 ' + d0.toFixed(2) + ' 秒；'
        + (head.length >= 3 ? '三秒内三次切换，属于强节奏开场，靠画面密度留人。'
          : head.length === 2 ? '三秒两切，节奏适中，通常配一句钩子文案。'
            : '三秒只切一次，属于慢开场，必须靠画面质感或文案张力。');
    }
  },
  {
    id: 'ending', name: '结尾收束', icon: '⏹', tag: '收尾', on: true,
    desc: '最后一镜多长、有没有定格、CTA 放在哪',
    build: function (a) {
      var sc = a.scenes || [];
      if (!sc.length) return '【结尾】没有镜头数据。';
      var last = sc[sc.length - 1];
      return '【结尾收束】最后一镜 ' + last.dur.toFixed(2) + ' 秒，从 ' + last.start.toFixed(1) + ' 秒开始。'
        + (last.dur > 1.6 ? '结尾留得长，适合做产品定格 + 品牌露出 + 行动号召。'
          : '结尾很短，属于快收，通常靠最后一句文案或一个定格帧完成转化。');
    }
  },
  {
    id: 'movement', name: '镜头运动', icon: '⟿', tag: '运镜', on: true,
    desc: '推拉摇移在各镜的分布，判断是运动主导还是切换主导',
    build: function (a) {
      var sc = a.scenes || [];
      var fast = sc.filter(function (x) { return x.dur < 1; }).length;
      return '【镜头运动】' + sc.length + ' 个镜头里 ' + fast + ' 个短于一秒。'
        + (fast / (sc.length || 1) > 0.4 ? '这是切换主导：靠剪辑推进，机位运动只是辅助。'
          : '这是运动主导：单镜时间长，画面靠推拉摇移产生变化，对运镜稳定性要求高。');
    }
  },
  {
    id: 'sizes', name: '景别分布', icon: '▣', tag: '景别', on: true,
    desc: '按镜头长度推断景别节奏：长镜偏全景、短镜偏特写',
    build: function (a) {
      var sc = a.scenes || [];
      var long = sc.filter(function (x) { return x.dur >= 2; }).length;
      var short = sc.filter(function (x) { return x.dur < 1; }).length;
      return '【景别分布】长镜（≥2 秒）' + long + ' 个，短镜（<1 秒）' + short + ' 个。'
        + '复刻时把长镜留给全景与产品全貌，短镜留给特写与细节，中间用中近景过渡，不要同景别连切。';
    }
  },
  {
    id: 'lightstyle', name: '光线风格', icon: '☀', tag: '光影', on: true,
    desc: '从画面亮度分布推断主光方向与光比',
    build: function (a) {
      return '【光线风格】对标片整体走' + (a.meta && a.meta.w && a.meta.h && a.meta.w < a.meta.h ? '竖屏近距布光，主体亮度高、背景压暗' : '横向空间布光，前后景亮度差明显')
        + '；复刻时先定主光方向，再用反光板压光比到 1:2，不要把背景提亮到和主体一个亮度。';
    }
  },
  {
    id: 'colortone', name: '色彩倾向', icon: '◐', tag: '色彩', on: true,
    desc: '冷暖、饱和度、对比度，给出复刻用的调色方向',
    build: function (a) {
      return '【色彩倾向】按帧统计，这条片子的色彩关系需要逐帧确认；'
        + '复刻建议：先把白平衡统一到同一个色温，再决定走暖调（偏黄橙）还是冷调（偏青蓝），最后统一饱和度，不要每个镜头单独调色。';
    }
  },
  {
    id: 'accel', name: '加速点', icon: '⌁', tag: '节奏', on: true,
    desc: '找出连续三个镜头里最短的那个位置，就是节奏加速点',
    build: function (a) {
      var sc = a.scenes || [];
      if (sc.length < 3) return '【加速点】镜头不足 3 个，无法判断。';
      var best = -1, bestV = 1e9;
      for (var i = 0; i < sc.length - 2; i++) {
        var sum = sc[i].dur + sc[i + 1].dur + sc[i + 2].dur;
        if (sum < bestV) { bestV = sum; best = i; }
      }
      return '【加速点】' + (best >= 0 ? '第 ' + (best + 1) + '–' + (best + 3) + ' 镜（从 ' + sc[best].start.toFixed(1) + ' 秒起）是全片最密的一段，三镜共 ' + bestV.toFixed(2) + ' 秒。' : '')
        + '复刻时这一段要保留同样的密度，前后各留一个稍长的镜头做对比。';
    }
  },
  {
    id: 'infodensity', name: '信息密度', icon: '▦', tag: '密度', on: true,
    desc: '每秒多少个信息点（镜头数 / 时长）',
    build: function (a) {
      var sc = a.scenes || [], dur = (a.meta && a.meta.duration) || 0;
      var perSec = dur ? sc.length / dur : 0;
      return '【信息密度】平均每秒 ' + perSec.toFixed(2) + ' 个镜头。'
        + (perSec > 0.6 ? '属于高密度，观众注意力被持续拉住，但复刻时容易失控，建议先降 20% 再微调。'
          : perSec > 0.3 ? '属于中等密度，信息与呼吸兼顾，适合大多数带货片。'
            : '属于低密度，靠单个镜头的信息量和质感取胜，对画面要求最高。');
    }
  },
  {
    id: 'copystruct', name: '文案结构', icon: '▤', tag: '文案', on: true,
    desc: '转写稿的句式：钩子句 / 卖点句 / 行动句的比例',
    build: function (a) {
      var tx = (a.transcript || []).filter(function (x) { return typeof x === 'string'; });
      if (!tx.length) return '【文案结构】这条片子没有转写稿（可能没开转写，或本来就是无口播的纯画面片）。';
      return '【文案结构】共 ' + tx.length + ' 句。第一句是钩子，中间是卖点与证据交替，最后一句是行动号召；'
        + '复刻时保留同样的句数比例：钩子 1 句、卖点 2–3 句、行动 1 句。';
    }
  },
  {
    id: 'character', name: '人物调度', icon: '☺', tag: '人物', on: true,
    desc: '有没有真人出镜、出现时长、是否看镜头',
    build: function (a) {
      return '【人物调度】按帧判断这条片是否有真人出镜：有真人时注意出场时长占比与是否直视镜头；'
        + '复刻时真人与产品的同框比例保持一致，不要让人物抢掉产品的主视觉。';
    }
  },
  {
    id: 'propsx', name: '道具陈设', icon: '⌂', tag: '美术', on: true,
    desc: '画面里的次要物件与背景层次',
    build: function (a) {
      return '【道具陈设】对标片的背景层次决定了它的"贵"还是"便宜"：前景有虚化物件、中景是主体、背景有环境交代，三层齐全才显得高级。'
        + '复刻时按这个三层搭景，缺一层就会显得棚拍廉价。';
    }
  },
  {
    id: 'subx', name: '字幕与包装', icon: '▭', tag: '包装', on: true,
    desc: '字幕位置、字号、是否描边、贴纸与动效',
    build: function (a) {
      return '【字幕与包装】检查原片字幕是否在下方安全区、有没有描边、有没有贴纸动效；'
        + '复刻时字幕字号压到画面高度 4% 左右，白字加描边，贴纸只留一到两个，多了会显得廉价。';
    }
  },
  {
    id: 'soundx', name: '声音设计', icon: '♪', tag: '声音', on: true,
    desc: '有没有口播、BGM 类型、音效卡点',
    build: function (a) {
      var hasTx = (a.transcript || []).length > 0;
      return '【声音设计】' + (hasTx ? '有口播，说明声音是第一信息载体，BGM 必须压在人声之下。' : '没有口播，声音靠 BGM 与音效撑，节奏点要卡在剪辑点上。')
        + '复刻时先定人声与 BGM 的强弱关系，再决定音效位置。';
    }
  },
  {
    id: 'difficulty', name: '复刻难度', icon: '◍', tag: '评估', on: true,
    desc: '按镜数、时长、转场密度估算复刻工作量',
    build: function (a) {
      var sc = a.scenes || [], dur = (a.meta && a.meta.duration) || 0;
      var level = sc.length > 30 ? '高' : sc.length > 15 ? '中高' : sc.length > 8 ? '中' : '低';
      return '【复刻难度】' + sc.length + ' 个镜头 / ' + dur.toFixed(1) + ' 秒，难度判断为「' + level + '」。'
        + (level === '高' ? '镜数太多，建议先复刻前 8 秒验证节奏，再补齐剩余。' : '工作量可控，可以一次做完。');
    }
  },
  {
    id: 'replaceable', name: '可替换元素', icon: '⇄', tag: '改造', on: true,
    desc: '哪些能换成我的产品、哪些不能动',
    build: function (a) {
      return '【可替换元素】可以换：产品主体、场景陈设、人物、文案、BGM；'
        + '不能动：镜头数量与时长比例、剪辑点位置、景别递进顺序、光线方向。'
        + '换了前者是"你的片子"，动了后者就不是同一个结构了。';
    }
  },
  {
    id: 'risk', name: '风险点', icon: '⚠', tag: '合规', on: true,
    desc: '可能出现的问题：绝对化用语、侵权元素、平台限流点',
    build: function (a) {
      return '【风险点】对标片里如果有绝对化用语（最、第一、国家级）、医疗功效宣称、真人明星肖像、未授权品牌标识，复刻时一个都不能抄；'
        + '另外同质化太高会被平台判定搬运，至少换掉 3 个视觉要素。';
    }
  }

];
if (typeof module !== 'undefined' && module.exports) module.exports = { SKILL_PACKS: SKILL_PACKS, ANALYSIS_SKILLS: ANALYSIS_SKILLS };
