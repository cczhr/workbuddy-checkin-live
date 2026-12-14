// 演示页（GitHub Pages）验证：用页面自己的 balance() + balExpText() 跑页面自己的 seed 数据，
// 确认主行天数 = 最晚一批（而不是最早一批）。
import fs from 'node:fs';
import vm from 'node:vm';

const html = await (await fetch('https://king78big.github.io/workbuddy-checkin-live/?t=' + Date.now(), {
  headers: { 'Cache-Control': 'no-cache' },
})).text();
fs.writeFileSync('_demo_page.html', html);
const ver = /class="ver">([^<]+)</.exec(html);
console.log('演示页版本', ver && ver[1], '| bytes', html.length);

const blocks = [...html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const all = blocks.join('\n');

function grab(name) {
  const i = all.indexOf('function ' + name + '(');
  if (i < 0) throw new Error('找不到 ' + name);
  let depth = 0, j = all.indexOf('{', i);
  for (; j < all.length; j++) {
    if (all[j] === '{') depth++;
    else if (all[j] === '}') { depth--; if (depth === 0) { j++; break; } }
  }
  return all.slice(i, j);
}

const names = ['fmtLeft', 'shortDaysFromDays', 'balDate', 'balLastDate', 'balExpText', 'balance'];
const code = names.map(n => { try { return grab(n); } catch { console.log('  (缺 ' + n + ')'); return ''; } }).join('\n');

// 直接复用页面 seed 里那四行 packs 数据（与 seed() 逐字一致）
const DB = {
  accounts: {
    trae: [
      { id: 't-demo-1', label: 'Trae 主号', remain: 1240, days: 12,
        packs: [{ name: '签到奖励包', left: 200, days: 2 }, { name: '月度积分包', left: 1040, days: 20 }] },
      { id: 't-demo-2', label: 'Trae 小号', remain: 260, days: 45,
        packs: [{ name: '新人体验包', left: 260, days: 45 }] },
    ],
    wb: [
      { id: 'w-demo-1', label: 'WorkBuddy 国内版', remain: 860, days: 6,
        packs: [{ name: '每日签到包', left: 120, days: 1 }, { name: '限时活动包', left: 740, days: 6 }] },
      { id: 'w-demo-2', label: 'WorkBuddy 国际版', remain: 430, days: 200,
        packs: [{ name: 'Pro 月度额度', left: 430, days: 200 }] },
    ],
  },
};

const sandbox = { Date, isFinite, Math, Number, String, JSON, console };
vm.createContext(sandbox);
vm.runInContext(code + '\nthis.__t = { balExpText, balance };', sandbox);
const { balExpText, balance } = sandbox.__t;

const snap = balance(DB);
let fail = 0;
for (const k of ['trae', 'wb']) {
  const p = snap.platforms[k];
  console.log('\n===== ' + k + ' 合计 ' + p.total + ' =====');
  for (const row of p.rows) {
    const [txt, tier] = balExpText(row);
    const packs = (row.packs || []).filter(x => (Number(x.left) || 0) > 0);
    const maxD = packs.length ? Math.max(...packs.map(x => x.days ?? -1)) : null;
    const minD = packs.length ? Math.min(...packs.map(x => x.days ?? Infinity)) : null;
    const got = parseInt(txt, 10);
    // 主行必须是「最晚一批」；超过一年走「长期」
    const ok = maxD === null ? true : (maxD > 365 ? txt === '长期' : Math.abs(got - Math.floor(maxD)) <= 1);
    if (!ok) fail++;
    console.log((ok ? '  ✓ ' : '  ✗ ') + String(row.label).padEnd(22)
      + ' 主行 ' + String(txt).padStart(8)
      + ' | 最晚一批 ' + (maxD === null ? '—' : maxD + ' 天')
      + ' | 最早一批 ' + (minD === null ? '—' : minD + ' 天')
      + ' | lastExpireAt ' + (row.lastExpireAt ? '有' : '无'));
  }
}
console.log(fail ? '\n✗ ' + fail + ' 行不符' : '\n✓ 演示页主行取最晚一批，口径正确');
process.exit(fail ? 1 : 0);
