# 部署与公网访问

## 一、最小可用（本机）

1. `console/server.py` 起在 8766（出片控制台）
2. `studio/server.js` 起在 8899（工作台，含登录）
3. 浏览器访问 `http://127.0.0.1:8899`

## 二、让外网用户访问

### 方案 A：VPS 部署（最稳）

1. 一台云服务器（2C2G 起），安装 Node ≥ 18、Python ≥ 3.10
2. 上传本仓库，按 README 配置 `.env` 与 `auth.config.json`
3. 用 systemd / pm2 守护：`node server.js`、`python server.py`
4. 用 Caddy/Nginx 反代 8899 并自动 HTTPS：

```
# Caddyfile
studio.example.com {
    reverse_proxy 127.0.0.1:8899
}
```

> 生成控制台 8766 建议只监听 127.0.0.1，由 8899 内部代理，避免直接暴露。

### 方案 B：Cloudflare 命名隧道（地址固定，免费额度可用）

1. 安装 cloudflared，`cloudflared tunnel login`（浏览器里登录 Cloudflare 账号）
2. `cloudflared tunnel create h3studio`
3. 配置 `config.yml`：

```yaml
tunnel: <tunnel-id>
credentials-file: C:\Users\<you>\.cloudflared\<tunnel-id>.json
ingress:
  - hostname: h3.example.com
    service: http://127.0.0.1:8899
  - service: http_status:404
```

4. `cloudflared tunnel route dns h3studio h3.example.com`
5. `cloudflared tunnel run h3studio`

### 方案 C：Quick Tunnel（临时地址，不保证稳定）

`public-keeper.js` 会自动拉起 `cloudflared tunnel --url http://127.0.0.1:8899`，
把拿到的地址写入 `public-url.txt`；`update-pages-link.js` 再把它推到 GitHub Pages 固定入口页。

注意：Quick Tunnel 有匿名限流（HTTP 429），仅适合演示。

## 三、GitHub Pages 固定入口（可选）

仓库 `gh-pages` 分支的 `h3/target.txt` 存放当前隧道地址，`h3/index.html` 读取它并做线路检查。
`update-pages-link.js` 使用本机已保存的 git 凭据推送，需要：

- 本机 `git` 已能推送该仓库（credential manager 保存过凭据）
- 网络能访问 github.com（国内通常需要代理：设置 `HTTPS_PROXY`）

## 四、安全清单

- `.env`、`auth.config.json` 不入库（已在 `.gitignore`）
- 控制台 Token 填写在页面里，不写进代码
- 公网暴露前开启手机号白名单；必要时加 IP 限制/访问口令
- 定期检查 `output/` 磁盘占用
