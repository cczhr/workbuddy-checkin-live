# Trae + WorkBuddy 每日签到 · Cloudflare Worker（增强版）

把 **Trae** 和 **WorkBuddy** 两个平台的每日签到搬到云端：不用开电脑、不用装客户端、不用守时间。各登录一次把账号托管进去，之后 Worker 自己续期令牌、按时签到，签完给你发消息，页面上还能看到每个账号剩多少积分、什么时候到期。

全部代码在 `worker.js` 一个文件里，是打包产物，没有构建步骤、没有运行时依赖。

 **与原版的区别**

 **+** 增加了更详细的积分显示

 **+** 增加原版没有的WorkBuddy国际版签到

 **+** 增加了账号access_token登录

 **+** WorkBuddy账号封禁和限流显示（trae很快上线）

 **+** 增加了积分曲线更直观的展示了积分用量

 **-** 删除了Qoder相关代码和显示因为Qoder已停止免费送积分

token登录主要是为了方便接码获取到的账号[e接码](ejiema.com) [token获取器](https://github.com/king78big/workbuddy-token-get)

 **我正在使用的好用插件**

[WorkBuddy接入DSH插件](https://github.com/dingminhua/dsh-connect-workbuddy)

[trae接入DSH插件](https://github.com/dingminhua/dsh-connect-trae)

[dsh内置clash插件](https://github.com/king78big/dsh-clash-online) （虽然是我自己写的但是用WorkBuddy国际版时不翻墙不能用）


WorkBuddy和trae限流和账号封禁部分代码来自
[WorkBuddy接入DSH插件](https://github.com/dingminhua/dsh-connect-workbuddy)
[trae接入DSH插件](https://github.com/dingminhua/dsh-connect-trae)


> **🔎 在线演示：https://king78big.github.io/workbuddy-checkin-live/**
> 和部署后的控制台**是同一份界面**（同一套 HTML/CSS/渲染逻辑），只是把后端换成了浏览器里的模拟数据。不用部署、不用登录，随便填个密码就进得去，签到、改名、删号、通知设置都能真的点。数据只存在你自己浏览器里（左下角有「重置」），不发任何网络请求，不含任何真实账号信息。

> **一键部署（推荐）：**

**固定版本（推荐，本次发布 = v3.0.10）：**

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/king78big/workbuddy-checkin-live/tree/release-v3.0.10)

上面这个按钮拉的是 `release-v3.0.10` 分支，内容锁死在本版本，上游后续改动不会影响你部署出来的东西。

想始终跟最新代码（含之后的修复）就用这个：

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/king78big/workbuddy-checkin-live)

> 两个按钮现在部署出来的东西完全一样（`release-v3.0.10` 与 `main` 指向同一个提交），区别只在于固定版本按钮把代码钉住，不会随仓库后续变化。

点上面的按钮 → 登录 Cloudflare → 填 `ADMIN_TOKEN`（页面登录密码）、`MASTER_KEY`（加密密钥，下方有生成方法）和 `GH_PAT`（双通道，可选）→ 部署完成。KV 命名空间会**自动创建并绑定**，不用手动建。

> **使用前必读：本页底部的「免责协议」。** 这是非官方工具，接口均为逆向所得，账号风险自负。
>
> 想手动部署、或控制每个细节？看 [INSTALL.md](INSTALL.md)。
>
> 本项目基于 [ggzhzc/workbuddy-trae-checkin](https://github.com/ggzhzc/workbuddy-trae-checkin) 的部署产物做增强，不是原作的发布版。原作未声明开源许可，相关权利归原作者；如原作者提出异议，本项目将立即下架。

---

## 支持的平台

|        | Trae          | WorkBuddy     |
| ------ | ------------- | ------------- |
| 加账号   | 抖音扫码          | 微信扫码 / 令牌登录   |
| 签到内容  | 每日积分领取        | 每日签到          |
| 列表显示  | 剩余积分、真实到期时间    | 剩余积分、真实到期时间    |

两个平台共用一套部署、一套 `KV`，数据按 `trae:` / `wb:` 前缀隔离。

---

## 界面预览

下面的截图全部来自上面那个在线演示站，账号和积分都是演示数据。

| 登录 | 控制台 |
| --- | --- |
| ![登录](docs/screenshots/01-login.png) | ![控制台](docs/screenshots/02-dashboard.png) |

**账号与签到状态**（Trae）：

![Trae 账号](docs/screenshots/03-accounts-trae.png)

**账号与签到状态**（WorkBuddy，带连签天数与本期余量）：

![WorkBuddy 账号](docs/screenshots/04-accounts-wb.png)

**通知设置**（Telegram / QQ 机器人 / pushplus 推送加，已保存的密钥回显为「已配置 ·尾4位」）：

![通知设置](docs/screenshots/05-notify.png)

---

## 功能特性

1. **自动签到**：Cron 定时跑，或手动点「全部签到」、打 `/cron`、`/api/run-all`，同一套 `runAll()` 链路，签完必发汇总通知。
2. **令牌登录（v3.0.1 新增）**：不想扫码时，把 `access_token` / `refresh_token` 的 JSON 直接粘进 WorkBuddy 面板右侧的「令牌登录」卡片，点「导入账号」即可，支持一次粘多个账号。详见下方[令牌登录](#令牌登录workbuddy)。
3. **每账号剩余积分 + 到期时间**：直接查平台资源接口，显示「还有余额的包里最早过期的那一个」，点开行内明细可看全部积分包。WorkBuddy 的剩余积分按 `get-user-resource-summary` 返回的 `CycleRemainCapacity`（实时剩余）统计，国内版与国际版两个入口的账号统一展示。
4. **到期提醒**：剩余不足 15 天的积分包标记为黄色，不足 3 天标红为紧急。
5. **剩余积分趋势**：每轮签到后把当日数据写进 KV `hist:log:{trae|wb}`，滚动保留 120 天，前端读取最近 7 天，画剩余积分变化曲线并列出各账号当前余额。
6. **通知结果可见**：支持 Telegram / QQ 机器人 / pushplus 推送加三种渠道，可同时开启；每次通知结果写进 KV `notify:last`，页面右上角显示「通知 HH:MM 已发 / 失败」。
7. **双保险 GitHub 通道**：Worker 每次定时跑完，还会触发另一个仓库的 GitHub Actions workflow（见下文 Secrets 说明）。

---

## 令牌登录（WorkBuddy）

扫码要用手机、二维码还会在 5–6 分钟后失效；有些时候手边只有一个能复制文本的环境，或者要一次性导入十几个账号。WorkBuddy 面板右侧新增了一张「**令牌登录 · WorkBuddy**」卡片，用粘贴 token 的方式替代扫码。

### 怎么用

1. 正常登录 WorkBuddy 官网（国内版 `copilot.tencent.com` / 国际版 `www.workbuddy.ai`），从浏览器 DevTools 或你手上的导出文件里拿到 `access_token` / `refresh_token`。
2. 回到控制台 WorkBuddy 面板，把内容**整段**粘进卡片里的多行文本框。
3. 点「导入账号」，下面那行状态提示会逐个账号给出结果：`✅ 昵称（新增）`、`✅ 昵称（已更新）` 或 `❌ 昵称：原因`。

导入成功后会自动清空余额缓存 `bal:cache`，并刷新账号列表和趋势图，不用手动刷新页面。

### 支持的输入格式

| 格式 | 示例 |
| --- | --- |
| 单个对象 | `{"access_token":"...","refresh_token":"..."}` |
| 对象数组（一次导入多个账号） | `[{...},{...}]` |
| Chrome 扩展导出的整段 `auth_raw` 原样 JSON | 内含 `auth.auth` / `account` 嵌套结构，会自行下钻取值 |
| 不合法 JSON 的碎文本 | 按换行、逗号、分号切开，逐段尝试 |
| 只有 `access_token` | 没有 `refresh_token` 也能录入 |

最小可用的一条：

```json
{"access_token":"eyJhbGciOi...","refresh_token":"..."}
```

一次导入两个：

```json
[
  {"access_token":"eyJ...","refresh_token":"..."},
  {"access_token":"eyJ...","refresh_token":"..."}
]
```

### 背后做了什么

- 接口是 `POST /wb/api/login/token`，body 为 `{"text":"<你粘贴的内容>"}`，返回 `{ok, imported, total, results:[{uid,nickname,ok,msg,id,label,region,dup}]}`。
- 解析出账号后，依次尝试**国内版（cn）/ 国际版（intl）**两个区域验证令牌。
- 能换到 `refresh_token` 的记为 **refresh 模式**，之后可以自动续期；只有 `access_token` 且尚未过期的记为 **token 模式**，到期后需要重新粘贴。
- 成功后用 `/v2/accounts` 补全 uid / uin / 昵称。
- 按 uid 或令牌尾部查重：已经存在的账号**更新**而不是新增一条。
- `access_token` 会缓存进加密存储，下次签到先用缓存（没过期就省一次刷新），过期后再用 `refresh_token` 续期。

> token 模式没有 `refresh_token`，只是「能用到现在这个 `access_token` 过期为止」；想要长期免维护，请优先用扫码登录，或粘贴里带上 `refresh_token`。

---

## 架构与数据存储

- **单文件**：`worker.js` 是打包产物，直接部署，不能再交给 esbuild 二次打包。
- **两个平台模块**：`Trae`、`WorkBuddy` 两个模块各自处理登录态、令牌续期与签到；顶层 `index_default` 统一鉴权、调度、发通知、写快照。
- **KV 存储（统一 `env.KV` + 前缀）**：
  - `trae:*` / `wb:*`：各平台账号、登录态
  - `bal:cache`：余额缓存（2 分钟）
  - `hist:log:trae` / `hist:log:wb`：120 天签到历史
  - `notify:config` / `notify:last`：通知配置与最近结果
  - `daydone:*`：当日幂等标记（已签则跳过，不重复发通知）
- **加密**：账号令牌用 `MASTER_KEY` 经 HKDF-SHA256 派生子密钥后 AES-GCM 加密存进 KV，不落明文。
- **密钥的真相**：代码里 `traeEnv()` / `wbEnv()` 分别把 `TRAE_MASTER_KEY` / `WB_MASTER_KEY` 填成同一个 `env.MASTER_KEY`，`kvFor()` 也统一走 `env.KV` 加前缀。所以**实际生效的加密密钥只有一个 `MASTER_KEY`、存储只有一个 `KV` 命名空间**，不需要任何 `TRAE_*` / `WB_*` 之类的额外绑定或密钥。

---

## 环境要求

- 一个 Cloudflare 账号（免费版够用，Workers 免费额度每天 10 万次请求）
- 一键部署：只需浏览器登录 Cloudflare
- 方式一（wrangler）：本机能装 `wrangler`（通过 npm/pnpm）
- 方式二（`wb_deploy.mjs`）：本机有 Node.js
- 一个密码管理器：`MASTER_KEY` 与 `ADMIN_TOKEN` 丢了都只能重置

---

## 部署步骤

首选顶部的一键部署按钮；想手动控制细节，用下面的 wrangler 方式。两种方式部署的都是同一个 `worker.js` 打包产物。

### 方式一：`wrangler deploy --no-bundle`（手动）

`wrangler.toml` 已声明好唯一的 `KV` 绑定（id 留空，部署时自动创建）与 `[vars]`、Cron，改好自己的 Worker 名字后直接部署：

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

### 方式二：`wb_deploy.mjs`（备选，纯 fetch，不需要 wrangler）

脚本读取环境变量并调用 Cloudflare API 上传脚本，需要这些环境变量：

| 环境变量 | 必需 | 说明 |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | ✅ | Cloudflare API 令牌 |
| `CLOUDFLARE_ACCOUNT_ID` | ✅ | 账户 ID，在 Cloudflare 控制台右侧栏可复制 |
| `CLOUDFLARE_KV_NAMESPACE_ID` | ✅ | KV 命名空间 `KV` 的 id（`wrangler kv namespace create KV` 获取） |

> 代码只使用 `env.KV` 一个 KV 绑定，不再需要 `TRAE_KV` / `WB_KV`。KV 命名空间与 Secret 需先建好，详见 [INSTALL.md](INSTALL.md)。
>
> 脚本除 `KV` 外还会声明 `SELF_ORIGIN`（自有域名）和 `SELF`（`service` 类型的 Service Binding，指向自己）。**这两个绑定不能省**：签到是按账号逐个分派到独立 invocation 执行的，自调用必须走 Service Binding，因为 Cloudflare 不允许一个 Worker 用 `fetch` 打自己同 zone 的域名（错误 1042）。少了它们，账号一多就会撞上单次 invocation 的 subrequest 上限（免费计划 50 次）。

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

> `wb_deploy.mjs` 会检查 PUT 响应状态：失败时打印 HTTP 状态与响应体，并以退出码 1 结束，可直接接 CI。

### 部署前自检：`node tools/check-page.mjs`

`worker.js` 里的整个前端是包在一个模板字符串（`var PAGE = \`...\``）里的。这带来一个隐蔽的坑：页面脚本里写 `'\n'`，模板字符串会先把它解析成**真正的换行符**，输出到浏览器的 HTML 就变成 `'` + 换行 + `'`，整段脚本语法错误、页面上所有按钮点了都没反应。而这时 `node --check worker.js` 依然通过，因为它检查的是 Worker 后端，不是页面脚本。

每次改完前端、部署前跑一次：

```bash
node tools/check-page.mjs
```

它会做三件事，任何一项失败都以退出码 1 结束：

1. 把 `worker.js` 里的 `PAGE` 模板字符串真正渲染成 HTML，逐个 `<script>` 块做语法校验（等价于 `node --check`）；
2. 同样校验 `docs/index.html` 的全部脚本；
3. 扫描 `PAGE` 模板内是否还有会被误解析的裸 `\n`（应写成 `\\n`）。

---

## Secrets 与变量说明

### Secrets

| Secret | 必需 | 说明 |
| --- | --- | --- |
| `ADMIN_TOKEN` | ✅ | 控制台登录密码 + 管理接口鉴权，自行设置，建议 16 位以上 |
| `MASTER_KEY` | ✅ | 唯一实际生效的加密密钥：32 字节随机值的 base64（44 字符，`=` 结尾），加密所有账号令牌。**丢失 = 全部重新扫码** |
| `GH_PAT` | ✅（用于双通道） | GitHub Personal Access Token，触发另一个仓库的 Actions workflow |
| `CRON_SECRET` | 可选 | `/cron` 独立鉴权密钥。**未配置时 `/cron` 直接返回 500，不再回退 `ADMIN_TOKEN`**；定时触发的 `scheduled` 不受影响 |
| `PUSHPLUS_TOKEN` | 可选 | pushplus 推送加 token，用于预置通知渠道；更推荐在控制台右上角「通知」里填写 |

`ADMIN_TOKEN` / `MASTER_KEY` / `GH_PAT` 连同 `KV` 绑定，与 `package.json` 的 `cloudflare.bindings` 一致；`.dev.vars.example` 还包含可选的 `PUSHPLUS_*` 变量。

生成 `MASTER_KEY`（浏览器 F12 → Console）：

```js
btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
```

结果一定是 **44 个字符、以 `=` 结尾**。

### 文本变量（vars）

| 变量 | 值 | 说明 |
| --- | --- | --- |
| `GH_REF` | `main` | 触发 workflow 的分支 |
| `GH_REPO` | `king78big/workbuddy-daily-actions` | 被触发的 GitHub 仓库 |
| `GH_WORKFLOW` | `workbuddy.yml` | 被触发的 workflow 文件名 |
| `PUSHPLUS_TITLE` | `签到完成` | pushplus 消息标题（可选） |
| `PUSHPLUS_TEMPLATE` | `txt` | pushplus 模板：`txt` / `html` / `markdown` / `json` |
| `PUSHPLUS_TOPIC` | 空 | pushplus 群组编码（可选，留空一对一推送给自己） |
| `PUSHPLUS_CHANNEL` | 空 | pushplus 发送渠道（可选，留空默认 `wechat`） |
| `PUSHPLUS_OPTION` | 空 | pushplus 渠道配置编码（可选） |

Worker 的 `scheduled` 每次跑完签到后，会通过 `GH_PAT` 调用 GitHub Actions `dispatches` 接口触发 `king78big/workbuddy-daily-actions` 的 `workbuddy.yml`（`/trigger-github` 接口也可手动触发）。

### KV 命名空间绑定

`wrangler.toml` 只声明一个 KV 绑定：`KV`（id 留空，部署时自动创建）。代码统一走 `env.KV` 加前缀（`trae:` / `wb:`）隔离数据，不再需要 `TRAE_KV` / `WB_KV` 等额外绑定。

### 自调用绑定（`SELF_ORIGIN` + `SELF`）

除了 `KV`，还需要两个绑定：

| 类型 | 名称 | 值 | 作用 |
| --- | --- | --- | --- |
| `plain_text` | `SELF_ORIGIN` | 例如 `https://work.king1337.xyz` | 自己的真实域名。Cron 触发时 `request.url` 的主机是 `cron.internal` 这类伪域名，直接 fetch 会失败，需要用它兜底 |
| `service` | `SELF` | 自己的 Worker 名（如 `workbuddy-checkin`） | 自调用通道。Cloudflare 禁止 Worker 用 `fetch` 打自己同 zone 的域名（错误 1042），只能用 Service Binding |

**为什么需要自调用**：账号多起来之后，单次 invocation 跑完全部账号会撞上 subrequest 上限（免费计划每次调用 50 个）。现在「全部签到」和「刷新余额」都是把每个账号分派到**独立的 invocation** 里跑，各自单独计算配额。缺了这两个绑定，分派会整体失败并退回旧的串行模式，账号一多就必然超限。

---

## 接口列表

鉴权方式：管理接口用 `X-Admin-Token` 请求头（或 `Authorization: Bearer <token>`）；`/cron` 用 `X-Cron-Secret` 请求头。**两者都不再接受 URL 查询参数**，密钥不会出现在访问日志和浏览器历史里。

| 路径 | 方法 | 鉴权 | 说明 |
| --- | --- | --- | --- |
| `/` 或 `/index.html` | GET | 页面内登录 | 控制台页面 |
| `/cron` | GET | Cron Secret | 手动触发全量签到（当日已签则幂等短路） |
| `/oauth/callback` | GET | 无 | Trae OAuth 回调 |
| `/oauth/probe` | GET | 无 | 探针，返回 `ok` |
| `/api/ping` | GET | ADMIN_TOKEN | 存活检查 |
| `/api/run-all` | POST | ADMIN_TOKEN | 手动全量签到（`?force=1` 强制） |
| `/api/balance` | GET | ADMIN_TOKEN | 各平台余额（`?force=1` 强制刷新，默认 2 分钟缓存） |
| `/api/history` | GET | ADMIN_TOKEN | 签到历史（`?days=N`）与最近通知状态 |
| `/api/snapshot` | POST | ADMIN_TOKEN | 写当日快照 |
| `/api/notify` | GET/POST | ADMIN_TOKEN | 读取 / 保存通知配置 |
| `/api/notify/test` | POST | ADMIN_TOKEN | 发送测试通知 |
| `/qq/openid-helper.mjs` | GET | 无 | QQ openid 辅助脚本 |
| `/trae` 或 `/wb` | GET | 无 | 302 重定向回首页 |
| `/trae/*` | * | 子模块自行鉴权 | 转发 Trae 平台接口（含 `/trae/api/run`） |
| `/wb/*` | * | 子模块自行鉴权 | 转发 WorkBuddy 平台接口（含 `/wb/api/login/token` 令牌登录） |
| `/trigger-github` | GET/POST | ADMIN_TOKEN | 触发 GitHub Actions workflow |
| 其它 | * | — | 返回 `{"error":"not found"}` 404 |

---

## 定时任务（Cron）

Cloudflare Cron **只认 UTC**，换算为 **北京时间 = UTC + 8**。`wrangler.toml` 默认已配：

| Cron | 北京时间 |
| --- | --- |
| `10 0 * * *` | 08:10 |

想一天跑多次可再加（每跑一次发一条通知）：

| Cron | 北京时间 |
| --- | --- |
| `10 0 * * *` | 08:10 |
| `17 4 * * *` | 12:17 |
| `37 15 * * *` | 23:37 |

配置位置：Worker → Settings → Triggers → Cron Triggers。签到接口幂等，多跑不会重复加分，但每次都会发一条通知；不想一天收多条，只留 `10 0 * * *` 即可。

---

## 常见问题

**定时任务为什么不发通知？**
先看页面右上角有没有「通知 HH:MM 失败」：有就是发出去了但对方拒收（QQ 配额用完等），没有就是没跑或没配通知。

**余额和客户端显示的差几十？**
接口返回的是实时值，页面有 2 分钟缓存（点右上角时间强制刷新）。WorkBuddy 的剩余积分取自 `get-user-resource-summary` 的 `CycleRemainCapacity`（实时剩余），不再用初始容量，所以详情里不会再出现吃掉一部分后仍显示满额的情况。点开账号行看积分包明细，能对上是哪一个包。

**令牌登录和扫码，我该用哪个？**
长期托管优先扫码（有 `refresh_token`，Worker 自己续期，基本不用管）。扫码不方便、或要批量导入时用令牌登录；只粘了 `access_token` 的账号到期就得再粘一次。

**趋势图为什么只有一条线/一个点？**
历史是每天签到后写进 `hist:log:{trae|wb}` 的，新加的账号第一天还没历史，先显示当前余额，并提示「从今天开始记录，每日签到后自动累积」。跑过几轮就有了。

**`MASTER_KEY` 丢了会怎样？**
所有账号令牌解不开，等同于全部重新扫码。没有后门，找不回来。

**为什么只有一个 `MASTER_KEY`？**
代码里 `traeEnv()` / `wbEnv()` 都把平台子模块的 `*_MASTER_KEY` 填成同一个 `env.MASTER_KEY`，所以只需维护一个加密密钥。

---

## 免责协议

**使用本项目前请完整阅读。继续使用即视为无条件接受以下全部条款。**

1. **本项目与官方无关。** 与 Trae、WorkBuddy 及其任何关联公司、运营方均无任何关系，未获授权、未获认可、未获背书。名称仅用于描述功能对象。
2. **所有接口均为逆向所得。** 平台方随时可能修改接口、加密方式或风控策略，导致功能失效、账号异常或数据丢失，本项目不对可用性与稳定性作任何承诺。
3. **账号风险自负。** 自动签到、领取积分等行为可能违反平台服务条款，可能导致限流、清空积分、封禁账号。使用即视为你自愿承担全部后果，作者不承担任何责任。
4. **密钥与数据由你自行保管。** 所有账号令牌加密后存放在你自己的 Cloudflare KV 中，`MASTER_KEY` 一旦丢失无法找回。作者无法访问、不会收集、也无能力恢复你的任何数据。
5. **不作任何担保。** 本软件按「现状」提供，不附带任何明示或暗示的担保。因使用或无法使用本软件导致的任何直接、间接、附带、惩罚性损失，作者一律不承担责任。
6. **上游归属。** 核心代码来自 [ggzhzc/workbuddy-trae-checkin](https://github.com/ggzhzc/workbuddy-trae-checkin)，本项目是在其部署产物上做的增强，非原作者发布版。原作未声明开源许可，相关权利归原作者；如原作者提出异议，本项目将立即下架。
7. **禁止商用与售卖。** 不得将本项目或其修改版用于售卖、付费代部署、引流收费等商业用途，不得移除本免责协议。
8. **合规义务在使用者。** 你需自行确认所在地区法律与平台条款允许此类自动化操作，因违规产生的法律责任由你承担。

**不接受以上条款，请立即停止使用并删除本项目全部内容。**

---

## 变更日志

### v3.0.10

- **修复：余额主行的「剩余 N 天」终于等于真实可用时间。** v3.0.9 的变更日志写的是「主行给全部积分彻底归零的时间」，但代码里 `liveExpText()` 仍然拿最早一批的 `expireAt` 去算，`lastExpireAt` 算出来又被丢掉。结果一个 1159.39 分的账号（其中 9.39 分 17.5 天后到期、1150 分 30 天后才到期）主行显示「17 天」，和实际能用到 30 天对不上。现在主行一律取 `lastExpireAt`（一年内最晚一批还有余额的包），算出来就是 30 天；没时间戳的老快照走 `lastDays` 兜底，也不会再退回最早一批。
- **修复：兜底路径把「最早一批」当成了全部积分到期。** `balExpText()` 在没有绝对时间戳时会退回服务端的 `days`（最早一批），现在改为优先用 `lastDays`，并且不再拼「17 天→30 天」这种把主行撑破的区间——行内只留一个数，`最早 / 最晚` 两个时刻放展开区与悬浮提示里。
- **修复：在线演示页（GitHub Pages）口径同步，并自己往下走。** 演示页的 `balance()` 之前没有 `lastDays / lastExpireAt`，主行永远显示最早一批；现在按每包最晚到期时间补出 `lastDays`，并且加了 15 秒定时器按绝对时间戳重算文案——页面挂着不动时天数会继续减少，不再停在打开那一刻。
- 新增 `tools/test-expiry-text.mjs`：直接从 `worker.js` 里抠出真实函数做断言（真实账号、单批、紧急/预警档、全过期、长期、老快照、秒级时间戳等 11 项），防止这条口径再被改回去。
- 版本号 / `BUILD` 常量均为 `3.0.10`。

### v3.0.9

- **修复：剩余积分时间不再是「最早一批到期」而是真实可用时间。** 积分是分批到期的（例如某账号共 1159.9 分，其中只有 9.88 分在 18 天后到期，剩下 1150 分要 30 天后才到期）。以前主行直接写最早那批的倒计时，看上去像「18 天后积分全没了」。现在主行给的是**全部积分彻底归零的时间**，展开区同时列出「最早 2027-01-01 19:24 · 最晚 2027-01-14 08:10」，两个时刻都摆出来，谁也不骗。
- **修复：剩余时间区间挤成一行溢出、撑出横向滚动条。** 区间文案改为紧凑格式（`18 天→30 天`，不足一天的那一头才带小时），时间列宽改成可收缩（`minmax()`），移动端断点同步收窄，长文案走省略号，`title` 里仍是完整信息。
- **修复：即将到期提示条同样改用天数表述**，和主列表口径一致，不再一处「18 天 7 小时」一处「18 天」。
- 版本号 / `BUILD` 常量均为 `3.0.9`。

### v3.0.1

- **新增：WorkBuddy 令牌登录。** WorkBuddy 面板右侧新增「令牌登录 · WorkBuddy」卡片，粘贴 `access_token` / `refresh_token` 的 JSON 即可导入账号，支持单对象、对象数组、Chrome 扩展导出的整段 `auth_raw`，一次可导入多个账号；自动按 uid 查重，重复的只更新不新增。新接口 `POST /wb/api/login/token`。
- **变更：收益趋势改为「剩余积分趋势」，每个账号一张卡。** 每个账号单独一张卡片，曲线画该账号自己剩余积分的逐日变化，大数字是该账号的实时余额。历史快照从 `2026-12-03` 起才按账号记录，老账号前几天没有按账号的数据——这种情况不造假：先用该平台合计的真实走势顶上，字幕标注「平台合计走势 · 账号明细从今天起记录」；等逐日快照攒到 2 个点，自动切换成账号自己的曲线。数据仍写 KV `hist:log:{trae|wb}`，滚动保留 120 天，前端读最近 7 天。
- **修复：WorkBuddy 积分虚高。** 剩余积分改用 `get-user-resource-summary` 返回的 `CycleRemainCapacity`（实时剩余），不再用初始容量；国内版 / 国际版两个入口的账号统一展示。
- **变更：过期提醒阈值 7 天 → 15 天。** 剩余不足 15 天标记黄色，不足 3 天标红为紧急。
- **修复：页面所有按钮点了没反应。** `PAGE` 模板字符串里的 `'\n'` 被解析成真换行，导致浏览器端脚本语法错误、整段不执行，登录按钮也失灵。改用 `'\\n'`，并新增 `tools/check-page.mjs` 在部署前把 `PAGE` 真正渲染出来校验页面脚本，避免同类问题再上线。
- 版本号 / `BUILD` 常量均为 `3.0.1`。

---

## 附：仓库

- GitHub 仓库：https://github.com/king78big/workbuddy-checkin-live
- **在线演示（GitHub Pages，纯前端模拟）：https://king78big.github.io/workbuddy-checkin-live/**
- 当前版本：v3.0.10（`package.json` 的 `version` 与页面 `BUILD` 常量）
- 本版发布：https://github.com/king78big/workbuddy-checkin-live/releases/tag/v3.0.10
- 历史版本：v2.0.0（https://github.com/king78big/workbuddy-checkin-live/releases/tag/v2.0.0）
