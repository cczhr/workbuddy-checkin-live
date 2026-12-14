// 校验 liveExpText / balExpText 的口径：主行必须是「全部积分彻底归零」的时间。
// 从 worker.js 里抠出真实函数来跑，避免测试自己重写一份逻辑。
import fs from 'node:fs';

const src = fs.readFileSync('worker.js', 'utf8');

function grab(name) {
  const re = new RegExp('function ' + name + '\\([^)]*\\)\\{[\\s\\S]*?\\n\\}', 'm');
  const m = re.exec(src);
  if (!m) throw new Error('找不到函数 ' + name);
  return m[0];
}

const code = ['expMs', 'fmtLeftMs', 'shortDays', 'fmtLeft', 'liveExpText', 'balExpText'].map(grab).join('\n');
const factory = new Function(code + '\nreturn { liveExpText, balExpText };');
const { liveExpText, balExpText } = factory();

const D = 864e5;
const now = Date.now();
let fail = 0;
function eq(got, want, label) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fail++;
  console.log((ok ? '  ✓ ' : '  ✗ ') + label + '  => ' + JSON.stringify(got) + (ok ? '' : '  want ' + JSON.stringify(want)));
}

console.log('1) 真实账号：9.39 分 17.5 天后到期，其余 1150 分 30 天后到期');
eq(
  liveExpText({ expireAt: now + 17.52 * D, lastExpireAt: now + 30.05 * D }),
  ['30 天', ''],
  '主行取最晚一批'
);

console.log('2) 只有一批（WB 小号 60.31 分，30 天）');
eq(
  liveExpText({ expireAt: now + 30.05 * D, lastExpireAt: now + 30.05 * D }),
  ['30 天', ''],
  '单批'
);

console.log('3) 最晚一批 3 天内 -> 红');
eq(liveExpText({ expireAt: now + 1 * D, lastExpireAt: now + 2.4 * D }), ['2 天', ' bad'], '紧急档');

console.log('4) 最晚一批 10 天 -> 黄');
eq(liveExpText({ expireAt: now + 1 * D, lastExpireAt: now + 10.2 * D }), ['10 天', ' warn'], '预警档');

console.log('5) 最晚一批已过期 -> 已过期');
eq(liveExpText({ expireAt: now - 2 * D, lastExpireAt: now - 1 * D }), ['已过期', ' bad'], '全过期');

console.log('6) 最晚一批超过一年 -> 长期');
eq(liveExpText({ expireAt: now + 2 * D, lastExpireAt: now + 400 * D }), ['长期', ''], '长期');

console.log('7) 没有 lastExpireAt（老快照）退回 expireAt');
eq(liveExpText({ expireAt: now + 7.3 * D }), ['7 天', ' warn'], '兼容老数据');

console.log('8) 没有时间戳 -> null，交给 balExpText 兜底');
eq(liveExpText({}), null, '无时间戳');

console.log('9) 兜底：只有 lastDays 时主行也用 lastDays');
eq(balExpText({ days: 17.52, lastDays: 30.05 }), ['30 天 1 小时', ''], '兜底取 lastDays');

console.log('10) 兜底：只有 days 时照旧（12.4 天仍在 15 天预警档内）');
eq(balExpText({ days: 12.4 }), ['12 天 9 小时', ' warn'], '只有 days');

console.log('11) 秒级时间戳也能认（上游有的给秒）');
eq(
  liveExpText({ expireAt: Math.floor((now + 17.5 * D) / 1000), lastExpireAt: Math.floor((now + 30 * D) / 1000) }),
  ['29 天', ''],
  '秒级时间戳'
);

console.log(fail ? '\n✗ 失败 ' + fail + ' 项' : '\n✓ 全部通过');
process.exit(fail ? 1 : 0);
