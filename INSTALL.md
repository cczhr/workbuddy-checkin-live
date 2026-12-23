# 安装文档

从零把这套签到跑到自己的 Cloudflare 账号上。

装完之后：**Trae 和 WorkBuddy 两个平台**自动签到、签到完给你发消息、页面上能看到每个账号剩多少积分、什么时候到期。

> **使用前先读 [README 顶部的免责协议](README.md#免责协议)。**
>
> 如果不会安装：下载一个 WorkBuddy，用 DeepSeek 最新模型，把本仓库链接丢给它，让它按本文档帮你装。

---

## 前置准备

- 一个 Cloudflare 账号（免费版够用，Workers 免费额度每天 10 万次请求）
- 你想托管的那几个平台的登录方式（Trae 用抖音、WorkBuddy 用微信；WorkBuddy 也可以改用令牌登录，见下文「不想扫码时用令牌登录」）
- 一个密码管理器：`MASTER_KEY` 与 `ADMIN_TOKEN` 丢了都只能重置，没有找回途径
- 一键部署需要浏览器登录 Cloudflare；方式一需要能装 `wrangler`；方式二需要 Node.js

---

## 一键部署（首选）

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/king78big/workbuddy-checkin-live)

点按钮 → 登录 Cloudflare → 填 `ADMIN_TOKEN`（页面登录密码）、`MASTER_KEY`（加密密钥，下方有生成方法）、`GH_PAT`（双通道，可选）→ 部署完成。KV 命名空间会**自动创建并绑定**，不用手动建。

---

## 方式一：`wrangler deploy --no-bundle`（手动）

`wrangler.toml` 已声明好唯一的 `KV` 绑定（id 留空，部署时自动创建）与 `[vars]`、Cron，改好自己的 Worker 名字后部署：

```bash
npm i -g wrangler
wrangler login
# KV id 留空即可，Cloudflare 会自动创建命名空间并绑定；
# 如需手动指定：wrangler kv namespace create KV，再把返回 id 填进 wrangler.toml
wrangler secret put ADMIN_TOKEN
wrangler secret put MASTER_KEY
wrangler secret put GH_PAT
wrangler deploy --no-bundle
```

> **`--no-bundle` 必须加**：`worker.js` 已经是打包产物，再让 esbuild 处理一遍只会引入风险。

---

## 方式二：`wb_deploy.mjs`（备选，纯 fetch，不需要 wrangler）

脚本是纯 fetch，读取环境变量后调用 Cloudflare API 上传 `worker.js`（附带绑定与 plain text 变量）。

需要以下环境变量（缺任何一个脚本都会报错退出）：

| 环境变量 | 必需 | 说明 |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | ✅ | Cloudflare API 令牌 |
| `CLOUDFLARE_ACCOUNT_ID` | ✅ | 账户 ID，在 Cloudflare 控制台右侧栏可复制 |
| `CLOUDFLARE_KV_NAMESPACE_ID` | ✅ | KV 命名空间 `KV` 的 id |

> 代码只用 `env.KV` 一个绑定（`trae:` / `wb:` 前缀隔离），脚本也只声明这一个，不再需要 `TRAE_KV` / `WB_KV`。

```bash
export CLOUDFLARE_API_TOKEN='<你的令牌>'
export CLOUDFLARE_ACCOUNT_ID='<你的账户 id>'
export CLOUDFLARE_KV_NAMESPACE_ID='<KV id>'
node wb_deploy.mjs
```

Windows PowerShell 等价写法：

```powershell
$env:CLOUDFLARE_API_TOKEN='<你的令牌>'
$env:CLOUDFLARE_ACCOUNT_ID='<你的账户 id>'
$env:CLOUDFLARE_KV_NAMESPACE_ID='<KV id>'
node wb_deploy.mjs
```

> `wb_deploy.mjs` 会检查 PUT 响应状态，失败时打印 HTTP 状态与响应体并以退出码 1 结束，可直接接 CI。

脚本只上传脚本本身（不负责建 KV 命名空间、不负责配 Secret），所以 KV 命名空间要先用 wrangler 建好，Secret（`ADMIN_TOKEN`、`MASTER_KEY`、`GH_PAT`）要在控制台或 wrangler 配好：

```bash
npm i -g wrangler
wrangler login
wrangler kv namespace create KV
wrangler secret put ADMIN_TOKEN
wrangler secret put MASTER_KEY
wrangler secret put GH_PAT
```

> 建好的 KV id 填进 `CLOUDFLARE_KV_NAMESPACE_ID`。

---

## 生成密钥

生成 `MASTER_KEY`（浏览器按 F12 → Console → 粘贴执行）：

```js
btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
```

输出一定是 **44 个字符、以 `=` 结尾**。把它存进密码管理器。

- `MASTER_KEY`：加密所有账号令牌的钥匙，**丢失 = 全部重新扫码，泄露 = 别人解得开你的令牌**。
- `ADMIN_TOKEN`：控制台登录密码 + 管理接口鉴权，自行设置，建议 16 位以上，别和别的服务共用。

---

## 登录并添加账号

打开你的 Worker 域名（`https://<名字>.<子域>.workers.dev`），输入 `ADMIN_TOKEN` 登录。

### Trae（抖音扫码）

点「添加账号」→ 抖音扫码确认 → 浏览器会跳到一个打不开的 `127.0.0.1` 页面（正常）→ 复制地址栏**整段链接** → 回控制台粘到右侧输入框（粘贴即生效）。

> 粘的是扫码之后那个 `127.0.0.1:xxxx/...` 的地址，不是前面授权页的地址。

### WorkBuddy（微信扫码）

点「添加账号」→ 新窗口打开官方登录页 → 微信扫码确认 → 账号自动出现，窗口自动关闭。二维码约 5–6 分钟有效。

> 官方登录页禁止被内嵌，所以开的是新窗口。

### WorkBuddy（不想扫码时用令牌登录）

扫码要动手机、二维码还有 5–6 分钟时限；批量导入或手机不在手边时，改用 WorkBuddy 面板右侧那张「**令牌登录 · WorkBuddy**」卡片。

1. 先在官网登录（国内版 `copilot.tencent.com`，国际版 `www.workbuddy.ai`），拿到 `access_token` / `refresh_token`。
2. 把 token 的 JSON 整段粘进卡片里的文本框。
3. 点「导入账号」，等状态提示逐个报结果（`✅ 新增` / `✅ 已更新` / `❌ 原因`）。

支持的粘法：

- 单个对象：`{"access_token":"...","refresh_token":"..."}`
- 对象数组：`[{...},{...}]`，一次导入多个账号
- Chrome 扩展导出的整段 `auth_raw` 原样 JSON（含 `auth.auth` / `account` 嵌套）
- 不是合法 JSON 也行，会按换行 / 逗号 / 分号切开逐段尝试
- 只有 `access_token`、没有 `refresh_token` 也能录入

导入成功后会自动清掉余额缓存并刷新列表和趋势图，不用手动刷新页面。

> 有 `refresh_token` 的账号是 refresh 模式，Worker 会自己续期；只有 `access_token` 的是 token 模式，过期后要重新粘一次。想长期完全免维护，还是用扫码。

---

## 配置通知（可选但强烈建议）

控制台右上角「通知」按钮，三种通道可同时开：

**Telegram**
1. 找 [@BotFather](https://t.me/BotFather) 发 `/newbot`，拿到 Bot Token
2. 给你的 bot 发一条消息，然后访问 `https://api.telegram.org/bot<TOKEN>/getUpdates`，取 `chat.id`

**QQ 机器人**
需要 AppID、Secret、openid（C2C 私聊）。

**pushplus 推送加**（国内微信推送推荐）
1. 打开 [pushplus.plus](https://www.pushplus.plus/)，微信扫码登录
2. 在「个人中心」复制你的 token，填到「Token」一栏并勾选启用
3. 模板默认 `txt`（纯文本，保留签到报告换行），也可选 `html` / `markdown` / `json`
4. 标题、群组码、发送渠道、渠道码均可选，留空即一对一推送到微信（默认 `wechat` 渠道）
5. 也可通过可选环境变量 `PUSHPLUS_TOKEN`（及 `PUSHPLUS_TITLE` / `PUSHPLUS_TEMPLATE` / `PUSHPLUS_TOPIC` / `PUSHPLUS_CHANNEL` / `PUSHPLUS_OPTION`）预置，控制台保存后改存到 KV

填完点「测试」，收到就说明通了。配置用 `MASTER_KEY` 加密后存在 KV 的 `notify:config`，不落明文。

> QQ 官方机器人有主动消息配额，配额用完那条推不出去。看重「每天必达」就让 Telegram 或 pushplus 当主通道。

---

## 验证装好了

把 `<域名>` 和 `<密码>` 换掉：

```bash
# 1. 服务活着吗
curl -H "X-Admin-Token: <密码>" https://<域名>/api/ping

# 2. 余额能不能拿到（第一次会慢 1-3 秒，要真去两个平台查）
curl -H "X-Admin-Token: <密码>" "https://<域名>/api/balance?force=1"

# 3. 手动跑一次签到并写快照
curl -X POST -H "X-Admin-Token: <密码>" https://<域名>/api/snapshot

# 4. 看历史
curl -H "X-Admin-Token: <密码>" "https://<域名>/api/history?days=7"
```

第 2 步返回里每个平台的 `total` 应该和页面顶部的合计一致。第 4 步的 `notify` 里能看到上次通知的时间和 `ok`。

**最后一步验证定时真的会发**：等一次 Cron 到点，看手机有没有响，或查 `/api/history` 里 `notify.ts` 的时间戳变没变。

如果走的是令牌登录，也可以直接用接口确认粘的 token 能不能用：

```bash
curl -X POST -H "X-Admin-Token: <密码>" -H "Content-Type: application/json" \
  -d '{"text":"{\"access_token\":\"...\",\"refresh_token\":\"...\"}"}' \
  https://<域名>/wb/api/login/token
```

返回 `{ok, imported, total, results}`，`results` 里每个账号都带 `ok` / `msg` / `label` / `region` / `dup`。

---

## 升级与回滚

### 回滚

Worker 支持版本回滚，不需要另存旧文件：

```bash
wrangler versions list     # 找到要回退的版本 ID
wrangler rollback <version-id>
```

也可在 Cloudflare 控制台 Worker → Deployments → 选历史版本 → Rollback。

### 升级

改完 `worker.js` 后重新部署即可（两种方式任选）：

```bash
wrangler deploy --no-bundle
# 或
node wb_deploy.mjs   # 记得先设好环境变量
```

> `worker.js` 是打包产物，「升级」就是直接替换这个文件后重新部署，不需要任何构建或补丁步骤。

> 当前文档对应 **v3.0.1**（`package.json` 的 `version` 与页面里的 `BUILD` 常量都是 `3.0.1`）。从 v2.0.0 升上来只需替换 `worker.js` 重新部署，`KV` 结构和已有的 `MASTER_KEY` 都不用动，账号也不用重新登录；新增的 WorkBuddy 令牌登录是纯增量功能。

---

## 装错了怎么查

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 打开页面提示「未绑定 KV」 | 没加 `KV` binding，或变量名拼错 | Settings → Variables and Secrets 检查，变量名必须正好是 `KV` |
| 账号全部「令牌失效」 | `MASTER_KEY` 被改过 | 删掉账号重新扫码；确认 `MASTER_KEY` 没被换 |
| 令牌登录提示「没解析出账号」 | 粘的内容里没有 `access_token`，或字段名不对 | 确认 JSON 里有 `access_token`，字段名不要改；实在不行按换行一行一个粘 |
| 令牌登录报「access_token 已过期且 refresh_token 不可用」 | 只粘了过期的 `access_token` | 重新登录官网取新的，或改用扫码 |
| 定时跑完没收到通知 | 通知没配 / QQ 配额用完 / 平台接口挂了 | 页面上看「通知 HH:MM 失败」，有就是发出去了被拒收 |
| 余额显示 `—` | 该平台接口这次失败了 | 点右上角时间强制刷新；还不行看 `/<平台>/api/probe` 的原始返回 |
| 页面能开但签到全失败 | 平台改了接口 | 用 `/trae/api/probe`、`/wb/api/probe` 看上游返回什么 |
| 部署后报 `SyntaxError` | 粘的代码被截断，或被构建工具二次处理 | 重新完整粘贴；别用 `wrangler deploy` 不带 `--no-bundle` |
| `wb_deploy.mjs` 直接退出 | 缺必需环境变量 | 对照上面的环境变量表补齐，尤其是三个 `*_NAMESPACE_ID` |

---

## 安全提醒

- `ADMIN_TOKEN` 是唯一入口密码，**别用弱密码**，别和别的服务共用
- `MASTER_KEY` 丢失 = 全部重新扫码；泄露 = 别人解得出你的账号令牌，同样严重
- 账号令牌在 Worker 内存里必然有一刻是明文——用不用取决于你信不信自己这套部署
- 非官方工具，平台接口随时可能变；签到行为可能违反服务条款，**账号风险自负**
- 多账号、批量跑更容易触发风控，建议只给自己的账号用
