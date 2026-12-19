import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const TOKEN = process.env.CLOUDFLARE_API_TOKEN;
if (!TOKEN) {
  console.error("请先设置环境变量 CLOUDFLARE_API_TOKEN（Cloudflare API 令牌）");
  process.exit(1);
}

const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID;
if (!ACCOUNT) {
  console.error("请先设置环境变量 CLOUDFLARE_ACCOUNT_ID（Cloudflare 账户 ID，在 Cloudflare 控制台右侧栏可复制）");
  process.exit(1);
}
const NAME = "workbuddy-checkin";
const API = "https://api.cloudflare.com/client/v4";
const WORKER = join(dirname(fileURLToPath(import.meta.url)), "worker.js");

const bytes = readFileSync(WORKER);
console.log("worker.js bytes:", bytes.length);

// 注意：部署时 bindings 必须完整声明线上已有的所有绑定，否则会被清除
// 代码只使用 env.KV（trae: / wb: 前缀隔离），所以这里只声明一个 KV 绑定
const bindings = [
  { name: "GH_REF", type: "plain_text", text: "main" },
  { name: "GH_REPO", type: "plain_text", text: "king78big/workbuddy-daily-actions" },
  { name: "GH_WORKFLOW", type: "plain_text", text: "workbuddy.yml" },
  // 逐账号分派时子调用要请求「自己的真实域名」，cron 里的伪域名 cron.internal 不能真 fetch
  { name: "SELF_ORIGIN", type: "plain_text", text: "https://work.king1337.xyz" },
  // 自调用必须走 Service Binding：Cloudflare 不允许 Worker 用 fetch 打自己同 zone 的域名（错误 1042）
  { name: "SELF", type: "service", service: "workbuddy-checkin" },
];

const kvBindings = {
  KV: process.env.CLOUDFLARE_KV_NAMESPACE_ID,
};

// KV 绑定必须填写，否则部署会清掉线上已有绑定
for (const [name, nsid] of Object.entries(kvBindings)) {
  if (!nsid) {
    console.error(`缺少环境变量 CLOUDFLARE_${name}_NAMESPACE_ID，部署会清掉线上 ${name} 绑定，已中止`);
    process.exit(1);
  }
  bindings.push({ name, type: "kv_namespace", namespace_id: nsid });
}

const meta = {
  main_module: "worker.js",
  compatibility_date: "2026-11-20",
  bindings,
};

const fd = new FormData();
fd.set("metadata", new Blob([JSON.stringify(meta)], { type: "application/json" }), "metadata.json");
fd.set("worker.js", new Blob([bytes], { type: "application/javascript+module" }), "worker.js");

const res = await fetch(`${API}/accounts/${ACCOUNT}/workers/scripts/${NAME}`, {
  method: "PUT",
  headers: { Authorization: `Bearer ${TOKEN}` },
  body: fd,
});
const text = await res.text();
console.log("status:", res.status);
console.log(text.slice(0, 1500));
if (!res.ok) {
  console.error(`部署失败：HTTP ${res.status}`);
  console.error(text.slice(0, 1500));
  process.exit(1);
}
