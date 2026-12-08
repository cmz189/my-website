# H3 Studio · 光幕工作台（开源版）

一个把「提示词工坊 → 视频生成 → 对标拆解」串起来的小型短视频创作工作台。
前端是静态页面，后端是一个零依赖的 Node 服务（只用 Node 内置模块），可选配公网隧道把本机工作台分享给手机或同事。

> 本项目只包含「调度层」与「界面」；真正的视频生成调用的是第三方算力平台接口（如 AutoDL 的 ComfyUI 工作流 API），**按秒计费**，请自行准备账号与 Token。

---

## 功能

| 模块 | 说明 |
|---|---|
| 提示词工坊 | 选场景、填产品，自动补齐光影/运镜/口播，一次生成多平台可用的中文提示词 |
| 视频生成 | 内嵌 H3 生成控制台（`console/`），调用工作流 API 出片，结果自动落盘到本地 |
| 对标拆解 | 上传对标视频，自动抽帧、切镜、逐镜写提示词（需配套分析服务） |
| 拆解研究所 | 结构化脚本拆解（需配套分析服务） |
| 登录白名单 | 内测阶段只允许指定手机号注册/登录 |
| 公网隧道 | 可选：Cloudflare Quick Tunnel + GitHub Pages 固定入口页 |

## 目录结构

```
studio/
  server.js            工作台主服务（默认 8899）
  guard.js             守护进程：拉起 server.js、巡检隧道
  public-keeper.js     Cloudflare Quick Tunnel 守护（可选）
  update-pages-link.js 把隧道地址写到 GitHub Pages 固定入口（可选）
  login.html           登录页
  public/              前端静态资源（app.js / engine.js / styles.css / models.json ...）
  启动.cmd / stop.cmd  Windows 启停脚本
console/
  server.py            H3 生成控制台（Python，默认 8766，零第三方 Web 依赖）
  index.html           控制台界面
docs/DEPLOY.md         部署与公网访问说明
```

## 快速开始（本机自托管）

### 1) 生成控制台（Python）

```bash
cd console
python server.py          # 默认 http://127.0.0.1:8766
```

打开页面后填入你自己的 **ComfyUI 分组 Token**（第三方算力平台），即可提交任务。
生成的成片会保存到 `output/`（路径见 `server.py` 顶部 `OUTPUT` 常量，可改）。

> 配音/OCR 等可选能力用到的 Python 包见 `console/README` 或代码内注释；核心出片只用标准库。

### 2) 工作台（Node ≥ 18）

```bash
cd studio
cp .env.example .env                 # 填 DEEPSEEK_API_KEY
cp auth.config.example.json auth.config.json   # 改成允许登录的手机号
node server.js
```

打开 <http://127.0.0.1:8899>。

`server.js` 内把三个子页面代理到：

- `/p/gen` → `http://127.0.0.1:8766`（生成控制台）
- `/p/an`  → `http://127.0.0.1:8012`（对标拆解，需自备服务）
- `/p/lab` → `http://127.0.0.1:8642`（拆解研究所，需自备服务）

不需要拆解功能时，把对应代理目标改成任意可访问地址即可。

## 公网访问（让不在同一网络的人使用）

三种方式，按成本从低到高：

1. **Cloudflare 命名隧道（推荐，需自有域名）**
   - 免费额度足够小团队使用，地址固定
   - `cloudflared tunnel login` → 建隧道 → 绑定域名 → 指向 `http://127.0.0.1:8899`
2. **VPS 直接部署**
   - 把 `studio/` 跑到云服务器上，用 Nginx/Caddy 反代 8899 并配 HTTPS
   - 生成控制台 `console/` 也部署在同一台机器（或指向远端）
3. **Cloudflare Quick Tunnel（临时地址，不保证稳定）**
   - `public-keeper.js` 已实现自动重连与地址同步
   - 注意：快速隧道有匿名限流，不适合长期公开服务

固定入口页（可选）：`update-pages-link.js` 会把当前隧道地址写入 GitHub Pages 的 `h3/target.txt`，让分享链接永久不变。详见 `docs/DEPLOY.md`。

## 成本与安全

- 视频生成按**秒**计费（不同分辨率单价不同），页面会显示预估费用；请设置预算，避免误跑长时长/高分辨率任务。
- **不要把 `.env`、`auth.config.json`、任何 Token 提交到仓库**（`.gitignore` 已忽略）。
- 公网暴露前务必开启登录白名单，并给控制台加访问口令；`server.js` 默认没有额外鉴权。

## 许可

MIT License，见 `LICENSE`。

