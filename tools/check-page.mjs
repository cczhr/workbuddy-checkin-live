// 部署前检查：把 worker.js 里的 PAGE 模板字符串真渲染成 HTML，
// 再用 node --check 等价的语法校验检查浏览器端脚本。
//
// 为什么需要它：PAGE 是模板字符串，页面里写 '\n' 会被模板解析成真换行，
// 输出到浏览器就是 ' + 换行 + '，整段脚本直接语法错误、页面所有按钮失灵。
// 这类问题 node --check worker.js 查不出来（worker.js 本身是合法的）。
//
// 用法：node tools/check-page.mjs
// 退出码 0 = 通过，1 = 有语法错误

import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workerPath = path.join(root, "worker.js");
const docsPath = path.join(root, "docs", "index.html");

let failed = 0;

function renderPage(src) {
  const m = src.match(/var PAGE\s*=\s*`/);
  if (!m) throw new Error("worker.js 里找不到 var PAGE = ` 定义");
  const start = m.index + m[0].length - 1;
  let i = start + 1;
  while (i < src.length) {
    if (src[i] === "`" && src[i - 1] !== "\\") break;
    i++;
  }
  const tpl = src.slice(start, i + 1);
  const ctx = { BUILD: "check" };
  try {
    return vm.runInNewContext("(" + tpl + ")", ctx);
  } catch {
    // 补上模板里其它的插值变量（响应式地补，避免硬编码名字）
    for (const mm of tpl.matchAll(/\$\{([A-Za-z_$][\w$]*)\}/g)) {
      if (!(mm[1] in ctx)) ctx[mm[1]] = "";
    }
    return vm.runInNewContext("(" + tpl + ")", ctx);
  }
}

function checkScripts(label, html) {
  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)]
    .map((x) => x[1])
    // 外链脚本（type=module 且 src=...）内容为空，跳过
    .filter((c) => c.trim());

  console.log(`\n[${label}] script 块 ${scripts.length} 个`);
  scripts.forEach((code, idx) => {
    try {
      new vm.Script(code, { filename: `${label}-script-${idx}.js` });
      console.log(`  ✓ script[${idx}] ${code.length} 字节`);
    } catch (e) {
      failed++;
      console.log(`  ✗ script[${idx}] 语法错误: ${e.message}`);
      const line = /-script-\d+\.js:(\d+)/.exec(e.stack || "");
      if (line) {
        const ls = code.split("\n");
        const ln = Number(line[1]);
        for (let k = Math.max(0, ln - 3); k < Math.min(ls.length, ln + 2); k++) {
          const raw = ls[k];
          // 真换行出现在字符串字面量里时，把不可见字符显形
          console.log(`     ${k + 1}: ${JSON.stringify(raw)}`);
        }
      }
    }
  });
}

// ---- worker.js 内嵌页面 ----
const src = fs.readFileSync(workerPath, "utf8");
let pageHtml = "";
try {
  pageHtml = renderPage(src);
  console.log(`worker.js PAGE 渲染出 HTML ${pageHtml.length} 字节`);
} catch (e) {
  console.log("✗ PAGE 渲染失败: " + e.message);
  failed++;
}
if (pageHtml) checkScripts("worker.js", pageHtml);

// ---- docs/index.html ----
if (fs.existsSync(docsPath)) {
  checkScripts("docs/index.html", fs.readFileSync(docsPath, "utf8"));
}

// ---- 模板字符串内不该出现裸 \n（会被解析成真换行）----
const mPage = src.match(/var PAGE\s*=\s*`/);
if (mPage) {
  const start = mPage.index + mPage[0].length - 1;
  let i = start + 1;
  while (i < src.length) {
    if (src[i] === "`" && src[i - 1] !== "\\") break;
    i++;
  }
  const tpl = src.slice(start, i + 1);
  // 单个反斜杠 + n（非 \\n），在模板字符串里会被解析成换行
  const naked = [...tpl.matchAll(/(?<!\\)\\n/g)];
  if (naked.length) {
    failed++;
    console.log(`\n✗ PAGE 模板内有 ${naked.length} 处裸 \\n，会被解析成真换行，需写成 \\\\n：`);
    for (const b of naked) {
      const s = Math.max(0, b.index - 60);
      console.log(`   @${b.index}: ...${JSON.stringify(tpl.slice(s, s + 130))}`);
    }
  } else {
    console.log("\n✓ PAGE 模板内没有会被误解析的裸 \\n");
  }
}

console.log(failed === 0 ? "\n===== 全部通过 =====" : `\n===== 失败 ${failed} 项 =====`);
process.exit(failed === 0 ? 0 : 1);
