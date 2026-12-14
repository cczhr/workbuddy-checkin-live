var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// worker.js
var __defProp2 = Object.defineProperty;
var __name2 = /* @__PURE__ */ __name((target, value) => __defProp2(target, "name", { value, configurable: true }), "__name");
var Trae = (() => {
  const API = "https://api.trae.cn";
  const EP = {
    claim: "/trae/api/v2/ug/checkin_credits/claim",
    status: "/trae/api/v2/ug/checkin_credits/status",
    entitle: "/trae/api/v2/pay/user_current_entitlement_list",
    exchange: "/trae/api/v3/oauth/ExchangeToken",
    exchangeLegacy: "https://api.trae.com.cn/cloudide/api/v3/trae/oauth/ExchangeToken"
  };
  const CLIENT_ID_IDE = "ono9krqynydwx5";
  const CLIENT_ID_OLD = "en1oxy7wnw8j9n";
  const IDE_VERSION = "1.107.1";
  const UA = "Trae/" + IDE_VERSION;
  const AUTHORIZE_BASE = "https://www.trae.cn";
  const OAUTH_APP_ID = "6eefa01c-1036-4c7e-9ca5-d891f63bfcd8";
  const OAUTH_APP_VERSION = "3.3.100";
  const OAUTH_PLUGIN_VERSION = "2.3.83560";
  const CALLBACK_LOCAL = "http://127.0.0.1:17388/authorize";
  const TRAE_LINE = { authFrom: "trae", clientId: "ono9krqynydwx5", platform: "IDE_PC", label: "Trae" };
  const LOGIN_TTL = 900;
  const LOGIN_LATEST = "login:latest";
  const REQ_BODY = '{"req_source": 1}';
  const CODE_OK = 0;
  const CODE_ALREADY = 9095;
  const CODE_RATE = 9074;
  const AUTH_FAIL_CODES = [1001, 1002, 401, 403];
  // ---- 封禁 / 限流探测 ----
  // 探活必须打真实的 chat 网关：https://trae-api-cn.mchost.guru
  // 旧注释说「Trae 没有可用 chat 端点（v1/v2/v3 全 404）」是错的——那是域名错，
  // api.trae.cn 上任何 chat 路径都会落到 Cloudflare 404 页，而真正的网关是 mchost.guru。
  // chat 的错误一律 HTTP 200 + text/event-stream，判定只能读 SSE 帧里的 code。
  const CHAT_API = "https://trae-api-cn.mchost.guru";
  const CHAT_PATH = "/api/agent/v3/llm_utils_chat";
  // 探活模型必须是 roster 里真实存在、且该账号套餐能用的：实测 glm-5.2 在
  // solo_work_lite / solo_work_remote 两个 function 上都能出字（2026-12-13 复测）。
  const PROBE_MODEL = "glm-5.2";
  // 探活 function 列表 = 用户实际会用到的通道，按优先级排。
  //
  // 2026-12-13 复盘的根因：旧代码把前两个 function 试通就 return，只要
  // solo_work_lite 上 glm-5.2 能出字就判 ok，而用户真正在用的是
  // solo_work_remote 上的 deepseek-v4.1-flash —— 于是「已经被 4011 限流」的
  // 账号在页面上显示为正常。实测证据：同一个账号（贝利亚）在
  // solo_work_lite/glm-5.2、solo_work_remote/deepseek-v4.1-flash、solo_agent、
  // chat_v3 上全部回 4011，但旧探针因为先命中 lite/glm-5.2 就停了。
  //
  // 所以探针必须覆盖「每个真实通道至少打一发」，且任一通道被限流就定案为
  // rate —— 限流是账号级事实，一条通道被拒就足以说明这个账号现在发不出请求。
  // 代价是每次 bancheck 最多 4 个最小请求；只在手动/定时 bancheck 时跑，可接受。
  const PROBE_FUNCTIONS = ["solo_work_remote", "solo_work_lite", "solo_agent", "chat_v3"];
  // 每个 function 用哪个模型探：必须是该 function roster 里真实存在的，
  // 否则会拿到 4001「param is invalid」，把探测变成噪音。
  // 取自 2026-12-13 的 batch_get_detail_param 实测名单。
  const PROBE_TARGETS = [
    { fn: "solo_work_remote", model: "deepseek-v4.1-flash" },
    { fn: "solo_work_remote", model: "glm-5.3" },
    { fn: "solo_work_lite", model: "glm-5.2" },
    { fn: "solo_agent", model: "glm-5.2" },
    { fn: "chat_v3", model: "glm-5.2" }
  ];
  // SSE 帧 code 语义（对齐 dsh-connect-trae 的 CODE_VERDICTS / TRAE_ERROR_HINTS）：
  //   1005 → 套餐不覆盖该模型（gated，与账号状态无关）
  //   2001 → 上游 function 配置缺失（瞬时，等它自己恢复；不是账号问题）
  //   3004 → 共享队列限流（与 4011 同一条件，但来自 queue 而不是 SOLO 路由）
  //   4001 → 该 function 的 roster 里没有这个 config_name（模型名错，重试无意义）
  //   4008 → 账号配额耗尽
  //   4011 → Trae 限流（issue #33 定性：上游原文就是 exceeded the rate limit）
  //   4017 → 风控临时限制
  //   4023 → 模型名不存在
  // 3004 必须登记：它出现在 request_wait_in_queue / progress_notice 之后的 error 事件里，
  // 只取「第一个 code」或只认 4011 都会漏掉它 —— 这正是「明明被限流却不显示」的一半原因。
  const CHAT_RATE_CODES = [4011, 3004];
  const CHAT_GATED_CODES = [1005];
  const CHAT_UNSUPPORTED_CODES = [4001, 4023];
  const CHAT_EXHAUST_CODES = [4008];
  const CHAT_TRANSIENT_CODES = [2001];
  const CHAT_RISK_CODES = [4017];
  const CHAT_VERSION_CODE = "20260716";
  const BAN_MARKERS = [
    "\u8D26\u53F7\u5B58\u5728\u5F02\u5E38\u884C\u4E3A",
    "\u5F02\u5E38\u884C\u4E3A",
    "\u5DF2\u88AB\u9650\u5236",
    "\u9650\u5236\u4F7F\u7528",
    "\u5C01\u7981",
    "\u98CE\u63A7",
    "restricted due to unusual activity",
    "unusual activity",
    "account has been restricted",
    "temporarily restricted",
    "permanently banned"
  ];
  const EXHAUST_CODES = [14018];
  const COOLDOWN_MIN = 55;
  const PEAK_COOLDOWN_MIN = 12;
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  function b64encode(buf) {
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    let s = "";
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }
  __name(b64encode, "b64encode");
  __name2(b64encode, "b64encode");
  function b64decode(str) {
    const bin = atob(String(str).replace(/\s+/g, ""));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  __name(b64decode, "b64decode");
  __name2(b64decode, "b64decode");
  function b64urlEncode(buf) {
    return b64encode(buf).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  __name(b64urlEncode, "b64urlEncode");
  __name2(b64urlEncode, "b64urlEncode");
  function b64urlDecode(str) {
    const s = String(str).replace(/-/g, "+").replace(/_/g, "/");
    return b64decode(s + "=".repeat((4 - s.length % 4) % 4));
  }
  __name(b64urlDecode, "b64urlDecode");
  __name2(b64urlDecode, "b64urlDecode");
  function randomId(bytes = 12) {
    return b64urlEncode(crypto.getRandomValues(new Uint8Array(bytes)));
  }
  __name(randomId, "randomId");
  __name2(randomId, "randomId");
  function randomHex(bytes = 16) {
    const b = crypto.getRandomValues(new Uint8Array(bytes));
    let s = "";
    for (let i = 0; i < b.length; i++) s += b[i].toString(16).padStart(2, "0");
    return s;
  }
  __name(randomHex, "randomHex");
  __name2(randomHex, "randomHex");
  function timingSafeEqual(a, b) {
    const x = enc.encode(String(a ?? ""));
    const y = enc.encode(String(b ?? ""));
    if (x.length !== y.length) return false;
    let diff = 0;
    for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
    return diff === 0;
  }
  __name(timingSafeEqual, "timingSafeEqual");
  __name2(timingSafeEqual, "timingSafeEqual");
  async function deriveKey(env, salt) {
    const raw = env.TRAE_MASTER_KEY;
    if (!raw) throw new Error("\u7F3A\u5C11 MASTER_KEY");
    let master;
    try {
      master = b64decode(raw.trim());
    } catch {
      throw new Error("MASTER_KEY \u4E0D\u662F\u5408\u6CD5 base64");
    }
    if (master.length !== 32) throw new Error("MASTER_KEY \u5FC5\u987B\u662F 32 \u5B57\u8282\uFF08base64 \u540E 44 \u5B57\u7B26\uFF09");
    const base = await crypto.subtle.importKey("raw", master, "HKDF", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "HKDF", hash: "SHA-256", salt, info: enc.encode("trae-signin/v1/account") },
      base,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }
  __name(deriveKey, "deriveKey");
  __name2(deriveKey, "deriveKey");
  async function sealRecord(env, obj) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(env, salt);
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(obj)));
    return JSON.stringify({ v: 1, s: b64encode(salt), i: b64encode(iv), d: b64encode(ct) });
  }
  __name(sealRecord, "sealRecord");
  __name2(sealRecord, "sealRecord");
  async function openRecord(env, text) {
    const box = JSON.parse(text);
    if (box.v !== 1) throw new Error("\u4E0D\u8BA4\u8BC6\u7684\u8BB0\u5F55\u7248\u672C");
    const key = await deriveKey(env, b64decode(box.s));
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64decode(box.i) }, key, b64decode(box.d));
    return JSON.parse(dec.decode(pt));
  }
  __name(openRecord, "openRecord");
  __name2(openRecord, "openRecord");
  const P256_N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
  function pemToDer(pem) {
    const body = String(pem).replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
    return b64decode(body);
  }
  __name(pemToDer, "pemToDer");
  __name2(pemToDer, "pemToDer");
  function bytesToBig(bytes) {
    let h = "";
    for (const b of bytes) h += b.toString(16).padStart(2, "0");
    return h ? BigInt("0x" + h) : 0n;
  }
  __name(bytesToBig, "bytesToBig");
  __name2(bytesToBig, "bytesToBig");
  function bigToBytes(x) {
    let h = x.toString(16);
    if (h.length % 2) h = "0" + h;
    const out = [];
    for (let i = 0; i < h.length; i += 2) out.push(parseInt(h.slice(i, i + 2), 16));
    return Uint8Array.from(out);
  }
  __name(bigToBytes, "bigToBytes");
  __name2(bigToBytes, "bigToBytes");
  function derInt(bytes) {
    const arr = Array.from(bytes);
    let i = 0;
    while (i < arr.length - 1 && arr[i] === 0) i++;
    let v = arr.slice(i);
    if (v.length === 0 || v[0] & 128) v = [0, ...v];
    return [2, v.length, ...v];
  }
  __name(derInt, "derInt");
  __name2(derInt, "derInt");
  function derSig(rBytes, sBytes) {
    const body = derInt(rBytes).concat(derInt(sBytes));
    return Uint8Array.from([48, body.length, ...body]);
  }
  __name(derSig, "derSig");
  __name2(derSig, "derSig");
  function derNext(buf, i) {
    const tag = buf[i++];
    let len = buf[i++];
    if (len & 128) {
      const n = len & 127;
      len = 0;
      for (let k = 0; k < n; k++) len = len * 256 + buf[i++];
    }
    return { tag, val: buf.subarray(i, i + len), next: i + len };
  }
  __name(derNext, "derNext");
  __name2(derNext, "derNext");
  function sec1Scalar(pem) {
    const der = pemToDer(pem);
    const outer = derNext(der, 0);
    if (outer.tag !== 48) throw new Error("SEC1 \u79C1\u94A5\u7ED3\u6784\u5F02\u5E38");
    let i = 0;
    let d = null;
    while (i < outer.val.length) {
      const node = derNext(outer.val, i);
      if (node.tag === 4 && !d) d = node.val;
      i = node.next;
    }
    if (!d) throw new Error("SEC1 \u79C1\u94A5\u91CC\u6CA1\u627E\u5230\u79C1\u94A5\u6807\u91CF");
    return d;
  }
  __name(sec1Scalar, "sec1Scalar");
  __name2(sec1Scalar, "sec1Scalar");
  function spkiPoint(pem) {
    const der = pemToDer(pem);
    const outer = derNext(der, 0);
    if (outer.tag !== 48) throw new Error("\u516C\u94A5\u7ED3\u6784\u5F02\u5E38");
    const alg = derNext(outer.val, 0);
    const bits = derNext(outer.val, alg.next);
    if (bits.tag !== 3 || bits.val[0] !== 0 || bits.val[1] !== 4) {
      throw new Error("\u516C\u94A5\u4E0D\u662F\u672A\u538B\u7F29\u7684 P-256 \u70B9");
    }
    return { x: bits.val.subarray(2, 34), y: bits.val.subarray(34, 66) };
  }
  __name(spkiPoint, "spkiPoint");
  __name2(spkiPoint, "spkiPoint");
  const ecdsaAlg = { name: "ECDSA", namedCurve: "P-256" };
  async function importPrivateKey(pem, pubPem) {
    if (!pem) throw new Error("\u7F3A\u5C11\u8BBE\u5907\u79C1\u94A5");
    try {
      return await crypto.subtle.importKey("pkcs8", pemToDer(pem), ecdsaAlg, false, ["sign"]);
    } catch (e) {
      if (!pubPem) throw new Error("\u79C1\u94A5\u4E0D\u662F PKCS#8\uFF0C\u4E14\u6CA1\u6709\u516C\u94A5\u53EF\u7528\u4E8E SEC1 \u8F6C\u6362");
      const d = sec1Scalar(pem);
      const { x, y } = spkiPoint(pubPem);
      return crypto.subtle.importKey(
        "jwk",
        { kty: "EC", crv: "P-256", d: b64urlEncode(d), x: b64urlEncode(x), y: b64urlEncode(y), ext: true },
        ecdsaAlg,
        false,
        ["sign"]
      );
    }
  }
  __name(importPrivateKey, "importPrivateKey");
  __name2(importPrivateKey, "importPrivateKey");
  async function ecSign(pem, data, pubPem) {
    const key = await importPrivateKey(pem, pubPem);
    const raw = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, data));
    let r = bytesToBig(raw.subarray(0, 32));
    let s = bytesToBig(raw.subarray(32));
    if (s > P256_N >> 1n) s = P256_N - s;
    return b64encode(derSig(bigToBytes(r), bigToBytes(s)));
  }
  __name(ecSign, "ecSign");
  __name2(ecSign, "ecSign");
  async function traeFetch(path, { method = "POST", headers = {}, body = "{}", timeout = 2e4 } = {}) {
    const url = path.startsWith("http") ? path : API + path;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json", ...headers },
        body: method === "GET" ? void 0 : body,
        signal: ctrl.signal
      });
      const text = await res.text();
      let json3 = null;
      try {
        json3 = JSON.parse(text);
      } catch {
      }
      return { status: res.status, json: json3, text };
    } finally {
      clearTimeout(timer);
    }
  }
  __name(traeFetch, "traeFetch");
  __name2(traeFetch, "traeFetch");
  // chat 网关比 ug 端点严格得多：缺 x-machine-id / x-uid / x-app-id / x-plugin-channel /
  // x-ide-version(-code) / X-Ide-Token / X-Cloudide-Token / trace 头，请求会被直接判成非法。
  function chatHeaders(token, acct) {
    const traceId = randomHex(16);
    const h = {
      Authorization: "Cloud-IDE-JWT " + token,
      "X-Ide-Token": token,
      "X-Cloudide-Token": token,
      "X-User-Region": "CN",
      "User-Agent": UA,
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      "x-plugin-channel": "icube-ai",
      "x-app-id": OAUTH_APP_ID,
      "x-app-version": IDE_VERSION,
      "x-ide-version": IDE_VERSION,
      "x-app-version-code": CHAT_VERSION_CODE,
      "x-ide-version-code": CHAT_VERSION_CODE,
      "x-custom-trace-id": traceId,
      "x-flow-traceparent": "04-" + traceId + "-" + traceId.slice(0, 16) + "-01",
      "request-traffic-type": "prod",
      "x-request-id": randomHex(16),
      "x-trae-request-id": randomHex(16)
    };
    const did = String(acct?.deviceId ?? "").trim();
    if (did) h["x-device-id"] = did;
    const mid = String(acct?.machineId ?? "").trim();
    if (mid) h["x-machine-id"] = mid;
    const uid = jwtUid(token);
    if (uid) h["x-uid"] = uid;
    h["x-device-type"] = String(acct?.deviceType || "Windows");
    h["x-os-version"] = String(acct?.osVersion || "10.0.19045");
    const brand = String(acct?.deviceBrand ?? "").trim();
    if (brand) h["x-device-brand"] = brand;
    return h;
  }
  __name(chatHeaders, "chatHeaders");
  __name2(chatHeaders, "chatHeaders");
  function ugHeaders(token, acct) {
    const h = {
      Authorization: "Cloud-IDE-JWT " + token,
      "X-User-Region": "CN",
      "User-Agent": UA,
      "Content-Type": "application/json"
    };
    const did = String(acct?.deviceId ?? "").trim();
    if (did) h["x-device-id"] = did;
    h["x-device-type"] = String(acct?.deviceType || "Windows");
    h["x-os-version"] = String(acct?.osVersion || "10.0.19045");
    h["x-app-version"] = IDE_VERSION;
    const brand = String(acct?.deviceBrand ?? "").trim();
    if (brand) h["x-device-brand"] = brand;
    return h;
  }
  __name(ugHeaders, "ugHeaders");
  __name2(ugHeaders, "ugHeaders");
  function jwtExp(token) {
    try {
      const json3 = JSON.parse(dec.decode(b64urlDecode(String(token).split(".")[1])));
      let v = Number(json3.exp || json3.TokenExpireAt || 0) || 0;
      if (v > 1e12) v = Math.floor(v / 1e3);
      return v;
    } catch {
      return 0;
    }
  }
  __name(jwtExp, "jwtExp");
  __name2(jwtExp, "jwtExp");
  // chat 网关要求 x-uid，且只认 JWT 里的 data.id（不是 sub）。
  function jwtUid(token) {
    try {
      const json3 = JSON.parse(dec.decode(b64urlDecode(String(token).split(".")[1])));
      const d = json3 && json3.data;
      return String((d && d.id) || json3.sub || "");
    } catch {
      return "";
    }
  }
  __name(jwtUid, "jwtUid");
  __name2(jwtUid, "jwtUid");
  async function buildProof(acct, path, clientId, platformCode, refreshToken) {
    const ts = Math.floor(Date.now() / 1e3);
    const nonce = randomHex(16);
    const canonical = ["POST", path, clientId, refreshToken, String(ts), nonce].join("\n");
    const signature = await ecSign(acct.privateKeyPem, enc.encode(canonical), acct.publicKeyPem);
    return {
      proof: { Timestamp: ts, Nonce: nonce, Signature: signature },
      info: {
        DeviceID: String(acct.deviceId || ""),
        MachineID: String(acct.machineId || ""),
        PlatformCode: platformCode,
        DeviceType: "PC",
        DeviceName: String(acct.deviceName || "PC"),
        DeviceModel: String(acct.deviceModel || ""),
        ClientVersion: IDE_VERSION,
        DevicePublicKey: String(acct.publicKeyPem || ""),
        DeviceBrand: String(acct.deviceBrand || ""),
        DeviceCPU: "",
        OSInfo: String(acct.osInfo || "Windows"),
        OSVersion: String(acct.osVersion || "10.0.19045")
      }
    };
  }
  __name(buildProof, "buildProof");
  __name2(buildProof, "buildProof");
  function explainRefreshErr(json3, text) {
    const err = json3?.ResponseMetadata?.Error || {};
    const code = err.Code;
    const msg = err.Data && err.Data["__Message.error"] || err.Message || String(text).slice(0, 200);
    const hint = {
      20101: "refreshToken \u5DF2\u5931\u6548\u6216\u88AB\u522B\u5904\u8F6E\u6362\uFF0C\u8BF7\u5220\u6389\u8BE5\u8D26\u53F7\u91CD\u65B0\u626B\u7801\u767B\u5F55",
      10101: "refreshToken \u4E0E\u5F53\u524D\u4EA7\u54C1\u7EBF\u4E0D\u5339\u914D\uFF0C\u8BF7\u7528\u5BF9\u5E94\u6309\u94AE\u91CD\u65B0\u626B\u7801\u767B\u5F55",
      20405: "\u670D\u52A1\u7AEF\u8981\u6C42\u8BBE\u5907\u8BC1\u660E\uFF0C\u4F46\u8BE5\u8D26\u53F7\u7F3A\u5C11\u8BBE\u5907\u5BC6\u94A5\uFF0C\u8BF7\u5220\u6389\u540E\u91CD\u65B0\u626B\u7801\u767B\u5F55",
      20403: "\u8BBE\u5907\u5BC6\u94A5\u4E0E\u4EE4\u724C\u4E0D\u5339\u914D\uFF0C\u8BF7\u5220\u6389\u8BE5\u8D26\u53F7\u91CD\u65B0\u626B\u7801\u767B\u5F55"
    }[code] || "";
    return `code=${code ?? "?"} ${msg}${hint ? "\uFF08" + hint + "\uFF09" : ""}`;
  }
  __name(explainRefreshErr, "explainRefreshErr");
  __name2(explainRefreshErr, "explainRefreshErr");
  async function refreshTokens(acct) {
    const rt = String(acct.refreshToken || "").trim();
    if (!rt) throw new Error("\u8D26\u53F7\u6CA1\u6709 refreshToken");
    const hasKeys = !!(acct.privateKeyPem && acct.publicKeyPem);
    if (!hasKeys) {
      // 无设备私钥（例如从 DSH 的 .trae-auth.cn.json 直接导入的 token）只能走 legacy
      // ExchangeToken。实测（2026-12-13）：
      //   ClientID=en1oxy7wnw8j9n → 400 / 10101 "refresh token is not matched to the client"
      //   ClientID=ono9krqynydwx5 → 200，正常返回 Token
      // 也就是说这条 RT 是发给 IDE_PC(ono9krqynydwx5) 的，写死老 clientId 会 100% 失败。
      // 改成按顺序试，谁先成功用谁；同时把轮换后的新 RT 带回去，否则下次刷新就作废。
      const legacyClients = [acct.clientId || CLIENT_ID_IDE, CLIENT_ID_OLD]
        .filter((v, i, arr) => v && arr.indexOf(v) === i);
      let legacyErr = null;
      for (const cid of legacyClients) {
        const body = JSON.stringify({
          ClientID: cid,
          RefreshToken: rt,
          ClientSecret: "-",
          UserID: ""
        });
        const r = await traeFetch(EP.exchangeLegacy, {
          headers: { Accept: "application/json", "User-Agent": UA },
          body
        });
        const token = r.json?.Result?.Token;
        if (r.status < 400 && token) {
          return {
            accessToken: token,
            refreshToken: r.json.Result.RefreshToken || rt
          };
        }
        legacyErr = r;
      }
      throw new Error("\u5237\u65B0\u4EE4\u724C\u5931\u8D25: " + explainRefreshErr(legacyErr?.json, legacyErr?.text));
    }
    const combos = [
      [acct.clientId || CLIENT_ID_IDE, acct.platformCode || "IDE_PC"],
      [CLIENT_ID_OLD, "IDE_PC"],
      [CLIENT_ID_OLD, "SOLO_PC"]
    ].filter((v, i, arr) => arr.findIndex((x) => x[0] === v[0] && x[1] === v[1]) === i);
    let lastErr = null;
    for (const [clientId, platformCode] of combos) {
      let built;
      try {
        built = await buildProof(acct, EP.exchange, clientId, platformCode, rt);
      } catch (e) {
        throw new Error("\u8BBE\u5907\u7B7E\u540D\u5931\u8D25\uFF08\u68C0\u67E5\u8BBE\u5907\u79C1\u94A5\uFF09: " + e.message);
      }
      const body = JSON.stringify({
        ClientID: clientId,
        ClientSecret: "",
        RefreshToken: rt,
        DeviceInfo: built.info,
        DeviceProof: built.proof,
        IDEVersion: IDE_VERSION
      });
      const r = await traeFetch(EP.exchange, {
        headers: { "x-cloudide-token": "" },
        body
      });
      const token = r.json?.Result?.Token;
      if (r.status < 400 && token) {
        return { accessToken: token, refreshToken: r.json.Result.RefreshToken || rt };
      }
      lastErr = explainRefreshErr(r.json, r.text);
      const raw = String(r.text || "");
      if (!raw.includes("10101") && !raw.includes("20403")) break;
    }
    throw new Error("\u5237\u65B0\u4EE4\u724C\u5931\u8D25: " + (lastErr || "\u672A\u77E5\u9519\u8BEF"));
  }
  __name(refreshTokens, "refreshTokens");
  __name2(refreshTokens, "refreshTokens");
  async function claim(token, acct) {
    const r = await traeFetch(EP.claim, { headers: ugHeaders(token, acct), body: REQ_BODY });
    if (!r.json) return { status: r.status, code: "?", msg: String(r.text).slice(0, 160), points: null };
    const data = r.json.data;
    const points = data && typeof data === "object" ? data.points ?? null : null;
    return {
      status: r.status,
      code: r.json.code ?? -1,
      msg: r.json.message || String(r.text).slice(0, 160),
      points
    };
  }
  __name(claim, "claim");
  __name2(claim, "claim");
  async function statusOf(token, acct) {
    const r = await traeFetch(EP.status, { headers: ugHeaders(token, acct), body: REQ_BODY });
    if (!r.json) return { ok: false, code: "?", raw: String(r.text).slice(0, 160) };
    if (r.status >= 400) return { ok: false, code: r.json.code ?? -1, raw: String(r.text).slice(0, 160) };
    return {
      ok: true,
      checked: r.json.checked_in === true,
      credits: typeof r.json.credits === "number" ? r.json.credits : null,
      enable: r.json.enable ?? null,
      code: r.json.code ?? -1
    };
  }
  __name(statusOf, "statusOf");
  __name2(statusOf, "statusOf");
  async function creditsOf(token, acct) {
    const r = await traeFetch(EP.entitle, { headers: ugHeaders(token, acct), body: '{"require_usage": true}' });
    const d = r.json;
    if (!d) return null;
    const root = d.data || d;
    const us = root.usage_summary || {};
    const total = Number(us.total_amount || 0);
    const used = Number(us.consumed_amount || 0);
    if (total > 0) return total - used;
    const packs = root.user_entitlement_pack_list || [];
    let sum = 0;
    let found = false;
    for (const p of packs) {
      const limit = Number(p?.entitlement_base_info?.quota?.credits_limit || 0);
      const consumed = Number(p?.usage?.credits_amount || 0);
      if (limit > 0) {
        found = true;
        sum += Math.max(limit - consumed, 0);
      }
    }
    return found ? sum : null;
  }
  __name(creditsOf, "creditsOf");
  __name2(creditsOf, "creditsOf");
  // ---- 封禁 / 限流 / 额度耗尽 判定 ----
  function traeCode(j) {
    if (!j || typeof j !== "object") return 0;
    const c1 = Number(j.code);
    if (Number.isFinite(c1) && c1 !== 0) return c1;
    const err = j.error && typeof j.error === "object" ? j.error : null;
    const c2 = err ? Number(err.code) : NaN;
    if (Number.isFinite(c2) && c2 !== 0) return c2;
    const meta = j.ResponseMetadata && j.ResponseMetadata.Error;
    const c3 = meta ? Number(meta.Code) : NaN;
    if (Number.isFinite(c3) && c3 !== 0) return c3;
    return 0;
  }
  __name(traeCode, "traeCode");
  function traeShown(j) {
    if (!j || typeof j !== "object") return "";
    for (const k of ["message", "msg", "displayMsg", "displayTips"]) {
      const v = j[k];
      if (typeof v === "string" && v.trim()) return v.trim();
      if (v && typeof v === "object") {
        if (v.zh) return String(v.zh);
        if (v.en) return String(v.en);
      }
    }
    const meta = j.ResponseMetadata && j.ResponseMetadata.Error;
    if (meta && typeof meta.Message === "string" && meta.Message.trim()) return meta.Message.trim();
    return "";
  }
  __name(traeShown, "traeShown");
  function traeVerdict(j, text) {
    return (traeShown(j) + " " + String(text || "")).toLowerCase();
  }
  __name(traeVerdict, "traeVerdict");
  // 从 SSE 文本里取出所有带 code 的帧。chat 网关永远 200 + event-stream，
  // 只看 HTTP 状态码会把「被限流」和「正常出字」判成同一个结果。
  // 必须收全部而不是只收第一个：3004 出现在 request_wait_in_queue /
  // progress_notice 之后的 error 事件里，只取首帧会把它漏掉。
  function sseCodes(text) {
    const s = String(text || "");
    const out = [];
    for (const line of s.split(/\r?\n/)) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const raw = t.slice(5).trim();
      if (!raw || raw === "[DONE]") continue;
      let j = null;
      try {
        j = JSON.parse(raw);
      } catch {
        continue;
      }
      if (!j || typeof j !== "object") continue;
      const code = Number(j.code);
      if (Number.isFinite(code) && code !== 0) {
        out.push({ code, message: String(j.message || ""), extra: j.extra ?? null });
      }
    }
    return out;
  }
  __name(sseCodes, "sseCodes");
  __name2(sseCodes, "sseCodes");
  // 兼容旧调用：只取第一个
  function sseFirstCode(text) {
    const all = sseCodes(text);
    return all.length ? all[0] : null;
  }
  __name(sseFirstCode, "sseFirstCode");
  __name2(sseFirstCode, "sseFirstCode");
  // 真实的 chat 探活：返回 { kind, code, message, bytes }，kind 取值见下方分支。
  // 一次只花 1 个最小请求；不做多模型轮询，避免把探活变成额外配额消耗。
  // 单个 function 打一发探活，返回这一发的判定 + 全部 code（诊断用）。
  async function chatProbeOnce(token, acct, fnName, modelName) {
    const useModel = modelName || PROBE_MODEL;
    const body = JSON.stringify({
      messages: [{ role: "user", content: [{ type: "text", text: "hi" }] }],
      model: useModel,
      config_name: useModel,
      function: fnName,
      stream: true,
      session_id: crypto.randomUUID()
    });
    const res = await traeFetch(CHAT_API + CHAT_PATH, {
      headers: chatHeaders(token, acct),
      body,
      timeout: 25e3
    });
    const text = String(res.text || "");
    const bytes = text.length;
    const hits = sseCodes(text);
    const codes = hits.map((x) => x.code);
    const hit = hits.length ? hits[0] : null;
    const firstMsg = (hits.find((x) => x.message) || {}).message || "";
    const pack = { fn: fnName, codes, bytes, status: res.status };
    if (res.status === 429) return Object.assign(pack, { kind: "rate", code: 429, message: firstMsg });
    if (res.status === 401 || res.status === 403) {
      return Object.assign(pack, { kind: "token_dead", code: res.status, message: traeShown(res.json) || firstMsg });
    }
    // 一帧里可能有多个 code（队列提示 + 最终 error）。按「严重度优先」而不是「出现顺序」
    // 判：先看有没有限流/配额，再看风控/瞬时/名单类，最后才回 unknown。
    // 只按顺序取第一个是之前漏掉 3004 的直接原因。
    const has = (arr) => arr.some((c) => codes.indexOf(c) >= 0);
    const pick = (arr) => hits.find((x) => arr.indexOf(x.code) >= 0) || null;
    if (has(CHAT_RATE_CODES)) {
      const h = pick(CHAT_RATE_CODES);
      return Object.assign(pack, { kind: "rate", code: h.code, message: h.message || firstMsg });
    }
    if (has(CHAT_EXHAUST_CODES)) {
      const h = pick(CHAT_EXHAUST_CODES);
      return Object.assign(pack, { kind: "exhausted", code: h.code, message: h.message || firstMsg });
    }
    if (has(CHAT_RISK_CODES)) {
      const h = pick(CHAT_RISK_CODES);
      return Object.assign(pack, { kind: "restricted", code: h.code, message: h.message || firstMsg });
    }
    if (has(CHAT_TRANSIENT_CODES)) {
      const h = pick(CHAT_TRANSIENT_CODES);
      return Object.assign(pack, { kind: "transient", code: h.code, message: h.message || firstMsg });
    }
    if (has(CHAT_GATED_CODES)) {
      const h = pick(CHAT_GATED_CODES);
      return Object.assign(pack, { kind: "gated", code: h.code, message: h.message || firstMsg });
    }
    if (has(CHAT_UNSUPPORTED_CODES)) {
      const h = pick(CHAT_UNSUPPORTED_CODES);
      return Object.assign(pack, { kind: "unsupported", code: h.code, message: h.message || firstMsg });
    }
    if (hit) return Object.assign(pack, { kind: "unknown", code: hit.code, message: hit.message || firstMsg });
    // 没有任何错误帧、且有正文字节 → 真的能出字
    // SSE 规范里 "event:" 后的空格是可选的，上游两种写法都出现过，别写死。
    if (bytes > 0 && /event:\s*(metadata|output|timing_cost|done)/.test(text)) {
      return Object.assign(pack, { kind: "ok", code: 0, message: "" });
    }
    return Object.assign(pack, { kind: "unknown", code: 0, message: "" });
  }
  __name(chatProbeOnce, "chatProbeOnce");
  __name2(chatProbeOnce, "chatProbeOnce");
  // 探活：把「用户真实会用到的每条通道」都打一发，再综合定案。
  //
  // 2026-12-13 修复：旧实现「第一个返回账号级结论的就 return」，只要
  // solo_work_lite/glm-5.2 出字就判 ok —— 而用户实际跑的是
  // solo_work_remote/deepseek-v4.1-flash。实测同一个账号（贝利亚）在
  // lite/glm-5.2 上也回 4011，所以旧代码并非「探不到」，而是**先命中了
  // 别的 function 就停了**，从未真正探到那条会 4011 的通道。
  //
  // 新规则：
  //   · rate / exhausted / restricted / token_dead 是账号级且是坏消息 →
  //     命中即刻定案（省请求，且坏消息优先，不会被后面的 ok 洗白）。
  //   · ok 不再提前返回：ok 只证明「这条通道能出字」，不能证明「账号没被限流」。
  //     继续把剩下的通道打完，最后才综合。
  //   · 全部通道都 ok → ok；有坏消息 → 用最严重的那条；全是名单类
  //     （gated/unsupported/transient）→ 按原优先级给结论。
  const CHAT_BAD_RANK = { rate: 5, exhausted: 4, restricted: 3, token_dead: 2 };
  // 限流状态下多久重探一次。它只决定「什么时候值得再打一发探针」，
  // 不决定「限流什么时候解除」——后者只能由上游的回答决定。
  const BAN_RECHECK_MS = 15 * 6e4;
  async function chatProbe(token, acct) {
    const tries = [];
    const seen = new Set();
    const targets = PROBE_TARGETS && PROBE_TARGETS.length
      ? PROBE_TARGETS
      : PROBE_FUNCTIONS.map(function (f) { return { fn: f, model: PROBE_MODEL }; });
    let worst = null;
    let worstRank = -1;
    let okHit = null;
    let last = null;
    for (const t of targets) {
      const key = t.fn + "|" + t.model;
      if (seen.has(key)) continue;
      seen.add(key);
      let r;
      try {
        r = await chatProbeOnce(token, acct, t.fn, t.model);
      } catch (e) {
        r = { fn: t.fn, kind: "unknown", code: 0, message: String((e && e.message) || e).slice(0, 160), codes: [], bytes: 0, status: 0 };
      }
      tries.push({ fn: r.fn, model: t.model, kind: r.kind, code: r.code, codes: r.codes, status: r.status, bytes: r.bytes });
      last = r;
      const rank = CHAT_BAD_RANK[r.kind];
      if (rank) {
        if (rank > worstRank) { worstRank = rank; worst = r; }
        // 限流是最严重且最常见的坏消息，命中即停，不必再打后面的通道
        if (r.kind === "rate") break;
        continue;
      }
      if (r.kind === "ok" && !okHit) okHit = r;
    }
    if (worst) return Object.assign({}, worst, { tries });
    if (okHit) return Object.assign({}, okHit, { tries });
    return Object.assign({}, last || { kind: "unknown", code: 0, message: "", codes: [], bytes: 0 }, { tries });
  }
  __name(chatProbe, "chatProbe");
  __name2(chatProbe, "chatProbe");
  // 限流是带到期时间的临时状态：到点就当它不存在，页面不该继续挂红章
  function banExpireAt(a) {
    if (!a || a.banState !== "rate") return 0;
    const t = Number(a.banResetAt || 0);
    if (t > 0) return t;
    // 上游没给时间时的兜底：只表示「多久之后该重探一次」，不再表示「限流已解除」。
    //
    // 旧实现返回「探测时间 + 6 小时」，而 banEffState() 一到点就把 rate 当成不存在。
    // 这是「被限流了但页面不显示」的真实成因（2026-12-13 用户报）：Trae 的 4011
    // 正文不带任何时间，banResetAt 永远是 null，于是每 6 小时红章自己消失一次，
    // 用户下次打开看到一片正常，实际请求照样 4011。而且这个「到期」是本地编的，
    // 上游从没说过 6 小时。
    return Number(a.banCheckedAt || 0) + BAN_RECHECK_MS;
  }
  __name(banExpireAt, "banExpireAt");
  function banEffState(a) {
    if (!a || !a.banState) return "";
    if (a.banState === "rate") {
      // 只有上游明确给出的 banResetAt 到点，才算「限流确实解除了」。
      // 上游没给时间（Trae 4011 的常态）时，state 一直是 rate，直到下一次
      // bancheck 真的探通了才清掉 —— 绝不靠本地计时器把它抹掉。
      const t = Number(a.banResetAt || 0);
      if (t > 0 && t <= Date.now()) return "";
      return "rate";
    }
    return a.banState;
  }
  __name(banEffState, "banEffState");
  // 限流/配额的到期时间：上游中文网关若在正文里写了「将在 YYYY-MM-DD HH:MM:SS UTC+8 重置」
  // 就照抄；没写就返回 0。返回 0 意味着「上游没说何时恢复」，调用方必须如实说不知道，
  // 不能自己编一个倒计时——Trae 的 4011 正文本身就不带任何时间。
  function parseResetAt(msg) {
    const s = String(msg || "");
    const re = /(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})\s*UTC\s*([+-])(\d{1,2})(?::?(\d{2}))?/i;
    const m = re.exec(s);
    if (!m) return 0;
    const off = (m[7] === "-" ? -1 : 1) * (Number(m[8]) * 60 + Number(m[9] || 0));
    const utc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]));
    if (!Number.isFinite(utc)) return 0;
    return utc - off * 6e4;
  }
  __name(parseResetAt, "parseResetAt");
  __name2(parseResetAt, "parseResetAt");
  // 探活的唯一真相来源是 chat 网关：签到状态端点（EP.status）只反映签到活动，
  // 账号被 chat 限流时它照样回 200，这正是之前「已经被限流但页面不显示」的根因。
  async function detectBan(token, acct) {
    let probe;
    try {
      probe = await chatProbe(token, acct);
    } catch (e) {
      return { state: "unknown", code: 0, msg: String((e && e.message) || e).slice(0, 160), resetAt: 0, credits: null };
    }
    let credits = null;
    try {
      credits = await creditsOf(token, acct);
    } catch {
      credits = null;
    }
    const mark = (state, code, msg, resetAt) => ({
      state,
      code: code || 0,
      msg: String(msg || "").slice(0, 200),
      resetAt: resetAt || parseResetAt(msg) || 0,
      credits,
      probe: probe.tries || [{ fn: probe.fn, kind: probe.kind, code: probe.code, codes: probe.codes }]
    });
    if (probe.kind === "rate") {
      return mark("rate", probe.code || CODE_RATE, probe.message || "\u4E0A\u6E38\u9650\u6D41\uFF08chat \u63A2\u6D3B\u547D\u4E2D\uFF09");
    }
    if (probe.kind === "exhausted") {
      return mark("exhausted", probe.code, probe.message || "\u79EF\u5206\u5DF2\u7528\u5C3D");
    }
    if (probe.kind === "restricted") {
      return mark("restricted", probe.code, probe.message || "\u98CE\u63A7\u4E34\u65F6\u9650\u5236");
    }
    if (probe.kind === "token_dead") {
      return mark("token_dead", probe.code, probe.message || "\u4EE4\u724C\u5931\u6548");
    }
    if (probe.kind === "unknown" && probe.code) {
      // 认不出的 code 仍要如实反映，不能静默当成功
      return mark("unknown", probe.code, probe.message || ("code " + probe.code));
    }
    // gated / unsupported 说的是「探活模型」而不是账号本身：
    // 这时退回签到状态端点复核，别把一个好好的账号标成受限。
    let st;
    try {
      st = await traeFetch(EP.status, { headers: ugHeaders(token, acct), body: REQ_BODY });
    } catch (e) {
      return mark("unknown", 0, String((e && e.message) || e).slice(0, 160));
    }
    const j = st.json;
    const code = traeCode(j);
    const verdict = traeVerdict(j, st.text);
    const shown = traeShown(j);
    if (st.status === 429 || code === CODE_RATE) {
      return mark("rate", code || CODE_RATE, shown || "\u9650\u6D41");
    }
    if (EXHAUST_CODES.indexOf(code) >= 0) {
      return mark("exhausted", code, shown || "\u79EF\u5206\u5DF2\u7528\u5C3D");
    }
    // 封禁文案优先于「令牌失效」：被封号时上游同样回鉴权失败，只认 code 会误判成掉令牌
    if (BAN_MARKERS.some((m) => verdict.indexOf(m.toLowerCase()) >= 0)) {
      return mark("banned", code, shown || "\u8D26\u53F7\u5B58\u5728\u5F02\u5E38\u884C\u4E3A\uFF0C\u5DF2\u88AB\u9650\u5236\u4F7F\u7528");
    }
    if (st.status === 403) {
      return mark("restricted", code, shown || "\u8BF7\u6C42\u88AB\u7B56\u7565\u62D2\u7EDD");
    }
    if (AUTH_FAIL_CODES.indexOf(code) >= 0 || st.status === 401) {
      return mark("token_dead", code, shown || "\u4EE4\u724C\u5931\u6548");
    }
    if (code !== 0) {
      return mark("unknown", code, shown || ("code " + code));
    }
    if (j && j.enable === false) {
      return mark("restricted", 0, "\u7B7E\u5230\u6D3B\u52A8\u672A\u5BF9\u8BE5\u8D26\u53F7\u5F00\u653E");
    }
    const left = typeof credits === "number" ? credits : (j && typeof j.credits === "number" ? j.credits : null);
    if (typeof left === "number" && left <= 0) {
      return mark("exhausted", 0, "\u79EF\u5206\u5DF2\u7528\u5C3D");
    }
    // chat 探活能出字 = 真的可用；此时若被 gated/unsupported 挡住只是探活模型的问题，
    // 在 msg 里说清楚，state 仍然是 ok。
    const note = probe.kind === "ok" ? "" : "\u63A2\u6D3B\u901A\u9053 " + (probe.tries || []).map(function (t) { return t.fn + "/" + (t.model || PROBE_MODEL); }).join("\u3001") + " \u90FD\u4E0D\u53EF\u7528\uFF08" + probe.kind + " " + (probe.code || "") + "\uFF09\uFF0C\u5DF2\u6539\u7528\u7B7E\u5230\u72B6\u6001\u5224\u5B9A";
    return { state: "ok", code: 0, msg: note, resetAt: 0, credits: left, probe: probe.tries || [] };
  }
  __name(detectBan, "detectBan");
  async function handleBanCheck(request, env, onlyId) {
    let list = await listAccounts(env);
    if (onlyId) list = list.filter((x) => String((x && x.id) || "") === String(onlyId));
    const out = [];
    for (const meta of list) {
      const a = await getAccount(env, meta.id);
      if (!a) continue;
      const row = { id: a.id, label: a.label };
      try {
        let token = String(a.accessToken || "");
        const exp = jwtExp(token);
        if (!token || !exp || exp * 1e3 - Date.now() < 12e4) {
          const t = await refreshTokens(a);
          token = t.accessToken;
          a.refreshToken = t.refreshToken;
          a.accessToken = token;
          a.accessExp = jwtExp(token);
          a.tokenRefreshedAt = Date.now();
          await putAccount(env, a);
        }
        const v = await detectBan(token, a);
        // KV 每日写入有硬上限（免费 1000 次），每小时无条件回写会把额度烧完，
        // 然后签到结果写不进去、索引也无法自愈。只有状态真变了才落库。
        const changed = a.banState !== v.state
          || (a.banMsg || "") !== (v.msg || "")
          || (a.banCode || null) !== (v.code || null)
          || (a.banResetAt || null) !== (v.resetAt || null);
        a.banState = v.state;
        a.banMsg = v.msg || "";
        a.banCode = v.code || null;
        a.banCheckedAt = Date.now();
        a.banResetAt = v.resetAt || null;
        // 探测轨迹留在账号上：出问题时能直接看到「哪个 function 回了哪个 code」，
        // 不用再让用户复现一次。
        if (Array.isArray(v.probe)) a.banProbe = v.probe.slice(0, 4);
        if (typeof v.credits === "number") a.credits = Math.round(v.credits * 100) / 100;
        if (changed) await putAccount(env, a).catch(() => null);
        row.banState = v.state;
        row.banMsg = a.banMsg;
        row.banCode = a.banCode;
        row.banResetAt = a.banResetAt;
        row.banProbe = a.banProbe || null;
        row.credits = a.credits == null ? null : a.credits;
      } catch (e) {
        const msg = String((e && e.message) || e).slice(0, 160);
        // 只有「刷新令牌被上游拒绝」才算掉令牌；网络类异常保持 unknown，别把账号标死
        const isAuth = /refresh|token|\u4EE4\u724C|\u5931\u6548|authenticate/i.test(msg);
        a.banState = isAuth ? "token_dead" : "unknown";
        a.banMsg = msg;
        a.banCheckedAt = Date.now();
        a.banResetAt = null;
        a.banProbe = null;
        await putAccount(env, a).catch(() => null);
        row.banState = a.banState;
        row.banMsg = msg;
        row.banResetAt = null;
        row.banProbe = null;
      }
      out.push(row);
    }
    return json2({
      at: new Date(Date.now() + 8 * 36e5).toISOString().replace("Z", " +08:00"),
      accounts: out.length,
      banned: out.filter((r) => r.banState === "banned").length,
      results: out
    });
  }
  __name(handleBanCheck, "handleBanCheck");
  const acctKey = /* @__PURE__ */ __name2((id) => `acct:${id}`, "acctKey");
  const INDEX_KEY = "index:accounts";
  async function listAccounts(env) {
    const raw = await env.TRAE_KV.get(INDEX_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    // 索引去重：历史版本曾因「先写 acct: 再列索引」写进重复项，这里按 id 收敛，
    // 否则界面上同一个账号会显示两行、计数翻倍。
    const seen = new Set();
    const list = [];
    let dirty = false;
    for (const x of parsed) {
      const id = x && x.id;
      if (!id) {
        dirty = true;
        continue;
      }
      if (seen.has(id)) {
        dirty = true;
        continue;
      }
      seen.add(id);
      list.push(x);
    }
    const have = seen;
    // KV.list 是独立计费的「list 操作」（1000 次/天），而 listAccounts 在一次
    // /api/balance 里会被平台×账号反复调用。索引里已经存了完整列表，
    // 平时靠 get 读索引就够；只有索引缺失或明显不一致时才做一次 scan 自愈。
    const needScan = !raw || !list.length;
    const scan = needScan
      ? await env.TRAE_KV.list({ prefix: "acct:" }).catch(() => null)
      : null;
    const keys = scan && scan.keys ? scan.keys : [];
    let changed = dirty;
    // 索引里指向已经不存在的 acct: 键时，说明这个账号早被删掉或键丢了，
    // 但索引没跟着更新；不清掉的话界面上会一直挂一行点不动的幽灵账号。
    // 只在 list 明确完整时才剔除，避免读到半截列表就误删真实账号。
    if (scan && keys.length && scan.list_complete !== false) {
      const alive = new Set(keys.map((k) => String(k.name || "").replace(/^acct:/, "")));
      for (let i = list.length - 1; i >= 0; i--) {
        if (!alive.has(list[i].id)) {
          list.splice(i, 1);
          changed = true;
        }
      }
    }
    for (const k of keys) {
      const id = String(k.name || "").replace(/^acct:/, "");
      if (!id || have.has(id)) continue;
      let meta = { id, label: id.slice(0, 8), createdAt: 0 };
      try {
        const acct = await getAccount(env, id);
        if (acct) meta = { id, label: acct.label || meta.label, createdAt: acct.createdAt || 0 };
      } catch {
      }
      list.push(meta);
      have.add(id);
      changed = true;
    }
    if (changed) await saveIndex(env, list).catch(() => null);
    return list;
  }
  __name(listAccounts, "listAccounts");
  __name2(listAccounts, "listAccounts");
  async function saveIndex(env, list) {
    await env.TRAE_KV.put(INDEX_KEY, JSON.stringify(list));
    // \u7D22\u5F15\u4E00\u53D8\uFF0C\u4F59\u989D\u7F13\u5B58\u548C\u5F53\u5929\u7684"\u5DF2\u5168\u90E8\u7B7E\u5230"\u6807\u8BB0\u90FD\u5FC5\u987B\u5931\u6548\uFF0C
    // \u5426\u5219\u65B0\u52A0\u7684\u8D26\u53F7 2 \u5206\u949F\u5185\u770B\u4E0D\u5230\u4F59\u989D\u3001\u5220\u6389\u7684\u8D26\u53F7\u8FD8\u4F1A\u51FA\u73B0\u5728"\u5373\u5C06\u8FC7\u671F"\u91CC\u3002
    if (env.ROOT_KV) {
      await env.ROOT_KV.delete("bal:cache").catch(() => null);
      const dk = new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10);
      await env.ROOT_KV.delete("daydone:" + dk).catch(() => null);
    }
  }
  __name(saveIndex, "saveIndex");
  __name2(saveIndex, "saveIndex");
  async function getAccount(env, id) {
    const raw = await env.TRAE_KV.get(acctKey(id));
    if (!raw) return null;
    return openRecord(env, raw);
  }
  __name(getAccount, "getAccount");
  __name2(getAccount, "getAccount");
  async function putAccount(env, acct) {
    await env.TRAE_KV.put(acctKey(acct.id), await sealRecord(env, acct));
  }
  // 落库失败（KV 写入额度耗尽、临时故障）不能把上游已经签到的结果改判成失败。
  // 这里把异常吞掉并返回 false，调用方用 saved 字段告知前端。
  async function safePutAccount(env, acct) {
    try {
      await putAccount(env, acct);
      return true;
    } catch (e) {
      console.log("putAccount failed:", String((e && e.message) || e));
      return false;
    }
  }
  __name(safePutAccount, "safePutAccount");
  __name2(safePutAccount, "safePutAccount");
  __name(putAccount, "putAccount");
  __name2(putAccount, "putAccount");
  const bjDay = /* @__PURE__ */ __name2((ms = Date.now()) => new Date(ms + 8 * 36e5).toISOString().slice(0, 10), "bjDay");
  const bjHour = /* @__PURE__ */ __name2((ms = Date.now()) => new Date(ms + 8 * 36e5).getUTCHours(), "bjHour");
  function cooldownMinutes() {
    return bjHour() === 0 ? PEAK_COOLDOWN_MIN : COOLDOWN_MIN;
  }
  __name(cooldownMinutes, "cooldownMinutes");
  __name2(cooldownMinutes, "cooldownMinutes");
  async function signinOne(env, acct, { force = false } = {}) {
    const now = Date.now();
    const today = bjDay(now);
    const base = { id: acct.id, label: acct.label };
    if (!force && Number(acct.cooldownUntil || 0) > now) {
      const left = Math.ceil((acct.cooldownUntil - now) / 6e4);
      return { ...base, state: "cooldown", msg: `\u9650\u6D41\u51B7\u5374\u4E2D\uFF0C\u7EA6 ${left} \u5206\u949F` };
    }
    if (!force && acct.lastOkDate === today) {
      return { ...base, state: "skipped", msg: "\u4ECA\u65E5\u5DF2\u5B8C\u6210" };
    }
    let token = String(acct.accessToken || "");
    const exp = jwtExp(token);
    const usable = token && (!exp || exp * 1e3 - now > 12e4);
    if (!usable) {
      try {
        const t = await refreshTokens(acct);
        token = t.accessToken;
        acct.refreshToken = t.refreshToken;
        acct.accessToken = token;
        acct.accessExp = jwtExp(token);
        acct.tokenRefreshedAt = now;
          await safePutAccount(env, acct);
      } catch (e) {
        acct.lastState = "token_dead";
        acct.lastMsg = e.message;
        acct.lastRun = now;
        await safePutAccount(env, acct);
        return { ...base, state: "token_dead", msg: e.message };
      }
    }
    let res = await claim(token, acct);
    if (AUTH_FAIL_CODES.includes(res.code)) {
      try {
        const t = await refreshTokens(acct);
        token = t.accessToken;
        acct.refreshToken = t.refreshToken;
        acct.accessToken = token;
        acct.accessExp = jwtExp(token);
        await safePutAccount(env, acct);
        res = await claim(token, acct);
      } catch (e) {
        acct.lastState = "token_dead";
        acct.lastMsg = e.message;
        acct.lastRun = now;
        await safePutAccount(env, acct);
        return { ...base, state: "token_dead", msg: e.message };
      }
    }
    acct.lastRun = now;
    if (res.code === CODE_RATE || res.status === 429 || res.status >= 500) {
      const mins = cooldownMinutes();
      acct.cooldownUntil = now + mins * 6e4;
      acct.lastState = "rate";
      acct.lastMsg = `\u9650\u6D41 9074\uFF0C\u51B7\u5374 ${mins} \u5206\u949F`;
      await safePutAccount(env, acct);
      return { ...base, state: "rate", msg: acct.lastMsg };
    }
    if (res.code === CODE_ALREADY) {
      acct.lastState = "already";
      acct.lastMsg = "\u4ECA\u65E5\u5DF2\u7B7E";
      acct.lastOkDate = today;
      acct.cooldownUntil = 0;
      const st = await statusOf(token, acct).catch(() => null);
      if (st?.ok) {
        acct.credits = st.credits ?? acct.credits ?? null;
        acct.checkedIn = true;
      }
      const okA = await safePutAccount(env, acct);
      return { ...base, state: "already", msg: "\u4ECA\u65E5\u5DF2\u7B7E", credits: acct.credits ?? null, saved: okA };
    }
    if (res.code !== CODE_OK) {
      acct.lastState = "error";
      acct.lastMsg = `\u7B7E\u5230\u5931\u8D25 code=${res.code} ${res.msg ?? ""}`.trim();
      await safePutAccount(env, acct);
      return { ...base, state: "error", msg: acct.lastMsg };
    }
    let confirmed = false;
    let credits = null;
    try {
      const st = await statusOf(token, acct);
      if (st.ok) {
        confirmed = st.checked === true;
        credits = st.credits;
      }
    } catch {
    }
    if (!confirmed) {
      const bal2 = await creditsOf(token, acct).catch(() => null);
      acct.lastState = "pending";
      acct.lastMsg = "\u5DF2\u63D0\u4EA4\uFF0C\u4F46\u56DE\u67E5\u672A\u786E\u8BA4\uFF0C\u7B49\u4E0B\u8F6E\u518D\u8BD5";
      acct.credits = bal2 ?? credits ?? acct.credits ?? null;
      acct.cooldownUntil = now + 12 * 6e4;
      const okP = await safePutAccount(env, acct);
      return { ...base, state: "pending", msg: acct.lastMsg, credits: acct.credits ?? null, saved: okP };
    }
    const bal = await creditsOf(token, acct).catch(() => null);
    acct.lastState = "checked";
    acct.lastMsg = res.points ? `+${res.points} \u79EF\u5206` : "\u7B7E\u5230\u6210\u529F";
    acct.lastOkDate = today;
    acct.lastCredit = res.points ?? null;
    acct.totalCredit = (acct.totalCredit ?? 0) + (Number(res.points) || 0);
    acct.totalSigned = (acct.totalSigned ?? 0) + 1;
    acct.credits = bal ?? credits ?? acct.credits ?? null;
    acct.checkedIn = true;
    acct.cooldownUntil = 0;
    const okS = await safePutAccount(env, acct);
    return {
      ...base,
      state: "checked",
      msg: acct.lastMsg,
      credits: acct.credits ?? null,
      points: res.points ?? null,
      saved: okS
    };
  }
  __name(signinOne, "signinOne");
  __name2(signinOne, "signinOne");
  function json2(data, status = 200) {
    return new Response(JSON.stringify(data, null, 2), {
      status,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
    });
  }
  __name(json2, "json2");
  __name2(json2, "json");
  function requireAdmin2(request, env) {
    const url = new URL(request.url);
    const given = request.headers.get("X-Admin-Token") || (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!env.ADMIN_TOKEN) return { ok: false, res: json2({ error: "\u672A\u914D\u7F6E ADMIN_TOKEN" }, 500) };
    if (!timingSafeEqual(given, env.ADMIN_TOKEN)) return { ok: false, res: json2({ error: "\u767B\u5F55\u5BC6\u7801\u4E0D\u6B63\u786E" }, 401) };
    return { ok: true };
  }
  __name(requireAdmin2, "requireAdmin2");
  __name2(requireAdmin2, "requireAdmin");
  function requireCron2(request, env) {
    const secret = env.CRON_SECRET;
    const url = new URL(request.url);
    const given = request.headers.get("X-Cron-Secret") || "";
    if (!secret) return { ok: false, res: json2({ error: "\u672A\u914D\u7F6E CRON_SECRET" }, 500) };
    if (!timingSafeEqual(given, secret)) return { ok: false, res: json2({ error: "\u53E3\u4EE4\u4E0D\u5BF9" }, 401) };
    return { ok: true };
  }
  __name(requireCron2, "requireCron2");
  __name2(requireCron2, "requireCron");
  async function readBody(request) {
    try {
      return await request.json();
    } catch {
      return {};
    }
  }
  __name(readBody, "readBody");
  __name2(readBody, "readBody");
  async function handleRemove(request, env) {
    const body = await readBody(request);
    const id = String(body.id ?? "").trim();
    if (!id) return json2({ error: "\u7F3A\u5C11 id" }, 400);
    await env.TRAE_KV.delete(acctKey(id));
    const list = (await listAccounts(env)).filter((x) => x.id !== id);
    await saveIndex(env, list);
    // 删账号后必须清掉余额缓存，否则「即将过期」会继续显示已删账号
    const rk = env.ROOT_KV || null;
    if (rk) await rk.delete("bal:cache").catch(() => null);
    return json2({ ok: true, removed: id });
  }
  __name(handleRemove, "handleRemove");
  __name2(handleRemove, "handleRemove");
  async function handleRename(request, env) {
    const body = await readBody(request);
    const id = String(body.id ?? "").trim();
    const label = String(body.label ?? "").trim().slice(0, 40);
    if (!id) return json2({ error: "\u7F3A\u5C11 id" }, 400);
    if (!label) return json2({ error: "\u5907\u6CE8\u4E0D\u80FD\u4E3A\u7A7A" }, 400);
    const acct = await getAccount(env, id);
    if (!acct) return json2({ error: "\u8D26\u53F7\u4E0D\u5B58\u5728" }, 404);
    acct.label = label;
    await safePutAccount(env, acct);
    const list = await listAccounts(env);
    await saveIndex(env, list.map((x) => x.id === id ? { ...x, label } : x));
    return json2({ ok: true, id, label });
  }
  __name(handleRename, "handleRename");
  __name2(handleRename, "handleRename");
  /**
   * 导入「只有 refreshToken、没有设备私钥」的账号。
   *
   * 为什么需要它：扫码登录会在本服务里现生成设备密钥，账号带 privateKeyPem，刷新走
   * 带签名的 ExchangeToken；而 DSH 插件（dsh-connect-trae）落盘的是
   * `~/.dsh/.trae-auth.cn.json` —— 只有 accessToken/refreshToken，没有设备密钥。
   * 这类账号以前根本进不了签到池，于是「DSH 里明明被 4011 限流、签到页却看不到」
   * （2026-12-13 用户报的正是这个：被限流的账号叫「贝利亚」，压根不在池子里）。
   *
   * 刷新路径：refreshTokens() 里 hasKeys=false 的分支走 legacy ExchangeToken，
   * 按 clientId 逐个试（实测必须用 ono9krqynydwx5，en1oxy7wnw8j9n 会回 10101
   * "refresh token is not matched to the client"）。
   */
  async function handleImportToken(request, env) {
    const body = await readBody(request);
    const raw = body && (body.json !== void 0 ? body.json : body.text !== void 0 ? body.text : body);
    let items = [];
    if (typeof raw === "string") {
      const s = raw.trim();
      if (!s) return json2({ error: "\u8BF7\u7C98\u5165 refreshToken \u6216 .trae-auth.cn.json \u5185\u5BB9" }, 400);
      try {
        const j = JSON.parse(s);
        items = Array.isArray(j) ? j : (j.credentials || [j]);
      } catch {
        // 裸 token 字符串：一段 refreshToken 直接当一条记录
        items = [{ refreshToken: s }];
      }
    } else if (Array.isArray(raw)) {
      items = raw;
    } else if (raw && typeof raw === "object") {
      items = raw.credentials || [raw];
    }
    if (!items.length) return json2({ error: "\u6CA1\u89E3\u6790\u51FA\u4EFB\u4F55\u8D26\u53F7" }, 400);

    const out = [];
    for (const it of items) {
      if (!it || typeof it !== "object") continue;
      const rt = String(it.refreshToken || it.refresh_token || it.RefreshToken || "").trim();
      if (!rt) { out.push({ ok: false, error: "missing refreshToken" }); continue; }
      const at = String(it.accessToken || it.access_token || "").trim();
      const label = String(it.accountName || it.label || it.nickname || "").trim()
        || nicknameFromJwt(at) || nicknameFromJwt(rt) || ("Trae-" + rt.slice(-4));
      const acct = {
        id: randomId(9),
        label: label.slice(0, 40),
        refreshToken: rt,
        accessToken: at,
        // 没有设备私钥：refreshTokens() 会自动走 legacy 分支
        deviceId: String(it.deviceId || it.device_id || ""),
        machineId: String(it.machineId || it.machine_id || ""),
        privateKeyPem: "",
        publicKeyPem: "",
        deviceName: "PC",
        deviceModel: "",
        deviceBrand: "",
        deviceType: "Windows",
        osInfo: "Windows",
        osVersion: "10.0.19045",
        // 实测这类 RT 属于 IDE_PC(ono9krqynydwx5)，写进账号里让刷新优先用它
        clientId: String(it.clientId || CLIENT_ID_IDE),
        platformCode: String(it.platformCode || "IDE_PC"),
        source: "token",
        createdAt: Date.now(),
        lastState: "new",
        lastMsg: "\u5BFC\u5165\u4EE4\u724C\uFF0C\u5C1A\u672A\u8FD0\u884C",
        cooldownUntil: 0
      };
      const list = await listAccounts(env);
      // 同一条 RT 重复导入时直接复用，避免界面上出现两个同源账号
      let dup = null;
      for (const m of list) {
        const old = await getAccount(env, m.id).catch(() => null);
        if (old && String(old.refreshToken || "") === rt) { dup = old; break; }
      }
      if (dup) {
        out.push({ ok: true, id: dup.id, label: dup.label, dedup: true });
        continue;
      }
      await safePutAccount(env, acct);
      list.push({ id: acct.id, label: acct.label, createdAt: acct.createdAt });
      await saveIndex(env, list);
      out.push({ ok: true, id: acct.id, label: acct.label, dedup: false });
    }
    return json2({ ok: true, count: out.filter((x) => x.ok).length, results: out });
  }
  __name(handleImportToken, "handleImportToken");
  __name2(handleImportToken, "handleImportToken");
  async function handleExportAccounts(request, env, onlyId) {
    const list = await listAccounts(env);
    const out = [];
    for (const meta of list) {
      if (onlyId && String(meta.id) !== String(onlyId)) continue;
      const a = await getAccount(env, meta.id);
      if (!a) continue;
      // Trae 靠设备密钥签名换令牌，设备凭证缺一不可，导出必须全带上，
      // 否则拿到文件也登不回去。
      out.push({
        id: a.id,
        label: a.label,
        refreshToken: a.refreshToken || "",
        deviceId: a.deviceId || "",
        machineId: a.machineId || "",
        privateKeyPem: a.privateKeyPem || "",
        publicKeyPem: a.publicKeyPem || "",
        deviceName: a.deviceName || "",
        deviceModel: a.deviceModel || "",
        deviceBrand: a.deviceBrand || "",
        deviceType: a.deviceType || "",
        osInfo: a.osInfo || "",
        osVersion: a.osVersion || "",
        clientId: a.clientId || "",
        platformCode: a.platformCode || "",
        source: a.source || "",
        createdAt: a.createdAt || null,
        lastOkDate: a.lastOkDate || null,
        streak: a.streak ?? null,
        credits: a.credits ?? null
      });
    }
    return json2({ platform: "trae", count: out.length, exportedAt: Date.now(), accounts: out });
  }
  async function handleList(request, env) {
    const list = await listAccounts(env);
    const out = [];
    const now = Date.now();
    const today = bjDay(now);
    for (const meta of list) {
      const a = await getAccount(env, meta.id);
      if (!a) continue;
      out.push({
        id: a.id,
        label: a.label,
        lastState: a.lastState,
        lastMsg: a.lastMsg,
        lastRun: a.lastRun ? new Date(a.lastRun + 8 * 36e5).toISOString().replace("Z", " +08:00") : null,
        lastOkDate: a.lastOkDate ?? null,
        lastCredit: a.lastCredit ?? null,
        credits: typeof a.credits === "number" ? Math.round(a.credits * 100) / 100 : null,
        totalCredit: a.totalCredit ?? 0,
        totalSigned: a.totalSigned ?? 0,
        cooldownUntil: Number(a.cooldownUntil || 0) > now ? a.cooldownUntil : 0,
        banState: banEffState(a),
        banMsg: banEffState(a) === "banned" ? "\u8D26\u53F7\u5B58\u5728\u5F02\u5E38\u884C\u4E3A\uFF0C\u5DF2\u88AB\u9650\u5236\u4F7F\u7528\uFF08\u4E0A\u6E38\u98CE\u63A7\uFF09" : (banEffState(a) === "" ? "" : (a.banMsg || "")),
        banCode: banEffState(a) === "" ? null : (a.banCode == null ? null : a.banCode),
        banResetAt: banEffState(a) === "rate" ? (a.banResetAt || null) : null,
        // 检测时间始终下发（不随 banState 清空而消失）：前端要能显示「上次检测 N 分钟前」，
        // 用户才分得清「真的正常」和「根本没检测过」。
        banCheckedAt: a.banCheckedAt || null,
        banProbe: Array.isArray(a.banProbe) ? a.banProbe : null,
        hasKeys: !!(a.privateKeyPem && a.publicKeyPem),
        hasDevice: !!String(a.deviceId || "").trim(),
        // 鏈嶅姟绔綋鍦哄垽瀹氾紝閬垮厤鍓嶇鎷垮巻鍙茬姸鎬佽法澶╂畫鐣?
        today,
        signedToday: a.lastOkDate === today,
        ranToday: a.lastRun ? bjDay(a.lastRun) === today : false
        // 浠ょ墝涓庣閽ユ案涓嶄笅鍙?
      });
    }
    return json2({ count: out.length, today, accounts: out });
  }
  __name(handleList, "handleList");
  async function handleProbe(request, env, onlyId) {
    const out = [];
    var metaList = await listAccounts(env);
    if (onlyId) metaList = metaList.filter(function (x) { return String((x && x.id) || "") === String(onlyId); });
    for (const meta of metaList) {
      const acct = await getAccount(env, meta.id);
      if (!acct) continue;
      const row = { id: acct.id, label: acct.label, accessExp: acct.accessExp || null };
      try {
        let token = String(acct.accessToken || "");
        if (!token || !acct.accessExp || acct.accessExp * 1e3 < Date.now() + 6e4) {
          const t = await refreshTokens(acct);
          token = t.accessToken;
          acct.refreshToken = t.refreshToken;
          acct.accessToken = token;
          acct.accessExp = jwtExp(token);
          await safePutAccount(env, acct);
        }
        const st = await traeFetch(EP.status, { headers: ugHeaders(token, acct), body: REQ_BODY });
        const en = await traeFetch(EP.entitle, { headers: ugHeaders(token, acct), body: '{"require_usage": true}' });
        row.status = st.json;
        row.entitle = en.json;
      } catch (e) {
        row.error = String(e && e.message || e);
      }
      out.push(row);
    }
    return json2({ accounts: out }, 200);
  }
  __name(handleProbe, "handleProbe");
  __name2(handleProbe, "handleProbe");
  __name2(handleList, "handleList");
  async function handleRun(request, env, force, onlyId) {
    let list = await listAccounts(env);
    // \u6309\u5355\u4E2A\u8D26\u53F7\u8DD1\uFF1A\u8BA9\u8D26\u53F7\u591A\u7684\u573A\u666F\u80FD\u62C6\u6210\u591A\u6B21\u72EC\u7ACB\u8C03\u7528\uFF0C
    // \u907F\u5F00\u5355 invocation 50 \u6B21 subrequest \u4E0A\u9650
    if (onlyId) list = list.filter((x) => String(x && x.id || "") === String(onlyId));
    const results = [];
    for (const meta of list) {
      const a = await getAccount(env, meta.id);
      if (!a) continue;
      try {
        results.push(await signinOne(env, a, { force }));
      } catch (e) {
        results.push({ id: a.id, label: a.label, state: "error", msg: e.message });
      }
    }
    return json2({
      at: new Date(Date.now() + 8 * 36e5).toISOString().replace("Z", " +08:00"),
      accounts: results.length,
      checked: results.filter((r) => r.state === "checked").length,
      already: results.filter((r) => ["already", "skipped"].includes(r.state)).length,
      failed: results.filter((r) => ["error", "token_dead"].includes(r.state)).length,
      cooling: results.filter((r) => ["rate", "cooldown", "pending"].includes(r.state)).length,
      results
    });
  }
  __name(handleRun, "handleRun");
  __name2(handleRun, "handleRun");
  const b64std = /* @__PURE__ */ __name2((buf) => b64encode(buf), "b64std");
  function toPem(der, label) {
    const b = b64std(der);
    const lines = b.match(/.{1,64}/g) || [];
    return `-----BEGIN ${label}-----
${lines.join("\n")}
-----END ${label}-----`;
  }
  __name(toPem, "toPem");
  __name2(toPem, "toPem");
  async function genDeviceIdentity() {
    const kp = await crypto.subtle.generateKey(ecdsaAlg, true, ["sign", "verify"]);
    const pkcs8 = await crypto.subtle.exportKey("pkcs8", kp.privateKey);
    const spki = await crypto.subtle.exportKey("spki", kp.publicKey);
    return {
      privateKeyPem: toPem(pkcs8, "PRIVATE KEY"),
      publicKeyPem: toPem(spki, "PUBLIC KEY")
    };
  }
  __name(genDeviceIdentity, "genDeviceIdentity");
  __name2(genDeviceIdentity, "genDeviceIdentity");
  function genDeviceId() {
    const a = crypto.getRandomValues(new Uint8Array(15));
    let s = String(1 + a[0] % 9);
    for (let i = 1; i < 15; i++) s += String(a[i] % 10);
    return s;
  }
  __name(genDeviceId, "genDeviceId");
  __name2(genDeviceId, "genDeviceId");
  async function pkcePair() {
    const verifier = randomHex(32);
    const digest = await crypto.subtle.digest("SHA-256", enc.encode(verifier));
    return { verifier, challenge: b64urlEncode(digest) };
  }
  __name(pkcePair, "pkcePair");
  __name2(pkcePair, "pkcePair");
  function qsQuote(v) {
    return encodeURIComponent(String(v)).replace(/%2F/g, "/");
  }
  __name(qsQuote, "qsQuote");
  __name2(qsQuote, "qsQuote");
  function buildAuthorizeUrl(o) {
    const params = [
      ["login_version", "1"],
      ["auth_from", o.authFrom],
      ["login_channel", "native_ide"],
      ["plugin_version", OAUTH_PLUGIN_VERSION],
      ["auth_type", "local"],
      ["client_id", o.clientId],
      ["redirect", "0"],
      ["login_trace_id", o.trace],
      ["auth_callback_url", o.callback],
      ["machine_id", o.machineId],
      ["device_id", o.deviceId],
      ["x_device_id", o.deviceId],
      ["x_machine_id", o.machineId],
      ["x_device_brand", "PC"],
      ["x_device_type", "Windows"],
      ["x_os_version", "10.0.19045"],
      ["x_env", ""],
      ["x_app_version", OAUTH_APP_VERSION],
      ["x_app_type", "stable"],
      ["code_challenge", o.challenge],
      ["code_challenge_method", "S256"],
      ["channel_name", "common"]
    ];
    return AUTHORIZE_BASE + "/authorization?" + params.map(([k, v]) => k + "=" + qsQuote(v)).join("&");
  }
  __name(buildAuthorizeUrl, "buildAuthorizeUrl");
  __name2(buildAuthorizeUrl, "buildAuthorizeUrl");
  function hostBase(h) {
    const s = String(h || "").trim();
    if (!s) return "https://api.trae.cn";
    if (/^https?:\/\//i.test(s)) return s.replace(/\/+$/, "");
    return "https://" + s.replace(/\/+$/, "");
  }
  __name(hostBase, "hostBase");
  __name2(hostBase, "hostBase");
  function deepFind(obj, keys, depth = 0) {
    if (!obj || typeof obj !== "object" || depth > 6) return "";
    for (const k of keys) {
      const v = obj[k];
      if (typeof v === "string" && v.trim()) return v.trim();
    }
    for (const v of Object.values(obj)) {
      const r = deepFind(v, keys, depth + 1);
      if (r) return r;
    }
    return "";
  }
  __name(deepFind, "deepFind");
  __name2(deepFind, "deepFind");
  const ACCESS_KEYS = ["AccessToken", "access_token", "token", "Jwt", "JWT"];
  const REFRESH_KEYS = ["RefreshToken", "refresh_token"];
  const NICK_KEYS = [
    "Nickname",
    "nickname",
    "NickName",
    "nick_name",
    "UserName",
    "userName",
    "user_name",
    "username",
    "ScreenName",
    "screen_name",
    "DisplayName",
    "displayName",
    "display_name",
    "Name",
    "name"
  ];
  function pickNickname(obj, depth = 0) {
    if (!obj || typeof obj !== "object" || depth > 5) return "";
    for (const k of NICK_KEYS) {
      const v = obj[k];
      if (typeof v === "string") {
        const s = v.trim();
        if (s && s.length <= 32 && !/^(pc|windows|web|ide|trae|unknown)$/i.test(s)) return s;
      }
    }
    for (const v of Object.values(obj)) {
      if (v && typeof v === "object") {
        const r = pickNickname(v, depth + 1);
        if (r) return r;
      }
    }
    return "";
  }
  __name(pickNickname, "pickNickname");
  __name2(pickNickname, "pickNickname");
  function nicknameFromJwt(tok) {
    const parts = String(tok || "").split(".");
    if (parts.length < 3) return "";
    try {
      return pickNickname(JSON.parse(dec.decode(b64urlDecode(parts[1]))));
    } catch {
      return "";
    }
  }
  __name(nicknameFromJwt, "nicknameFromJwt");
  __name2(nicknameFromJwt, "nicknameFromJwt");
  function describeExchangeErr(json3, text, status) {
    const err = json3?.ResponseMetadata?.Error || json3?.error || {};
    const code = err.Code ?? json3?.code;
    const msg = err.Data && err.Data["__Message.error"] || err.Message || json3?.message || json3?.msg || String(text || "").slice(0, 160);
    return `code=${code ?? "?"} ${msg} (HTTP ${status})`;
  }
  __name(describeExchangeErr, "describeExchangeErr");
  __name2(describeExchangeErr, "describeExchangeErr");
  async function exchangeAuthCode({ authCode, verifier, device, clientId, platform, host }) {
    const dev = {
      DeviceID: String(device.deviceId || ""),
      MachineID: String(device.machineId || ""),
      PlatformCode: platform,
      DeviceType: "PC",
      DeviceName: "PC",
      DeviceModel: "",
      ClientVersion: OAUTH_APP_VERSION,
      DevicePublicKey: String(device.publicKeyPem || ""),
      DeviceBrand: "",
      DeviceCPU: "",
      OSInfo: "Windows",
      OSVersion: "10.0.19045"
    };
    const baseHeaders = {
      Accept: "*/*",
      "User-Agent": "Trae/" + OAUTH_APP_VERSION,
      "x-device-id": dev.DeviceID,
      "x-app-id": OAUTH_APP_ID,
      "x-platform-code": platform
    };
    const variants = [
      {
        tag: "DeviceInfo",
        url: hostBase(host) + EP.exchange,
        headers: { ...baseHeaders, "x-cloudide-token": "" },
        body: {
          ClientID: clientId,
          AuthCode: authCode,
          CodeVerifier: verifier,
          DeviceInfo: dev,
          IDEVersion: OAUTH_APP_VERSION
        }
      },
      {
        tag: "AuthCode",
        url: EP.exchangeLegacy,
        headers: baseHeaders,
        body: {
          ClientID: clientId,
          AuthCode: authCode,
          CodeVerifier: verifier,
          DeviceID: dev.DeviceID,
          PlatformCode: platform
        }
      },
      {
        tag: "Code",
        url: EP.exchangeLegacy,
        headers: baseHeaders,
        body: {
          ClientID: clientId,
          Code: authCode,
          CodeVerifier: verifier,
          DeviceID: dev.DeviceID,
          PlatformCode: platform
        }
      }
    ];
    const errors = [];
    for (const v of variants) {
      const { status, json: json3, text } = await traeFetch(v.url, {
        method: "POST",
        headers: v.headers,
        body: JSON.stringify(v.body)
      });
      const refreshToken = deepFind(json3, REFRESH_KEYS);
      const accessToken = deepFind(json3, ACCESS_KEYS);
      if (refreshToken) {
        return { tokens: { refreshToken, accessToken }, tag: v.tag, name: pickNickname(json3) || nicknameFromJwt(accessToken) };
      }
      if (accessToken) {
        errors.push(`${v.tag}: \u54CD\u5E94\u53EA\u6709 AccessToken\uFF0C\u6CA1\u6709 RefreshToken\uFF08\u65E0\u6CD5\u7EED\u671F\uFF09${describeExchangeErr(json3, text, status)}`);
      } else {
        errors.push(`${v.tag}: ${describeExchangeErr(json3, text, status)}`);
      }
    }
    throw new Error("\u767B\u5F55\u5931\u8D25 \u2192 " + errors.join(" | "));
  }
  __name(exchangeAuthCode, "exchangeAuthCode");
  __name2(exchangeAuthCode, "exchangeAuthCode");
  const loginKey = /* @__PURE__ */ __name2((trace) => `login:${trace}`, "loginKey");
  async function putLoginSession(env, sess) {
    await env.TRAE_KV.put(loginKey(sess.trace), await sealRecord(env, sess), { expirationTtl: LOGIN_TTL });
    await env.TRAE_KV.put(LOGIN_LATEST, sess.trace, { expirationTtl: LOGIN_TTL });
  }
  __name(putLoginSession, "putLoginSession");
  __name2(putLoginSession, "putLoginSession");
  async function getLoginSession(env, trace) {
    const raw = await env.TRAE_KV.get(loginKey(trace));
    if (!raw) return null;
    try {
      return await openRecord(env, raw);
    } catch {
      return null;
    }
  }
  __name(getLoginSession, "getLoginSession");
  __name2(getLoginSession, "getLoginSession");
  async function saveScannedAccount(env, { label, refreshToken, device, clientId, platform }) {
    const rt = String(refreshToken || "").trim();
    if (!rt) throw new Error("\u767B\u5F55\u54CD\u5E94\u91CC\u6CA1\u6709 refreshToken");
    const id = randomId(9);
    const acct = {
      id,
      label: String(label || "").trim().slice(0, 40) || `Trae-${String(device.deviceId || "").slice(-4)}`,
      refreshToken: rt,
      deviceId: String(device.deviceId || ""),
      machineId: String(device.machineId || ""),
      privateKeyPem: String(device.privateKeyPem || ""),
      publicKeyPem: String(device.publicKeyPem || ""),
      deviceName: "PC",
      deviceModel: "",
      deviceBrand: "",
      deviceType: "Windows",
      osInfo: "Windows",
      osVersion: "10.0.19045",
      clientId: String(clientId || ""),
      platformCode: String(platform || ""),
      source: "scan",
      createdAt: Date.now(),
      lastState: "new",
      lastMsg: "\u626B\u7801\u767B\u5F55\uFF0C\u5C1A\u672A\u8FD0\u884C",
      cooldownUntil: 0
    };
    const list = await listAccounts(env);
    await safePutAccount(env, acct);
    const meta = { id, label: acct.label, createdAt: acct.createdAt };
    const at = list.findIndex((x) => x && x.id === id);
    if (at >= 0) list[at] = { ...list[at], ...meta };
    else list.push(meta);
    await saveIndex(env, list);
    return acct;
  }
  __name(saveScannedAccount, "saveScannedAccount");
  __name2(saveScannedAccount, "saveScannedAccount");
  function parseCallbackParams(url) {
    const q = url.searchParams;
    let authCode = "";
    const raw = q.get("authCodeInfo");
    if (raw) {
      try {
        authCode = String(JSON.parse(raw).AuthCode || "").trim();
      } catch {
      }
    }
    if (!authCode) authCode = String(q.get("code") || q.get("AuthCode") || "").trim();
    let refreshToken = "";
    for (const k of ["refreshToken", "refresh_token", "RefreshToken"]) {
      const v = String(q.get(k) || "").trim().replace(/^"+|"+$/g, "");
      if (v) {
        refreshToken = v;
        break;
      }
    }
    return {
      authCode,
      refreshToken,
      trace: String(q.get("loginTraceID") || q.get("login_trace_id") || q.get("state") || "").trim(),
      host: String(q.get("host") || "").trim(),
      name: String(q.get("name") || q.get("nickname") || q.get("userName") || "").trim(),
      uid: String(q.get("uid") || "").trim(),
      error: String(q.get("error") || "").trim()
    };
  }
  __name(parseCallbackParams, "parseCallbackParams");
  __name2(parseCallbackParams, "parseCallbackParams");
  async function completeLogin(env, sess, p) {
    if (sess.status === "ok") return { ok: true, label: sess.label, id: sess.accountId, repeat: true };
    let refreshToken = p.refreshToken;
    let via = "callback";
    let nick = p.name || nicknameFromJwt(p.refreshToken);
    if (!refreshToken) {
      if (!p.authCode) throw new Error("\u56DE\u8C03\u91CC\u65E2\u6CA1\u6709 AuthCode \u4E5F\u6CA1\u6709 refreshToken");
      const r = await exchangeAuthCode({
        authCode: p.authCode,
        verifier: sess.verifier,
        device: sess,
        clientId: sess.clientId,
        platform: sess.platform,
        host: p.host
      });
      refreshToken = r.tokens.refreshToken;
      via = r.tag;
      nick = nick || r.name;
    }
    const label = String(nick || p.uid || "").trim() || `Trae-${String(sess.deviceId || "").slice(-4)}`;
    const acct = await saveScannedAccount(env, {
      label,
      refreshToken,
      device: sess,
      clientId: sess.clientId,
      platform: sess.platform
    });
    sess.status = "ok";
    sess.label = acct.label;
    sess.accountId = acct.id;
    sess.via = via;
    sess.error = "";
    await putLoginSession(env, sess);
    return { ok: true, label: acct.label, id: acct.id, via };
  }
  __name(completeLogin, "completeLogin");
  __name2(completeLogin, "completeLogin");
  function escHtml(s) {
    return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  }
  __name(escHtml, "escHtml");
  __name2(escHtml, "escHtml");
  function oauthPage(title, detail, ok, label = "") {
    const payload = JSON.stringify({ type: "trae-login", ok: !!ok, label: String(label || "") }).replace(/</g, "\\u003c");
    const color = ok ? "#0d8a61" : "#bf3529";
    const bg = ok ? "rgba(13,138,97,.10)" : "rgba(191,53,41,.10)";
    const icon = ok ? '<path d="M4.5 12.6l4.6 4.6L19.5 6.8"/>' : '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>';
    const html = '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + escHtml(title) + '</title><style>*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;font:14px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;background:#eef1f5;color:#0c141d;padding:24px}.c{width:min(420px,92vw);background:#fff;border:1px solid rgba(15,23,42,.09);border-radius:18px;padding:28px;text-align:center;box-shadow:0 18px 44px -24px rgba(15,23,42,.35)}.m{width:52px;height:52px;margin:0 auto 16px;border-radius:16px;display:grid;place-items:center;background:' + bg + "}.m svg{width:26px;height:26px;fill:none;stroke:" + color + ';stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}h1{font-size:19px;margin:0 0 8px;letter-spacing:-.01em}p{margin:0;color:#5e6a78;font-size:13.5px;word-break:break-word}.tip{margin-top:18px;font-size:12px;color:#8b98a7}</style></head><body><div class="c"><div class="m"><svg viewBox="0 0 24 24">' + icon + "</svg></div><h1>" + escHtml(title) + "</h1><p>" + escHtml(detail) + '</p><div class="tip">' + (ok ? "\u7A97\u53E3\u5C06\u81EA\u52A8\u5173\u95ED" : "\u53EF\u4EE5\u5173\u95ED\u6B64\u7A97\u53E3\uFF0C\u56DE\u5230\u63A7\u5236\u53F0\u91CD\u8BD5") + "</div></div><script>try{if(window.opener)window.opener.postMessage(" + payload + ",'*')}catch(e){}" + (ok ? "setTimeout(function(){try{window.close()}catch(e){}},1400);" : "") + "<\/script></body></html>";
    return new Response(html, {
      status: ok ? 200 : 400,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
    });
  }
  __name(oauthPage, "oauthPage");
  __name2(oauthPage, "oauthPage");
  async function handleLoginStart(request, env) {
    const callback = CALLBACK_LOCAL;
    const device = await genDeviceIdentity();
    const deviceId = genDeviceId();
    const machineId = randomHex(16);
    const { verifier, challenge } = await pkcePair();
    const trace = randomHex(8);
    const authUrl = buildAuthorizeUrl({
      authFrom: TRAE_LINE.authFrom,
      clientId: TRAE_LINE.clientId,
      trace,
      callback,
      deviceId,
      machineId,
      challenge
    });
    const sess = {
      trace,
      line: "trae",
      verifier,
      callback,
      deviceId,
      machineId,
      privateKeyPem: device.privateKeyPem,
      publicKeyPem: device.publicKeyPem,
      clientId: TRAE_LINE.clientId,
      platform: TRAE_LINE.platform,
      status: "pending",
      createdAt: Date.now()
    };
    await putLoginSession(env, sess);
    return json2({
      ok: true,
      trace,
      authUrl,
      callback,
      deviceId,
      line: "trae",
      label: TRAE_LINE.label
    });
  }
  __name(handleLoginStart, "handleLoginStart");
  __name2(handleLoginStart, "handleLoginStart");
  async function handleOauthCallback(request, env) {
    const url = new URL(request.url);
    const p = parseCallbackParams(url);
    if (!p.authCode && !p.refreshToken && !p.error && !p.trace) {
      return new Response("ok", { headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
    }
    if (p.error) return oauthPage("\u6388\u6743\u672A\u5B8C\u6210", p.error, false);
    let trace = p.trace;
    if (!trace) trace = String(await env.TRAE_KV.get(LOGIN_LATEST) || "");
    if (!trace) return oauthPage("\u767B\u5F55\u4F1A\u8BDD\u4E22\u5931", "\u627E\u4E0D\u5230\u5BF9\u5E94\u7684\u767B\u5F55\u4F1A\u8BDD\uFF0C\u8BF7\u56DE\u5230\u63A7\u5236\u53F0\u91CD\u65B0\u53D1\u8D77", false);
    const sess = await getLoginSession(env, trace);
    if (!sess) return oauthPage("\u767B\u5F55\u4F1A\u8BDD\u5DF2\u8FC7\u671F", "\u4E8C\u7EF4\u7801\u6709\u6548\u671F 15 \u5206\u949F\uFF0C\u8BF7\u56DE\u5230\u63A7\u5236\u53F0\u91CD\u65B0\u83B7\u53D6", false);
    try {
      const r = await completeLogin(env, sess, p);
      return oauthPage(r.repeat ? "\u8FD9\u4E2A\u4E8C\u7EF4\u7801\u5DF2\u7ECF\u7528\u8FC7\u4E86" : "\u767B\u5F55\u6210\u529F", `\u5DF2\u4FDD\u5B58\u4E3A\u300C${r.label}\u300D`, true, r.label);
    } catch (e) {
      sess.status = "error";
      sess.error = e.message;
      await putLoginSession(env, sess);
      return oauthPage("\u6362\u53D6\u4EE4\u724C\u5931\u8D25", e.message, false);
    }
  }
  __name(handleOauthCallback, "handleOauthCallback");
  __name2(handleOauthCallback, "handleOauthCallback");
  async function handleLoginPoll(request, env) {
    const url = new URL(request.url);
    const trace = String(url.searchParams.get("trace") || "").trim();
    if (!trace) return json2({ error: "\u7F3A\u5C11 trace" }, 400);
    const sess = await getLoginSession(env, trace);
    if (!sess) return json2({ status: "expired" });
    return json2({
      status: sess.status || "pending",
      label: sess.label || "",
      error: sess.error || "",
      accountId: sess.accountId || "",
      via: sess.via || ""
    });
  }
  __name(handleLoginPoll, "handleLoginPoll");
  __name2(handleLoginPoll, "handleLoginPoll");
  async function handleLoginClaim(request, env) {
    const body = await readBody(request);
    const text = String(body.url || body.text || "").trim();
    if (!text) return json2({ error: "\u8BF7\u7C98\u8D34\u56DE\u8C03\u5730\u5740" }, 400);
    let u;
    try {
      u = new URL(text);
    } catch {
      try {
        const tail = text.startsWith("?") ? text : text.replace(/^[?/]+/, "");
        u = new URL("https://placeholder.local/" + tail);
      } catch {
        return json2({ error: "\u8FD9\u4E0D\u50CF\u662F\u56DE\u8C03\u5730\u5740" }, 400);
      }
    }
    const p = parseCallbackParams(u);
    if (!p.authCode && !p.refreshToken) {
      return json2({ error: "\u5730\u5740\u91CC\u6CA1\u627E\u5230 authCodeInfo / code\uFF0C\u8BF7\u590D\u5236\u5B8C\u6574\u5730\u5740\uFF08\u542B ? \u4E4B\u540E\u7684\u90E8\u5206\uFF09" }, 400);
    }
    let trace = p.trace || String(await env.TRAE_KV.get(LOGIN_LATEST) || "");
    if (!trace) return json2({ error: "\u6CA1\u6709\u5F85\u5B8C\u6210\u7684\u767B\u5F55\u4F1A\u8BDD\uFF0C\u8BF7\u5148\u70B9\u300C\u6DFB\u52A0\u8D26\u53F7\u300D" }, 400);
    const sess = await getLoginSession(env, trace);
    if (!sess) return json2({ error: "\u767B\u5F55\u4F1A\u8BDD\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u53D1\u8D77" }, 400);
    try {
      const r = await completeLogin(env, sess, p);
      return json2({ ok: true, label: r.label, id: r.id, via: r.via });
    } catch (e) {
      sess.status = "error";
      sess.error = e.message;
      await putLoginSession(env, sess);
      return json2({ error: e.message }, 502);
    }
  }
  __name(handleLoginClaim, "handleLoginClaim");
  __name2(handleLoginClaim, "handleLoginClaim");
  const PAGE2 = '<!DOCTYPE html><meta charset="utf-8"><title>\u63A7\u5236\u53F0</title><p>\u63A7\u5236\u53F0\u5728\u6839\u8DEF\u5F84 <a href="/">/</a>\u3002</p>';
  const __mod = {
    async fetch(request, env, ctx) {
      const url = new URL(request.url);
      const path = url.pathname.replace(/\/+$/, "") || "/";
      const method = request.method.toUpperCase();
      try {
        if (path === "/" || path === "/index.html") {
          return new Response(PAGE2, {
            headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
          });
        }
        if (path === "/cron") {
          const c = requireCron2(request, env);
          if (!c.ok) return c.res;
          return handleRun(request, env, false, url.searchParams.get("id") || "");
        }
        if (path === "/oauth/callback" && method === "GET") return handleOauthCallback(request, env);
        if (path === "/oauth/probe" && (method === "GET" || method === "HEAD")) {
          return new Response("ok", { headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
        }
        if (!path.startsWith("/api/")) return json2({ error: "not found" }, 404);
        const a = requireAdmin2(request, env);
        if (!a.ok) return a.res;
        if (path === "/api/login/start" && method === "POST") return handleLoginStart(request, env);
        if (path === "/api/login/poll" && method === "GET") return handleLoginPoll(request, env);
        if (path === "/api/login/claim" && method === "POST") return handleLoginClaim(request, env);
        if (path === "/api/list" && method === "GET") return handleList(request, env);
        if (path === "/api/probe" && method === "GET") return handleProbe(request, env, url.searchParams.get("id") || "");
        if (path === "/api/bancheck" && method === "POST") return handleBanCheck(request, env, url.searchParams.get("id") || "");
        if (path === "/api/accounts/remove" && method === "POST") return handleRemove(request, env);
        if (path === "/api/export" && method === "POST") return handleExportAccounts(request, env, url.searchParams.get("id") || "");
        if (path === "/api/rename" && method === "POST") return handleRename(request, env);
        if (path === "/api/import-token" && method === "POST") return handleImportToken(request, env);
        if (path === "/api/run" && method === "POST") {
          const force = url.searchParams.get("force") === "1";
          return handleRun(request, env, force, url.searchParams.get("id") || "");
        }
        return json2({ error: "not found" }, 404);
      } catch (e) {
        return json2({ error: e.message || String(e) }, 500);
      }
    },
    /** Cloudflare Cron Trigger 鍒扮偣鑷姩璺?*/
    async scheduled(event, env, ctx) {
      ctx.waitUntil(
        (async () => {
          const list = await listAccounts(env);
          for (const meta of list) {
            const acct = await getAccount(env, meta.id);
            if (!acct) continue;
            try {
              await signinOne(env, acct, { force: false });
            } catch {
            }
          }
        })()
      );
    }
  };
  const __internal = { ecSign, importPrivateKey, derSig, jwtExp, buildProof, PEM_TEST: true };
  return { fetch: __mod.fetch, scheduled: __mod.scheduled, __internal };
})();
var WorkBuddy = (() => {
  /**
   * 鍥藉唴鐗堜笌鍥介檯鐗堝叡鐢ㄥ悓涓€濂?/v2 鎺ュ彛锛堝惈绛惧埌锛夛紝宸埆鍙湁 base URL 涓?X-Domain銆?
   * 渚濇嵁锛氬浗闄呯増瀹㈡埛绔?app.asar 涓?getEndpoint() 鍐冲畾 base锛岀鍒拌矾寰勫啓姝讳负
   * `/v2/billing/meter/daily-checkin` 涓?`/v2/billing/meter/checkin-activity-status`銆?
   */
  const REGIONS = {
    cn: {
      key: "cn",
      name: "\u56FD\u5185\u7248",
      api: "https://copilot.tencent.com",
      domain: "copilot.tencent.com"
    },
    intl: {
      key: "intl",
      name: "\u56FD\u9645\u7248",
      api: "https://www.workbuddy.ai",
      domain: "www.workbuddy.ai",
      // \u56FD\u9645\u7248\u6CA1\u6709\u7B7E\u5230\u6D3B\u52A8\uff0c"\u4FDD\u53F7"\u9760\u6BCF\u5929\u53D1\u4E00\u53E5\u8BDD\uFF08\u6BCF\u65E5\u6D3B\u8DC3\u5956\u52B1\uFF09
      activeModel: "deepseek-v4.1-flash",
      activePrompt: "\u4F60\u597D"
    }
  };
  const regionOf = /* @__PURE__ */ __name2(
    (r) => REGIONS[String(r ?? "").trim()] || REGIONS.cn,
    "regionOf"
  );
  const API = REGIONS.cn.api;
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  function b64encode(buf) {
    const bytes = new Uint8Array(buf);
    let s = "";
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }
  __name(b64encode, "b64encode");
  __name2(b64encode, "b64encode");
  function b64decode(str) {
    const bin = atob(str);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  __name(b64decode, "b64decode");
  __name2(b64decode, "b64decode");
  function b64urlEncode(buf) {
    return b64encode(buf).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  __name(b64urlEncode, "b64urlEncode");
  __name2(b64urlEncode, "b64urlEncode");
  function b64urlDecode(str) {
    const s = str.replace(/-/g, "+").replace(/_/g, "/");
    return b64decode(s + "=".repeat((4 - s.length % 4) % 4));
  }
  __name(b64urlDecode, "b64urlDecode");
  __name2(b64urlDecode, "b64urlDecode");
  function randomId(bytes = 12) {
    return b64urlEncode(crypto.getRandomValues(new Uint8Array(bytes)));
  }
  __name(randomId, "randomId");
  __name2(randomId, "randomId");
  function timingSafeEqual(a, b) {
    const x = enc.encode(String(a ?? ""));
    const y = enc.encode(String(b ?? ""));
    if (x.length !== y.length) return false;
    let diff = 0;
    for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
    return diff === 0;
  }
  __name(timingSafeEqual, "timingSafeEqual");
  __name2(timingSafeEqual, "timingSafeEqual");
  async function deriveKey(env, salt) {
    const raw = env.WB_MASTER_KEY;
    if (!raw) throw new Error("\u7F3A\u5C11 MASTER_KEY");
    let master;
    try {
      master = b64decode(raw.trim());
    } catch {
      throw new Error("MASTER_KEY \u4E0D\u662F\u5408\u6CD5 base64");
    }
    if (master.length !== 32) throw new Error("MASTER_KEY \u5FC5\u987B\u662F 32 \u5B57\u8282\uFF08base64 \u540E 44 \u5B57\u7B26\uFF09");
    const base = await crypto.subtle.importKey("raw", master, "HKDF", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "HKDF", hash: "SHA-256", salt, info: enc.encode("wb-signin/v1/account") },
      base,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }
  __name(deriveKey, "deriveKey");
  __name2(deriveKey, "deriveKey");
  async function sealRecord(env, obj) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(env, salt);
    const ct = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      enc.encode(JSON.stringify(obj))
    );
    return JSON.stringify({ v: 1, s: b64encode(salt), i: b64encode(iv), d: b64encode(ct) });
  }
  __name(sealRecord, "sealRecord");
  __name2(sealRecord, "sealRecord");
  async function openRecord(env, text) {
    const box = JSON.parse(text);
    if (box.v !== 1) throw new Error("\u4E0D\u8BA4\u8BC6\u7684\u8BB0\u5F55\u7248\u672C");
    const key = await deriveKey(env, b64decode(box.s));
    const pt = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: b64decode(box.i) },
      key,
      b64decode(box.d)
    );
    return JSON.parse(dec.decode(pt));
  }
  __name(openRecord, "openRecord");
  __name2(openRecord, "openRecord");
  const acctKey = /* @__PURE__ */ __name2((id) => `acct:${id}`, "acctKey");
  const INDEX_KEY = "index:accounts";
  async function listAccounts(env) {
    const raw = await env.WB_KV.get(INDEX_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    // 索引去重：历史版本曾因「先写 acct: 再列索引」写进重复项，这里按 id 收敛，
    // 否则界面上同一个账号会显示两行、计数翻倍。
    const seen = new Set();
    const list = [];
    let dirty = false;
    for (const x of parsed) {
      const id = x && x.id;
      if (!id || seen.has(id)) {
        dirty = true;
        continue;
      }
      seen.add(id);
      list.push(x);
    }
    const have = seen;
    // 同 Trae 侧：KV.list 单独计额度，索引存在时不再扫全表。
    const needScan = !raw || !list.length;
    const scan = needScan
      ? await env.WB_KV.list({ prefix: "acct:" }).catch(() => null)
      : null;
    const keys = scan && scan.keys ? scan.keys : [];
    let changed = dirty;
    // 索引里指向已经不存在的 acct: 键时，说明这个账号早被删掉或键丢了，
    // 但索引没跟着更新；不清掉的话界面上会一直挂一行点不动的幽灵账号。
    // 只在 list 明确完整时才剔除，避免读到半截列表就误删真实账号。
    if (scan && keys.length && scan.list_complete !== false) {
      const alive = new Set(keys.map((k) => String(k.name || "").replace(/^acct:/, "")));
      for (let i = list.length - 1; i >= 0; i--) {
        if (!alive.has(list[i].id)) {
          list.splice(i, 1);
          changed = true;
        }
      }
    }
    for (const k of keys) {
      const id = String(k.name || "").replace(/^acct:/, "");
      if (!id || have.has(id)) continue;
      let meta = { id, label: id.slice(0, 8), region: "cn", createdAt: 0 };
      try {
        const acct = await getAccount(env, id);
        if (acct) meta = { id, label: acct.label || meta.label, region: acct.region || "cn", createdAt: acct.createdAt || 0 };
      } catch {
      }
      list.push(meta);
      have.add(id);
      changed = true;
    }
    if (changed) await saveIndex(env, list).catch(() => null);
    return list;
  }
  __name(listAccounts, "listAccounts");
  __name2(listAccounts, "listAccounts");
  async function saveIndex(env, list) {
    await env.WB_KV.put(INDEX_KEY, JSON.stringify(list));
    // \u540C trae \u4FA7\uFF1A\u7D22\u5F15\u53D8\u4E86\u5C31\u8BA9\u4F59\u989D\u7F13\u5B58\u4E0E\u5F53\u5929\u7B7E\u5230\u6807\u8BB0\u4E00\u8D77\u5931\u6548\u3002
    if (env.ROOT_KV) {
      await env.ROOT_KV.delete("bal:cache").catch(() => null);
      const dk = new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10);
      await env.ROOT_KV.delete("daydone:" + dk).catch(() => null);
    }
  }
  __name(saveIndex, "saveIndex");
  __name2(saveIndex, "saveIndex");
  async function getAccount(env, id) {
    const raw = await env.WB_KV.get(acctKey(id));
    if (!raw) return null;
    return openRecord(env, raw);
  }
  __name(getAccount, "getAccount");
  __name2(getAccount, "getAccount");
  async function putAccount(env, acct) {
    await env.WB_KV.put(acctKey(acct.id), await sealRecord(env, acct));
  }
  // 落库失败（KV 写入额度耗尽、临时故障）不能把上游已经签到的结果改判成失败。
  async function safePutAccount(env, acct) {
    try {
      await putAccount(env, acct);
      return true;
    } catch (e) {
      console.log("wb putAccount failed:", String((e && e.message) || e));
      return false;
    }
  }
  __name(safePutAccount, "safePutAccount");
  __name2(safePutAccount, "safePutAccount");
  __name(putAccount, "putAccount");
  __name2(putAccount, "putAccount");
  async function wbFetch(path, { method = "POST", headers = {}, body = "{}", timeout = 2e4, region = "cn" } = {}) {
    const base = regionOf(region).api;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(base + path, {
        method,
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "workbuddy-signin-worker/1.0",
          ...headers
        },
        body: method === "GET" ? void 0 : body,
        signal: ctrl.signal
      });
      const text = await res.text();
      let json3;
      try {
        json3 = JSON.parse(text);
      } catch {
        throw new Error(`\u54CD\u5E94\u4E0D\u662F JSON (HTTP ${res.status}): ${text.slice(0, 120)}`);
      }
      return { status: res.status, json: json3 };
    } finally {
      clearTimeout(timer);
    }
  }
  __name(wbFetch, "wbFetch");
  __name2(wbFetch, "wbFetch");
  async function refreshTokens(refreshToken, region = "cn") {
    const rg = regionOf(region);
    const { status, json: json3 } = await wbFetch("/v2/plugin/auth/token/refresh", {
      headers: {
        "X-Refresh-Token": refreshToken,
        "X-Auth-Refresh-Source": "plugin",
        "X-Domain": rg.domain
      },
      region: rg.key
    });
    if (json3?.code !== 0 || !json3?.data) {
      const err = new Error(
        `\u5237\u65B0\u4EE4\u724C\u5931\u8D25 code=${json3?.code} ${json3?.msg ?? ""} (HTTP ${status})`
      );
      err.code = json3?.code;
      err.fatal = true;
      throw err;
    }
    const d = json3.data;
    return {
      accessToken: d.accessToken,
      refreshToken: d.refreshToken || refreshToken,
      expiresIn: Number(d.expiresIn) || 0,
      refreshExpiresIn: Number(d.refreshExpiresIn) || 0
    };
  }
  __name(refreshTokens, "refreshTokens");
  __name2(refreshTokens, "refreshTokens");
  /** 从 JWT 读 exp（秒级时间戳），读不出返回 0 */
  function jwtExpSec(token) {
    try {
      const p = String(token || "").split(".");
      if (p.length !== 3) return 0;
      const b = p[1].replace(/-/g, "+").replace(/_/g, "/");
      const json3 = JSON.parse(atob(b + "=".repeat((4 - b.length % 4) % 4)));
      return Number(json3 && json3.exp) || 0;
    } catch {
      return 0;
    }
  }
  __name(jwtExpSec, "jwtExpSec");
  __name2(jwtExpSec, "jwtExpSec");
  /**
   * 取一个可用的 access token。
   * - 默认（authMode=refresh）：拿 refreshToken 去换新的，行为与以前一致。
   * - token 模式（直接粘贴 access_token 录入）：先用未过期的缓存 token，
   *   过期了再用 refresh 换；两条都不行才抛 fatal。
   */
  async function ensureAccessToken(env, acct, region) {
    const now = Math.floor(Date.now() / 1e3);
    const cached = String(acct.accessToken || "");
    // 以 JWT 里的 exp 为准。服务端 expiresIn 是 exp-iat（iat 比 now 早 8 小时），
    // 用 now+expiresIn 会比真实过期时间晚 8 小时，拿它判断会放过已死的 token。
    const exp = jwtExpSec(cached) || Number(acct.accessExp) || 0;
    if (acct.authMode === "token" && cached && exp && exp - 120 > now) {
      return { accessToken: cached, refreshToken: acct.refreshToken || "", expiresIn: exp - now, fromCache: true };
    }
    let lastErr = null;
    if (acct.refreshToken) {
      try {
        const t = await refreshTokens(acct.refreshToken, region);
        return { ...t, fromCache: false };
      } catch (e) {
        lastErr = e;
      }
    }
    if (cached && exp && exp > now) {
      return { accessToken: cached, refreshToken: acct.refreshToken || "", expiresIn: exp - now, fromCache: true };
    }
    const err = lastErr || new Error("refreshToken \u4E0E access_token \u5747\u4E0D\u53EF\u7528");
    err.fatal = true;
    throw err;
  }
  __name(ensureAccessToken, "ensureAccessToken");
  __name2(ensureAccessToken, "ensureAccessToken");
  async function requestLoginState(region = "cn") {
    const rg = regionOf(region);
    const { status, json: json3 } = await wbFetch("/v2/plugin/auth/state?platform=workbuddy", {
      headers: {
        "X-No-Authorization": "true",
        "X-No-User-Id": "true",
        "X-No-Enterprise-Id": "true",
        "X-No-Department-Info": "true",
        "X-Domain": rg.domain
      },
      region: rg.key
    });
    if (json3?.code !== 0 || !json3?.data?.state) {
      throw new Error(`\u7533\u8BF7\u767B\u5F55\u6001\u5931\u8D25 code=${json3?.code} ${json3?.msg ?? ""} (HTTP ${status})`);
    }
    return { state: json3.data.state, authUrl: json3.data.authUrl };
  }
  __name(requestLoginState, "requestLoginState");
  __name2(requestLoginState, "requestLoginState");
  async function pollLoginToken(state, region = "cn") {
    const rg = regionOf(region);
    const { status, json: json3 } = await wbFetch(
      `/v2/plugin/auth/token?state=${encodeURIComponent(state)}`,
      {
        method: "GET",
        headers: {
          "X-No-Authorization": "true",
          "X-No-User-Id": "true",
          "X-No-Enterprise-Id": "true",
          "X-No-Department-Info": "true",
          "X-Domain": rg.domain
        },
        region: rg.key
      }
    );
    if (json3?.code === 11217) return { pending: true };
    if (json3?.code === 0 && json3?.data?.accessToken) return { tokens: json3.data };
    throw new Error(`\u8F6E\u8BE2\u767B\u5F55\u7ED3\u679C\u5931\u8D25 code=${json3?.code} ${json3?.msg ?? ""} (HTTP ${status})`);
  }
  __name(pollLoginToken, "pollLoginToken");
  __name2(pollLoginToken, "pollLoginToken");
  async function fetchNickname(at, region = "cn") {
    const rg = regionOf(region);
    try {
      const { json: json3 } = await wbFetch("/v2/accounts", {
        method: "GET",
        headers: { ...authHeader(at), "X-Domain": rg.domain },
        region: rg.key
      });
      const list = json3?.data?.accounts ?? json3?.data;
      const first = Array.isArray(list) ? list[0] : null;
      return String(first?.nickname ?? first?.nickName ?? "").trim();
    } catch {
      return "";
    }
  }
  __name(fetchNickname, "fetchNickname");
  __name2(fetchNickname, "fetchNickname");
  async function persistAccount(env, { refreshToken, label, accessToken, region = "cn", uid = "", uin = "", authMode = "refresh", accessExp = 0, keepId = "", prevRefreshToken = "" }) {
    const rg = regionOf(region);
    const id = keepId || randomId(9);
    // 覆盖已有账号时保留签到成绩（lastState / streak / total / totalSigned 等），
    // 否则重新导入一次就把历史清空，界面上的连签与积分会归零。
    const prev = keepId ? await getAccount(env, keepId).catch(() => null) : null;
    // 备注名是用户自己起的，重新导入时不能拿服务端昵称把它盖掉（只在新建时取昵称）。
    let name = String(label ?? "").trim().slice(0, 40);
    if (!name && prev && prev.label) name = String(prev.label).slice(0, 40);
    if (!name && accessToken) name = await fetchNickname(accessToken, rg.key);
    if (!name) name = `${rg.key === "intl" ? "Intl" : "\u8D26\u53F7"}-${id.slice(0, 4)}`;
    const acct = {
      ...(prev || {}),
      id,
      label: name,
      region: rg.key,
      refreshToken: refreshToken || (prev && prev.refreshToken) || "",
      createdAt: (prev && prev.createdAt) || Date.now(),
      lastState: (prev && prev.lastState) || "new",
      lastMsg: (prev && prev.lastMsg) || "\u5C1A\u672A\u8FD0\u884C",
      verified: true,
      tokenRefreshedAt: Date.now(),
      uid: String(uid || (prev && prev.uid) || ""),
      uin: String(uin || (prev && prev.uin) || ""),
      // 已有 refresh_token 的账号不能被「只贴了 access_token 的重导入」降级成一次性模式，
      // 否则界面会误报「无法自动续期」，而续期能力其实还在。
      authMode: (authMode === "token" && !(prev && prev.refreshToken && !refreshToken)) ? "token" : "refresh",
      accessToken: String(accessToken || (prev && prev.accessToken) || ""),
      accessExp: Number(accessExp) || (prev && prev.accessExp) || 0,
      // 留着上一次的 refresh_token：它会随每次续期轮换，
      // 不记旧值的话，用户拿同一份 token 再导一次就认不出是同一个账号了。
      prevRefreshToken: String(prevRefreshToken || (prev && prev.refreshToken) || "")
    };
    // 顺序很重要：先读索引、再写账号。
    // 反过来的话 listAccounts 会扫描到刚写进去的 acct: 键并自动把它补进索引，
    // 随后这里又 push 一次，同一个账号就在列表里出现两行。
    const list = await listAccounts(env);
    await safePutAccount(env, acct);
    const at = list.findIndex((x) => x && x.id === id);
    const meta = { id, label: acct.label, region: rg.key, createdAt: acct.createdAt };
    if (at >= 0) list[at] = { ...list[at], ...meta };
    else list.push(meta);
    await saveIndex(env, list);
    return acct;
  }
  __name(persistAccount, "persistAccount");
  __name2(persistAccount, "persistAccount");
  const authHeader = /* @__PURE__ */ __name2((at) => ({ Authorization: `Bearer ${at}` }), "authHeader");
  async function checkinStatus(at, region = "cn") {
    const rg = regionOf(region);
    const { json: json3 } = await wbFetch("/v2/billing/meter/checkin-activity-status", {
      headers: { ...authHeader(at), "X-Domain": rg.domain },
      region: rg.key
    });
    if (json3?.code !== 0 || !json3?.data) {
      return { ok: false, code: json3?.code, msg: json3?.msg };
    }
    return { ok: true, data: json3.data };
  }
  __name(checkinStatus, "checkinStatus");
  __name2(checkinStatus, "checkinStatus");
  async function doCheckin(at, region = "cn") {
    const rg = regionOf(region);
    const { json: json3 } = await wbFetch("/v2/billing/meter/daily-checkin", {
      headers: { ...authHeader(at), "X-Domain": rg.domain },
      region: rg.key
    });
    if (json3?.code === 0) {
      return { state: "checked", credit: json3.data?.credit ?? 100, raw: json3.data };
    }
    // 10001 鏄巻鍙插凡鐭ョ殑"浠婃棩宸茬"锛?001 涓哄浗闄呯増瀹㈡埛绔噷 mapCheckinStatus 鐨?AlreadyClaimed
    if (json3?.code === 10001 || json3?.code === 1001) {
      return { state: "already", credit: 0 };
    }
    return { state: "error", code: json3?.code, msg: json3?.msg };
  }
  __name(doCheckin, "doCheckin");
  __name2(doCheckin, "doCheckin");
  /**
   * 鍥介檯鐗堛€屼繚鍙枫€? 瀹樻柟姣忔棩娲昏穬濂栧姳锛氬綋澶╁湪瀹㈡埛绔彂璧蜂竴娆℃湁鏁?AI 瀵硅瘽銆?
   * 姝ｇ‘璺緞鏄?growth 鐑姏澧?+ console ACP session + 铏氭嫙璁惧 ID 瀵癸紝
   * 鑰岄潪 /v2/chat/completions锛堥偅鏉′細琚?11128 channel verification 鎷︽埅锛夈€?
   * 绉绘鑷?dsh-connect-workbuddy 鎻掍欢锛坴5.35.0锛夌殑 growth-acp 瀹炵幇銆?
   */
  const DEVICE_ID_NAMESPACE = "dsh-connect-workbuddy/device/v1";
  // 涓庢彃浠?.workbuddy-device.json 浣跨敤鍚屼竴鐩愶紝淇濊瘉 Worker 涓庢彃浠舵淳鐢熷嚭鍚屼竴瀵硅澶?ID
  const DEVICE_SALT = "376c33ede0370998181d8014a08a300f74caf06c0087586881382492c9e6d924";
  const WB_APP_VERSION = "5.8.3";
  async function sha256Hex(str) {
    const buf = await crypto.subtle.digest("SHA-256", enc.encode(str));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  __name(sha256Hex, "sha256Hex");
  __name2(sha256Hex, "sha256Hex");
  async function deriveDeviceId(uid, purpose, salt) {
    return (await sha256Hex(`${DEVICE_ID_NAMESPACE}\0${salt}\0${purpose}\0${uid}`)).slice(0, 36);
  }
  __name(deriveDeviceId, "deriveDeviceId");
  __name2(deriveDeviceId, "deriveDeviceId");
  function uidFromToken(at) {
    try {
      const part = String(at).split(".")[1];
      if (!part) return "";
      const obj = JSON.parse(dec.decode(b64urlDecode(part)));
      return String(obj?.sub ?? obj?.uid ?? "").trim();
    } catch {
      return "";
    }
  }
  __name(uidFromToken, "uidFromToken");
  __name2(uidFromToken, "uidFromToken");
  async function growthHeaders(at, uid, region) {
    const rg = regionOf(region);
    const [machineId, sessionId] = await Promise.all([
      deriveDeviceId(uid, "machine", DEVICE_SALT),
      deriveDeviceId(uid, "session", DEVICE_SALT)
    ]);
    return {
      Authorization: `Bearer ${at}`,
      Accept: "application/json",
      "Content-Type": "application/json",
      "User-Agent": `WorkBuddy/${WB_APP_VERSION}`,
      "X-Requested-With": "XMLHttpRequest",
      "X-CodeBuddy-Request": "1",
      "Accept-Language": "en-US",
      Origin: rg.api,
      Referer: `${rg.api}/`,
      "X-User-Id": uid,
      "X-Domain": rg.domain,
      "X-Agent-Purpose": "conversation",
      "X-IDE-Name": "WorkBuddy",
      "X-IDE-Type": "WorkBuddy",
      "X-IDE-Version": WB_APP_VERSION,
      "X-Product": "WorkBuddy",
      "X-Machine-ID": machineId,
      "X-Session-ID": sessionId
    };
  }
  __name(growthHeaders, "growthHeaders");
  __name2(growthHeaders, "growthHeaders");
  async function growthGet(at, uid, region, barePath) {
    const rg = regionOf(region);
    const headers = await growthHeaders(at, uid, rg.key);
    for (const path of [`/v2${barePath}`, barePath]) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 2e4);
      try {
        const res = await fetch(rg.api + path, { method: "GET", headers, signal: ctrl.signal });
        const text = await res.text();
        if (!res.ok) {
          if (res.status === 404) continue;
          return null;
        }
        let json3;
        try {
          json3 = JSON.parse(text);
        } catch {
          return null;
        }
        if (json3?.code !== 0) return null;
        return json3?.data && typeof json3.data === "object" ? json3.data : {};
      } catch {
        continue;
      } finally {
        clearTimeout(timer);
      }
    }
    return null;
  }
  __name(growthGet, "growthGet");
  __name2(growthGet, "growthGet");
  async function fetchGrowthToday(at, uid, region) {
    const data = await growthGet(at, uid, region, "/activity/growth/heatmap");
    if (!data) return null;
    const t = data.today && typeof data.today === "object" ? data.today : null;
    if (!t) return null;
    return {
      date: typeof t.date === "string" ? t.date : "",
      isActive: t.is_active === true,
      score: typeof t.score === "number" ? t.score : 0,
      statusText: typeof t.status_text === "string" ? t.status_text : ""
    };
  }
  __name(fetchGrowthToday, "fetchGrowthToday");
  __name2(fetchGrowthToday, "fetchGrowthToday");
  async function fetchGrowthStreak(at, uid, region) {
    const data = await growthGet(at, uid, region, "/activity/growth/streak");
    if (!data) return null;
    const streak = data.streak && typeof data.streak === "object" ? data.streak : {};
    return {
      days: typeof streak.days === "number" ? streak.days : 0,
      nextTier: typeof streak.next_tier === "string" ? streak.next_tier : "",
      nextTierRemaining: typeof streak.next_tier_remaining === "number" ? streak.next_tier_remaining : 0
    };
  }
  __name(fetchGrowthStreak, "fetchGrowthStreak");
  __name2(fetchGrowthStreak, "fetchGrowthStreak");
  async function acpFetch(url, opts = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 6e4);
    try {
      return await fetch(url, { ...opts, signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
    }
  }
  __name(acpFetch, "acpFetch");
  __name2(acpFetch, "acpFetch");
  function acpJsonHeaders(token, ua, origin) {
    return {
      accept: "application/json, text/plain, */*",
      "content-type": "application/json",
      "x-codebuddy-request": "1",
      "x-client-platform": "web",
      "user-agent": ua,
      authorization: `Bearer ${token}`,
      origin,
      referer: `${origin.replace(/\/+$/, "")}/`
    };
  }
  __name(acpJsonHeaders, "acpJsonHeaders");
  __name2(acpJsonHeaders, "acpJsonHeaders");
  function resolveAcpEndpoint(link) {
    let value = String(link ?? "").trim().replace(/^http:\/\//, "https://").replace(/\/+$/, "");
    if (!value) return "";
    if (/\/api\/v1\/acp$/.test(value) || /\/acp$/.test(value)) return value;
    return `${value}/api/v1/acp`;
  }
  __name(resolveAcpEndpoint, "resolveAcpEndpoint");
  __name2(resolveAcpEndpoint, "resolveAcpEndpoint");
  function rpcResultFromSse(text, id) {
    for (const line of String(text).split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      let parsed;
      try {
        parsed = JSON.parse(trimmed.slice(5).trim());
      } catch {
        continue;
      }
      if (!parsed || typeof parsed !== "object") continue;
      if (parsed.id !== id) continue;
      if (parsed.error !== void 0) throw new Error(`ACP RPC error: ${String(parsed.error).slice(0, 200)}`);
      return parsed.result && typeof parsed.result === "object" ? parsed.result : {};
    }
  }
  __name(rpcResultFromSse, "rpcResultFromSse");
  __name2(rpcResultFromSse, "rpcResultFromSse");
  async function sendAcpSession(base, at, prompt, model, origin) {
    const ua = `WorkBuddy/${WB_APP_VERSION}`;
    let created;
    let lastError = "";
    for (const withPlugins of [true, false]) {
      const body = { prompt, model };
      if (withPlugins) body.plugins = [];
      try {
        const res = await acpFetch(`${base}/console/as/conversations/`, {
          method: "POST",
          headers: acpJsonHeaders(at, ua, origin),
          body: JSON.stringify(body)
        });
        if (res.ok) {
          created = await res.json();
          break;
        }
        lastError = `HTTP ${res.status}`;
        if (res.status !== 400 && res.status !== 404) break;
      } catch (e) {
        lastError = String(e);
        break;
      }
    }
    if (created === void 0) throw new Error(`ACP create conversation failed: ${lastError}`);
    const data = created?.data && typeof created.data === "object" ? created.data : created;
    const id = String(data?.id ?? data?.conversationId ?? data?.info?.id ?? "");
    if (!id) throw new Error("ACP create response had no conversation id");
    let session = data?.session && typeof data.session === "object" ? data.session : void 0;
    if (!session || typeof session.link !== "string" || typeof session.token !== "string") {
      const res = await acpFetch(`${base}/console/as/conversations/${encodeURIComponent(id)}/session`, {
        method: "GET",
        headers: acpJsonHeaders(at, ua, origin)
      });
      if (!res.ok) throw new Error(`ACP fetch session failed: HTTP ${res.status}`);
      const parsed = await res.json();
      session = parsed?.data && typeof parsed.data === "object" ? parsed.data : parsed;
    }
    const link = resolveAcpEndpoint(String(session?.link ?? session?.endpoint ?? ""));
    const sessionToken = String(session?.token ?? session?.accessToken ?? "");
    const sessionId = String(session?.sessionId ?? session?.session_id ?? "");
    if (!link || !sessionToken || !sessionId) throw new Error("ACP session response missing link/token/sessionId");
    const connRes = await acpFetch(link, {
      method: "GET",
      headers: { ...acpJsonHeaders(sessionToken, ua, origin), accept: "text/event-stream" }
    });
    const connectionId = connRes.headers.get("acp-connection-id") ?? "";
    if (!connectionId) throw new Error("ACP SSE response missing acp-connection-id");
    const rpc = async (method, params, rpcId) => {
      const res = await acpFetch(link, {
        method: "POST",
        headers: { ...acpJsonHeaders(sessionToken, ua, origin), accept: "application/json, text/event-stream", "acp-connection-id": connectionId },
        body: JSON.stringify({ jsonrpc: "2.0", id: rpcId, method, params })
      });
      if (!res.ok) throw new Error(`ACP RPC ${method} failed: HTTP ${res.status}`);
      rpcResultFromSse(await res.text(), rpcId);
    };
    await rpc("initialize", {
      protocolVersion: 1,
      clientInfo: { name: "dsh-connect-workbuddy", version: "1.0" },
      clientCapabilities: {
        fs: { readTextFile: false, writeTextFile: false },
        _meta: { "codebuddy.ai": { question: false, terminalOutput: false } }
      }
    }, 1);
    await rpc("session/prompt", { sessionId, prompt: [{ type: "text", text: prompt }] }, 2);
    try {
      await acpFetch(link, { method: "DELETE", headers: { ...acpJsonHeaders(sessionToken, ua, origin), "acp-connection-id": connectionId } });
    } catch {
    }
    return id;
  }
  __name(sendAcpSession, "sendAcpSession");
  __name2(sendAcpSession, "sendAcpSession");
  /**
   * Parse the upstream `credits` string into a credit multiplier.
   * Observed forms: "x0.79 credits", "x0.05", "x0.00 credits", and absent.
   * Unparsable values yield undefined so an absent rate is never read as free.
   */
  function parseCreditMultiplier(value) {
    if (typeof value !== "string") return void 0;
    const match = /x\s*([0-9]*\.?[0-9]+)/iu.exec(value);
    if (match === null) return void 0;
    const parsed = Number(match[1]);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : void 0;
  }
  __name(parseCreditMultiplier, "parseCreditMultiplier");
  __name2(parseCreditMultiplier, "parseCreditMultiplier");
  /**
   * Pick a free model for the international region's "keep-alive" message.
   *
   * Free means `creditMultiplier === 0` EXACTLY (an absent multiplier is NOT
   * free). Reads `/v3/config` as the CLI channel, which is the only channel
   * that publishes the `deepseek-v4.1-flash (x0.00)` row; the app channel hides
   * it and would leave the paid twin `deepseek-v4.1-flash-sg (x0.03)` as the
   * only candidate. Among free candidates the largest context window wins.
   *
   * When there is no free model, falls back to the lowest multiplier (cheapest),
   * breaking ties randomly. Returns undefined only when no rated model exists.
   */
  async function fetchFreeModel(at, uid, region) {
    const rg = regionOf(region);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15e3);
    try {
      const res = await fetch(`${rg.api}/v3/config`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${at}`,
          Accept: "application/json",
          "User-Agent": "CLI/2.63.2 CodeBuddy/2.63.2",
          "X-User-Id": uid,
          "X-Domain": rg.domain,
          "X-Product": "SaaS",
          "X-Requested-With": "XMLHttpRequest",
          Origin: rg.api,
          Referer: `${rg.api}/`
        },
        signal: ctrl.signal
      });
      if (!res.ok) return void 0;
      const json3 = await res.json();
      if (json3?.code !== 0 || !json3?.data) return void 0;
      const data = json3.data;
      const byId = /* @__PURE__ */ new Map();
      for (const m of Array.isArray(data.models) ? data.models : []) {
        if (!m || typeof m !== "object" || m.disabled === true) continue;
        const id = typeof m.id === "string" ? m.id : "";
        const input = Number(m.maxInputTokens) || 0;
        if (!id || input <= 0) continue;
        byId.set(id, { id, input, multiplier: parseCreditMultiplier(m.credits) });
      }
      let ids = null;
      for (const agent of Array.isArray(data.agents) ? data.agents : []) {
        if (agent && typeof agent === "object" && agent.name === "cli" && Array.isArray(agent.models)) {
          ids = agent.models.filter((x) => typeof x === "string");
          break;
        }
      }
      if (ids === null || ids.length === 0) ids = [...byId.keys()];
      // 1) Prefer a free model (multiplier exactly 0); largest context wins.
      let best;
      for (const id of ids) {
        const m = byId.get(id);
        if (!m || m.multiplier !== 0) continue;
        if (best === void 0 || m.input > best.input) best = m;
      }
      if (best !== void 0) return best.id;
      // 2) No free model: pick the lowest multiplier; ties broken randomly.
      const rated = [];
      for (const id of ids) {
        const m = byId.get(id);
        if (!m || typeof m.multiplier !== "number") continue;
        rated.push(m);
      }
      if (rated.length === 0) return void 0;
      let lowest = Infinity;
      for (const m of rated) {
        if (m.multiplier < lowest) lowest = m.multiplier;
      }
      const tied = rated.filter((m) => m.multiplier === lowest);
      const pick = tied[Math.floor(Math.random() * tied.length)];
      return pick?.id;
    } catch {
      return void 0;
    } finally {
      clearTimeout(timer);
    }
  }
  __name(fetchFreeModel, "fetchFreeModel");
  __name2(fetchFreeModel, "fetchFreeModel");
  async function growthActivate(at, region) {
    const rg = regionOf(region);
    const uid = uidFromToken(at);
    if (!uid) return { state: "error", code: 0, msg: "\u65E0\u6CD5\u4ECE\u4EE4\u724C\u89E3\u6790uid" };
    const prompt = rg.activePrompt || "\u4F60\u597D";
    let model = rg.activeModel || "deepseek-v4.1-flash";
    if (rg.key === "intl") {
      const freeModel = await fetchFreeModel(at, uid, rg.key);
      if (freeModel) model = freeModel;
    }
    const before = await fetchGrowthToday(at, uid, rg.key);
    if (before?.isActive === true) {
      return { state: "already", credit: 0, score: before.score, reply: before.statusText || "" };
    }
    let conversationId = "";
    try {
      conversationId = await sendAcpSession(rg.api, at, prompt, model, rg.api);
    } catch (e) {
      return { state: "error", code: 0, msg: String(e).slice(0, 300) };
    }
    for (let i = 0; i < 4; i++) {
      if (i > 0) await new Promise((r) => setTimeout(r, 1500));
      const now = await fetchGrowthToday(at, uid, rg.key);
      if (now?.isActive === true) {
        return { state: "checked", credit: 0, score: now.score, reply: now.statusText || "", conversationId };
      }
    }
    return { state: "error", code: 0, msg: "ACP \u4F1A\u8BDD\u5DF2\u53D1\u9001\u4F46 heatmap \u4ECD\u672A\u70B9\u4EAE", conversationId };
  }
  __name(growthActivate, "growthActivate");
  __name2(growthActivate, "growthActivate");
  /** \u56FD\u9645\u7248\u7684\u4F59\u989D/\u5957\u9910\u4FE1\u606F\uFF08get-user-resource-summary\uFF09\uFF0C\u7528\u4E8E\u9762\u677F\u5C55\u793A */
  async function resourceSummary(at, region = "cn") {
    const rg = regionOf(region);
    try {
      const { json: json3 } = await wbFetch("/billing/meter/get-user-resource-summary", {
        headers: { ...authHeader(at), "X-Domain": rg.domain },
        region: rg.key
      });
      if (json3?.code !== 0 || !json3?.data) return null;
      const d = json3.data;
      const pkgs = (d.Packages || []).map((x) => ({
        name: x.PackageName || x.PackageCode || "",
        remain: num(x.CycleRemainCapacity),
        unit: x.CapacityUnit || ""
      }));
      return { total: num(d.TotalCredits), plan: d.SubscriptionPackageName || "", paid: d.IsPaidUser === true, pkgs };
    } catch {
      return null;
    }
  }
  __name(resourceSummary, "resourceSummary");
  __name2(resourceSummary, "resourceSummary");
  const num = /* @__PURE__ */ __name2((v) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
  }, "num");  // ---- 封禁探测 ----
  // billing 类接口对封禁账号照常返回 200，只有 chat 接口才会拒，
  // 所以判封禁必须发一次最小流式请求：读到第一块就断开，几乎不耗额度。
  const BAN_MARKERS = ["\u8D26\u53F7\u5B58\u5728\u5F02\u5E38\u884C\u4E3A", "restricted due to unusual activity"];
  function banVerdictText(j) {
    if (!j || typeof j !== "object") return "";
    const parts = [];
    for (const f of ["displayMsg", "displayTips", "msg"]) {
      const v = j[f];
      if (v == null) continue;
      if (typeof v === "string") parts.push(v);
      else if (typeof v === "object") {
        if (v.zh) parts.push(String(v.zh));
        if (v.en) parts.push(String(v.en));
      }
    }
    return parts.join(" ").toLowerCase();
  }
  __name(banVerdictText, "banVerdictText");
  function banDisplay(j) {
    if (!j || typeof j !== "object") return "";
    const dm = j.displayMsg;
    if (dm && typeof dm === "object") {
      if (dm.zh) return String(dm.zh);
      if (dm.en) return String(dm.en);
    } else if (typeof dm === "string" && dm.trim()) return dm.trim();
    if (typeof j.msg === "string" && j.msg.trim() && j.msg.trim() !== "request illegal") return j.msg.trim();
    const dt = j.displayTips;
    if (dt && typeof dt === "object") {
      if (dt.zh) return String(dt.zh);
      if (dt.en) return String(dt.en);
    }
    return "";
  }
  __name(banDisplay, "banDisplay");
  async function detectBan(at, uid, region) {
    const rg = regionOf(region);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3e4);
    try {
      const headers = {
        Authorization: `Bearer ${at}`,
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        "User-Agent": "WorkBuddy/1.0",
        "X-Domain": rg.domain,
        "X-No-Enterprise-Id": "1",
        "X-No-Department-Info": "1"
      };
      if (uid) headers["X-User-Id"] = String(uid);
      const res = await fetch(`${rg.api}/v2/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: rg.activeModel || "deepseek-v4.1-flash",
          messages: [{ role: "user", content: "hi" }],
          max_tokens: 1,
          stream: true
        }),
        signal: ctrl.signal
      });
      const status = res.status;
      let text = "";
      if (status === 200) {
        try {
          const rd = res.body && res.body.getReader();
          if (rd) {
            const first = await rd.read();
            if (first && first.value) text = new TextDecoder().decode(first.value).slice(0, 400);
            rd.cancel().catch(() => null);
          }
        } catch {
        }
      } else {
        text = String(await res.text().catch(() => "")).slice(0, 800);
      }
      let j = null;
      try {
        j = JSON.parse(text);
      } catch {
      }
      let code = 0;
      if (j && typeof j === "object") {
        const c1 = Number(j.code);
        const c2 = j.error && typeof j.error === "object" ? Number(j.error.code) : NaN;
        const c3 = j.error && j.error.data && typeof j.error.data === "object" ? Number(j.error.data.code) : NaN;
        code = [c1, c2, c3].find((x) => Number.isFinite(x) && x !== 0) || 0;
      }
      const verdict = (banVerdictText(j) + " " + text).toLowerCase();
      const hitBan = BAN_MARKERS.some((m) => verdict.indexOf(m.toLowerCase()) >= 0);
      const shown = banDisplay(j);
      let resetAt = 0;
      if (j && typeof j === "object") {
        const ra = Number(j.resetAt);
        // 上游 resetAt 是秒级时间戳，也兼容毫秒
        if (Number.isFinite(ra) && ra > 0) resetAt = Math.round(ra > 1e12 ? ra : ra * 1e3);
      }
      if (status === 403 && code === 11140 && hitBan)
        return { state: "banned", code, msg: shown || "\u8D26\u53F7\u5B58\u5728\u5F02\u5E38\u884C\u4E3A\uFF0C\u5DF2\u88AB\u9650\u5236\u4F7F\u7528" };
      if (status === 403 && code === 11140)
        return { state: "restricted", code, msg: shown || "\u8BF7\u6C42\u88AB\u7B56\u7565\u62D2\u7EDD" };
      if (code === 14018) return { state: "exhausted", code, msg: shown || "\u79EF\u5206\u5DF2\u7528\u5C3D" };
      if (status === 429) return { state: "rate", code, msg: shown || "\u9650\u6D41", resetAt };
      if (status === 200) return { state: "ok", code: 0, msg: "" };
      if (status === 401) return { state: "token_dead", code, msg: shown || "\u4EE4\u724C\u5931\u6548" };
      return { state: "unknown", code, msg: shown || "HTTP " + status };
    } catch (e) {
      return { state: "unknown", code: 0, msg: String((e && e.message) || e).slice(0, 160) };
    } finally {
      clearTimeout(timer);
    }
  }
  __name(detectBan, "detectBan");
  __name2(detectBan, "detectBan");
  function wbJwtExpSec(token) {
    try {
      const part = String(token || "").split(".")[1] || "";
      const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
      const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const j = JSON.parse(new TextDecoder().decode(bytes));
      let v = Number(j.exp || 0) || 0;
      if (v > 1e12) v = Math.floor(v / 1e3);
      return v;
    } catch {
      return 0;
    }
  }
  // 从 JWT 取任意声明：令牌导入的账号记录里可能没有 uid/昵称，
  // 但 access_token 的 sub 就是 uid、nickname 就是账号昵称，导出时用它补齐。
  function wbJwtClaim(token, key) {
    try {
      const seg = String(token || "").split(".")[1];
      if (!seg) return "";
      const pad = seg.replace(/-/g, "+").replace(/_/g, "/");
      const b64 = pad + "===".slice((pad.length + 3) % 4);
      const o = JSON.parse(atob(b64));
      const v = o ? o[key] : "";
      return v === void 0 || v === null ? "" : String(v);
    } catch {
      return "";
    }
  }
  async function handleExportAccounts(request, env, onlyId) {
    const list = await listAccounts(env);
    const out = [];
    const meta = [];
    for (const meta0 of list) {
      if (onlyId && String(meta0.id) !== String(onlyId)) continue;
      const a = await getAccount(env, meta0.id);
      if (!a) continue;
      // 导出成 dsh-connect-workbuddy 插件的 transfer 格式（裸数组，每项一条凭据），
      // 让文件能直接在插件里“导入账号”，不必再走本站的令牌登录。
      // 契约：expiresAt 一族按毫秒；auth_raw.auth 里的同名项按秒（与桌面认证文件一致）。
      const reg = a.region === "intl" ? "intl" : "cn";
      const domain = reg === "intl" ? "www.workbuddy.ai" : "www.codebuddy.cn";
      const accTok = a.accessToken || "";
      const refTok = a.refreshToken || "";
      const expSec = Number(a.accessExp || 0) || wbJwtExpSec(accTok);
      const refExpSec = wbJwtExpSec(refTok);
      // 令牌登录导入的账号记录里常常没有存 uid/uin，导出前从 JWT 补齐，
      // 否则插件按 uid 去重会认不出是同一个号，导入后变成重复条目。
      const jwtUid = wbJwtClaim(accTok, "sub");
      const jwtNick = wbJwtClaim(accTok, "nickname");
      const uidOut = String(a.uid || jwtUid || "");
      const nickOut = a.label !== void 0 && a.label !== null && String(a.label) !== ""
        ? String(a.label) : jwtNick;
      const rec = {
        access_token: accTok
      };
      if (refTok) rec.refresh_token = refTok;
      if (uidOut) rec.uid = uidOut;
      if (nickOut) rec.nickname = nickOut;
      if (domain) rec.domain = domain;
      if (expSec > 0) rec.expiresAt = expSec * 1e3;
      if (refExpSec > 0) rec.refreshExpiresAt = refExpSec * 1e3;
      rec.auth_raw = {
        auth: {
          accessToken: accTok,
          refreshToken: refTok,
          expiresAt: expSec,
          ...refExpSec > 0 ? { refreshExpiresAt: refExpSec } : {},
          domain
        },
        account: {
          uid: uidOut,
          ...nickOut ? { nickname: nickOut } : {},
          ...a.uin ? { uin: String(a.uin) } : {}
        }
      };
      out.push(rec);
      meta.push({ id: a.id, label: nickOut || "", region: reg });
    }
    return json2({ platform: "wb", count: out.length, exportedAt: Date.now(), format: "workbuddy-transfer", accounts: out, meta });
  }
  async function handleBanCheck(request, env, onlyId) {
    let list = await listAccounts(env);
    if (onlyId) list = list.filter((x) => String((x && x.id) || "") === String(onlyId));
    const out = [];
    for (const meta of list) {
      const a = await getAccount(env, meta.id);
      if (!a) continue;
      const region = regionOf(a.region).key;
      const row = { id: a.id, label: a.label, region };
      try {
        const t = await ensureAccessToken(env, a, region);
        if (t && t.refreshToken && t.refreshToken !== a.refreshToken) {
          a.refreshToken = t.refreshToken;
          a.tokenRefreshedAt = Date.now();
          await putAccount(env, a);
        }
        const v = await detectBan(t.accessToken, a.uid || uidFromToken(t.accessToken), region);
        // 同 Trae 侧：状态没变就不写，否则每小时一轮把 KV 写入额度烧光。
        const changed = a.banState !== v.state
          || (a.banMsg || "") !== (v.msg || "")
          || (a.banCode || null) !== (v.code || null)
          || (a.banResetAt || null) !== (v.resetAt || null);
        a.banState = v.state;
        a.banMsg = v.msg;
        a.banCode = v.code || null;
        a.banCheckedAt = Date.now();
        a.banResetAt = v.resetAt || null;
        if (changed) await putAccount(env, a).catch(() => null);
        row.banState = v.state;
        row.banMsg = v.msg;
        row.banCode = v.code || null;
        row.banResetAt = v.resetAt || null;
      } catch (e) {
        row.banState = "unknown";
        row.banMsg = String((e && e.message) || e).slice(0, 160);
      }
      out.push(row);
    }
    return json2({
      at: new Date(Date.now() + 8 * 36e5).toISOString().replace("Z", " +08:00"),
      accounts: out.length,
      banned: out.filter((r) => r.banState === "banned").length,
      results: out
    });
  }
  __name(handleBanCheck, "handleBanCheck");
  __name2(handleBanCheck, "handleBanCheck");

  async function signinOne(env, acct, { force = false } = {}) {
    const now = Date.now();
    const today = new Date(now + 8 * 3600 * 1e3).toISOString().slice(0, 10);
    const region = regionOf(acct.region).key;
    // \u4ECA\u65E5\u5DF2\u5B8C\u6210\u4F46\u5F53\u65E5\u79EF\u5206\u8FD8\u6CA1\u8BB0\u4E0B\u6765\u65F6\u4E0D\u80FD\u8DF3\u8FC7\uFF1A
    // \u5426\u5219\u65E9\u5E74\uFF08UI \u8FD8\u6CA1\u300C\u672C\u6B21\u300D\u5217\u65F6\uFF09\u7B7E\u7684\u5F55\u6C38\u8FDC\u8865\u4E0D\u4E0A\u5F53\u65E5\u589E\u91CF\u3002
    // \u56FD\u9645\u7248\u4E0D\u53D1\u79EF\u5206\u3001\u4E5F\u4ECE\u4E0D\u5199 lastCredit\uFF0C\u5FC5\u987B\u6392\u9664\uFF0C\u5426\u5219\u6BCF\u5929\u90FD\u4F1A\u88AB\u5F53\u6210\u300C\u672A\u8BB0\u5F55\u300D\u53CD\u590D\u8BF7\u6C42\u4E0A\u6E38\u3002
    if (!force && acct.lastOkDate === today && acct.lastState !== "error"
      && (region === "intl" || acct.lastCredit != null)) {
      return { id: acct.id, label: acct.label, region, state: "skipped", msg: "\u4ECA\u65E5\u5DF2\u5B8C\u6210" };
    }
    let tokens;
    try {
      tokens = await ensureAccessToken(env, acct, region);
    } catch (e) {
      acct.lastState = e.fatal ? "token_dead" : "error";
      acct.lastMsg = e.message;
      acct.lastRun = now;
      await safePutAccount(env, acct);
      return { id: acct.id, label: acct.label, region, state: acct.lastState, msg: e.message };
    }
    const prevRt = String(acct.refreshToken || "");
    acct.refreshToken = tokens.refreshToken || prevRt;
    acct.tokenRefreshedAt = now;
    if (tokens.accessToken) {
      acct.accessToken = String(tokens.accessToken);
      // 以 JWT exp 为准（服务端 expiresIn 含 8 小时历史区间，直接相加会算晚）
      acct.accessExp = jwtExpSec(tokens.accessToken) || Math.floor(Date.now() / 1e3) + (Number(tokens.expiresIn) || 0);
    }
    // 刷新出的新 refreshToken 必须立刻落库：服务端是滑动续期，丢了就等于放弃未来的自动续期；
    // 而下面业务请求可能抛异常，所以先写再发。
    if (acct.refreshToken !== prevRt) {
      await putAccount(env, acct).catch(() => null);
    }
    const isIntl = region === "intl";
    let result;
    try {
      result = isIntl ? await growthActivate(tokens.accessToken, region) : await doCheckin(tokens.accessToken, region);
    } catch (e) {
      acct.lastState = "error";
      acct.lastMsg = `${isIntl ? "\u4FDD\u53F7" : "\u7B7E\u5230"}\u8BF7\u6C42\u5F02\u5E38: ${e.message}`;
      acct.lastRun = now;
      await safePutAccount(env, acct);
      return { id: acct.id, label: acct.label, region, state: "error", msg: acct.lastMsg };
    }
    let streak = null;
    let total = null;
    // \u4E0A\u6E38\u5F53\u65E5\u5B9E\u53D1\u79EF\u5206\uFF1A\u300C\u4ECA\u65E5\u5DF2\u7B7E\u300D\u65F6\u672C\u6B21\u8BF7\u6C42\u62FF\u4E0D\u5230 credit\uFF0C\u53EA\u80FD\u4ECE\u6D3B\u52A8\u72B6\u6001\u91CC\u53D6
    let todayCredit = null;
    if (isIntl) {
      // \u56FD\u9645\u7248\u6CA1\u6709\u7B7E\u5230\u6D3B\u52A8\uFF0C\u9760\u6BCF\u65E5\u6D3B\u8DC3\u4FDD\u53F7\uFF1B\u79EF\u5206\u4F59\u989D\u53D6\u8D44\u6E90\u6C47\u603B\uFF0C\u8FDE\u7B7E\u53D6 growth streak
      try {
        const rs = await resourceSummary(tokens.accessToken, region);
        if (rs) {
          total = rs.total;
          acct.plan = rs.plan;
          acct.paid = rs.paid;
        }
      } catch {
      }
      try {
        const gs = await fetchGrowthStreak(tokens.accessToken, uidFromToken(tokens.accessToken), region);
        if (gs) {
          streak = gs.days;
          acct.nextTier = gs.nextTier || null;
          acct.nextTierRemaining = gs.nextTierRemaining || null;
        }
      } catch {
      }
    } else {
      try {
        // total_credits 是「累计签到获得量」（= streak_days × daily_credit），不是余额；
        // 余额必须取资源汇总的 TotalCredits，否则界面会把累计值当成剩余积分显示。
        const rs0 = await resourceSummary(tokens.accessToken, region).catch(() => null);
        if (rs0) {
          total = rs0.total;
          acct.plan = rs0.plan;
          acct.paid = rs0.paid;
        }
        const st = await checkinStatus(tokens.accessToken, region);
        if (st.ok) {
          streak = st.data.streak_days ?? null;
          if (total == null) total = st.data.total_credits ?? null;
          // today_credit 是当日已发放的积分（含补签、连签奖励），比 daily_credit 更贴近真实增量。
          // 只认正数：上游在「今天还没发分」时可能给 0 占位，若当成有效值回填，
          // 会把先前记下的真实 +100 覆盖成 +0。
          const tc = num(st.data.today_credit);
          if (tc !== null && tc > 0) todayCredit = tc;
          if ((st.data.today_checked_in === true || st.data.checked_in_today === true) && result.state === "error") {
            result = { state: "already", credit: 0 };
          }
        }
      } catch {
      }
    }
    acct.lastRun = now;
    acct.streak = streak;
    acct.total = total;
    if (result.state === "error") {
      acct.lastState = "error";
      acct.lastMsg = `${isIntl ? "\u4FDD\u53F7" : "\u7B7E\u5230"}\u5931\u8D25 code=${result.code} ${result.msg ?? ""}`;
    } else {
      acct.lastState = result.state;
      acct.lastMsg = isIntl
        ? `\u4ECA\u65E5\u5DF2\u4FDD\u53F7${result.score != null ? ` (score=${result.score})` : ""}${result.reply ? `\uFF1A${result.reply}` : ""}`
        : result.state === "checked"
          ? `+${result.credit} \u79EF\u5206`
          : "\u4ECA\u65E5\u5DF2\u7B7E";
      acct.lastOkDate = today;
      if (!isIntl && result.state === "checked") {
        acct.lastCredit = result.credit;
        acct.totalSigned = (acct.totalSigned ?? 0) + 1;
      }
      // \u300C\u4ECA\u65E5\u5DF2\u7B7E\u300D\u65F6\u672C\u6B21\u8BF7\u6C42\u62FF\u4E0D\u5230 credit\uFF08code=10001\uFF09\uFF0C
      // \u4F46\u6D3B\u52A8\u72B6\u6001\u91CC\u6709 today_credit\uFF0C\u4E0D\u56DE\u586B\u7684\u8BDD\u754C\u9762\u6C38\u8FDC\u663E\u793A\u4E0D\u51FA\u5F53\u65E5\u52A0\u4E86\u591A\u5C11\u5206\u3002
      if (!isIntl && result.state === "already" && todayCredit !== null) {
        acct.lastCredit = todayCredit;
        acct.lastMsg = `\u4ECA\u65E5\u5DF2\u7B7E \u00B7 +${todayCredit} \u79EF\u5206`;
      } else if (!isIntl && result.state === "already") {
        // \u4E0A\u6E38\u72B6\u6001\u67E5\u8BE2\u5931\u8D25\uFF08today_credit \u4E0D\u53EF\u77E5\uFF09\u3002\u6B64\u65F6 lastOkDate \u5DF2\u88AB\u63A8\u5230\u4ECA\u5929\uFF0C
        // \u82E5\u4E0D\u6E05\u6389\uFF0C\u754C\u9762\u4F1A\u628A\u6628\u5929\u7684 +100 \u5F53\u6210\u4ECA\u5929\u7684\u589E\u91CF\uFF08\u5047\u6570\u636E\uFF09\u3002
        // \u5168\u56FD\u5185\u7248\u90FD\u6309\u8FD9\u6761\u8D70\uFF1A\u5B81\u53EF\u663E\u793A\u300C\u2014\u300D\uFF0C\u4E5F\u4E0D\u7B97\u9519\u65E5\u671F\u3002
        acct.lastCredit = null;
      }
      if (isIntl && result.state === "checked") acct.totalSigned = (acct.totalSigned ?? 0) + 1;
    }
    const wbSaved = await safePutAccount(env, acct);
    return {
      id: acct.id,
      label: acct.label,
      region,
      state: acct.lastState,
      saved: wbSaved,
      msg: acct.lastMsg,
      streak,
      total,
      plan: acct.plan ?? null
    };
  }
  __name(signinOne, "signinOne");
  __name2(signinOne, "signinOne");
  function json2(data, status = 200) {
    return new Response(JSON.stringify(data, null, 2), {
      status,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
    });
  }
  __name(json2, "json2");
  __name2(json2, "json");
  function requireAdmin2(request, env) {
    const url = new URL(request.url);
    const given = request.headers.get("X-Admin-Token") || (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!env.ADMIN_TOKEN) return { ok: false, res: json2({ error: "\u672A\u914D\u7F6E ADMIN_TOKEN" }, 500) };
    if (!timingSafeEqual(given, env.ADMIN_TOKEN)) {
      return { ok: false, res: json2({ error: "\u767B\u5F55\u5BC6\u7801\u4E0D\u6B63\u786E" }, 401) };
    }
    return { ok: true };
  }
  __name(requireAdmin2, "requireAdmin2");
  __name2(requireAdmin2, "requireAdmin");
  function requireCron2(request, env) {
    const secret = env.CRON_SECRET;
    const url = new URL(request.url);
    const given = request.headers.get("X-Cron-Secret") || "";
    if (!secret) return { ok: false, res: json2({ error: "\u672A\u914D\u7F6E CRON_SECRET" }, 500) };
    if (!timingSafeEqual(given, secret)) return { ok: false, res: json2({ error: "\u53E3\u4EE4\u4E0D\u5BF9" }, 401) };
    return { ok: true };
  }
  __name(requireCron2, "requireCron2");
  __name2(requireCron2, "requireCron");
  async function readBody(request) {
    try {
      return await request.json();
    } catch {
      return {};
    }
  }
  __name(readBody, "readBody");
  __name2(readBody, "readBody");
  async function handleLoginStart(request, env) {
    const body = await readBody(request);
    const region = regionOf(body.region).key;
    const { state, authUrl } = await requestLoginState(region);
    await env.WB_KV.put(`login:${state}`, JSON.stringify({ ts: Date.now(), region }), { expirationTtl: 900 });
    return json2({ ok: true, state, authUrl, region });
  }
  __name(handleLoginStart, "handleLoginStart");
  __name2(handleLoginStart, "handleLoginStart");
  async function handleLoginPoll(request, env) {
    const url = new URL(request.url);
    const state = String(url.searchParams.get("state") ?? "").trim();
    if (!state) return json2({ error: "\u7F3A\u5C11 state" }, 400);
    const known = await env.WB_KV.get(`login:${state}`);
    if (!known) return json2({ error: "\u767B\u5F55\u4F1A\u8BDD\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u83B7\u53D6\u4E8C\u7EF4\u7801" }, 400);
    let region = "cn";
    try {
      const box = JSON.parse(known);
      if (box && typeof box === "object" && box.region) region = regionOf(box.region).key;
    } catch {
    }
    const r = await pollLoginToken(state, region);
    if (r.pending) return json2({ status: "pending" });
    const rt = String(r.tokens.refreshToken ?? "").trim();
    if (!rt) return json2({ error: "\u767B\u5F55\u6210\u529F\u4F46\u670D\u52A1\u7AEF\u6CA1\u8FD4\u56DE refreshToken" }, 502);
    const acct = await persistAccount(env, { refreshToken: rt, accessToken: r.tokens.accessToken, region });
    await env.WB_KV.delete(`login:${state}`);
    return json2({ status: "ok", id: acct.id, label: acct.label, region: acct.region });
  }
  __name(handleLoginPoll, "handleLoginPoll");
  __name2(handleLoginPoll, "handleLoginPoll");
  /** 用 access token 查自己的 uid / 昵称 / uin */
  async function fetchSelfInfo(at, region = "cn") {
    const rg = regionOf(region);
    try {
      const { json: json3 } = await wbFetch("/v2/accounts", {
        method: "GET",
        headers: { ...authHeader(at), "X-Domain": rg.domain },
        region: rg.key
      });
      const list = json3?.data?.accounts ?? json3?.data;
      const arr = Array.isArray(list) ? list : [];
      const pick = arr.find((x) => x && x.lastLogin === true) || arr[0] || null;
      if (!pick) return null;
      return {
        uid: String(pick.uid ?? ""),
        nickname: String(pick.nickname ?? pick.nickName ?? "").trim(),
        uin: String(pick.uin ?? "")
      };
    } catch {
      return null;
    }
  }
  __name(fetchSelfInfo, "fetchSelfInfo");
  __name2(fetchSelfInfo, "fetchSelfInfo");
  /**
   * 把各种来路的账号 JSON 压平成 {accessToken, refreshToken, uid, nickname, uin, expiresAt}。
   * 兼容：{auth_raw:{auth,account}} / {auth,account} / 扁平 {access_token,...} / 裸 token 字符串。
   */
  function normalizeTokenAccounts(raw) {
    const arr = Array.isArray(raw) ? raw : [raw];
    const out = [];
    for (const r of arr) {
      if (r == null) continue;
      if (typeof r === "string") {
        const t = r.trim();
        if (t.length > 40) out.push({ accessToken: t, refreshToken: "", uid: "", nickname: "", uin: "", expiresAt: 0 });
        continue;
      }
      if (typeof r !== "object") continue;
      const auth = r.auth_raw?.auth || r.auth || r;
      const acc = r.auth_raw?.account || r.account || r;
      const at = String(auth.access_token || auth.accessToken || r.access_token || r.accessToken || r.token || "").trim();
      const rt2 = String(auth.refresh_token || auth.refreshToken || r.refresh_token || r.refreshToken || "").trim();
      if (!at && !rt2) continue;
      // \u53EA\u6709\u5F53 at \u77ED\u4E14\u4E5F\u6CA1\u6709 rt \u65F6\u624D\u4E22\u5F03\uFF1B
      // \u5426\u5219\u4F1A\u628A\u201C\u53EA\u7C98\u4E86 refresh_token\u201D\u7684\u5408\u6CD5\u8D26\u53F7\u8FDE\u540C rt \u4E00\u8D77\u4E22\u6389\u3002
      if (at && at.length < 20 && !rt2) continue;
      out.push({
        accessToken: at,
        refreshToken: rt2,
        uid: String(acc.uid || r.uid || "").trim(),
        nickname: String(acc.nickname || r.nickname || "").trim(),
        uin: String(acc.uin || r.uin || "").trim(),
        expiresAt: Number(auth.expiresAt || r.expiresAt || 0) || 0
      });
    }
    const seen = new Set();
    return out.filter((a) => {
      // 去重键：优先 uid，其次 access_token 末 24 位，再其次 refresh_token 末 24 位；
      // 三者都没有就丢弃，避免空键把后面所有账号误判成重复。
      let k = a.uid ? "u:" + a.uid : "";
      if (!k && a.accessToken) k = "a:" + a.accessToken.slice(-24);
      if (!k && a.refreshToken) k = "r:" + a.refreshToken.slice(-24);
      if (!k) return false;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
  __name(normalizeTokenAccounts, "normalizeTokenAccounts");
  __name2(normalizeTokenAccounts, "normalizeTokenAccounts");
  /**
   * token 登录：直接粘贴 access_token / refresh_token 录入账号，不走扫码。
   * 先试着用 refresh 换一次（能换说明长期可用）；换不动但 access_token 未过期，按 token 模式录入。
   */
  async function handleLoginToken(request, env) {
    const body = await readBody(request);
    let payload = body;
    if (typeof body.text === "string") {
      const txt = body.text.trim();
      if (!txt) return json2({ error: "\u5185\u5BB9\u4E3A\u7A7A" }, 400);
      try {
        payload = JSON.parse(txt);
      } catch {
        // \u591A\u884C\u8F93\u5165\u6309\u884C\u62C6\uFF1B\u4F46\u4E0D\u80FD\u62FF\u9017\u53F7\u5206\u9694 \u2014\u2014
        // JSON \u91CC\u7684\u201C,\u201D\u4F1A\u628A\u5B83\u5207\u788E\u6210\u788E\u7247\uFF0C\u788E\u7247\u91CC\u7684 access_token
        // \u78B0\u5DE7\u4ECD\u50CF JWT\uFF08\u542B 2 \u4E2A\u70B9\u53F7\uFF09\uFF0C\u4E8E\u662F\u88AB\u5F53\u6210\u5408\u6CD5\u8D26\u53F7\u5199\u8FDB\u5E93\u3002
        const segs = txt.split(/[\r\n;]+/).map((s) => s.trim()).filter(Boolean);
        if (segs.some((s) => /[{}[\]]/.test(s))) {
          return json2({ error: "\u5185\u5BB9\u770B\u8D77\u6765\u662F JSON \u4F46\u683C\u5F0F\u6709\u8BEF\uFF08\u5982\u591A\u4F59\u9017\u53F7\uFF09\uFF0C\u8BF7\u68C0\u67E5\u540E\u91CD\u8BD5" }, 400);
        }
        payload = segs;
      }
    } else if (Array.isArray(body.accounts)) {
      payload = body.accounts;
    }
    const list = normalizeTokenAccounts(payload);
    if (!list.length) return json2({ error: "\u6CA1\u89E3\u6790\u51FA\u8D26\u53F7\uFF08\u7F3A access_token\uFF09" }, 400);
    let region = regionOf(body.region).key;
    const existing = await listAccounts(env);
    const existingFull = [];
    for (const m of existing) {
      const a = await getAccount(env, m.id);
      if (a) existingFull.push(a);
    }
    const results = [];
    for (const item of list) {
      const row = { uid: item.uid, nickname: item.nickname, ok: false, msg: "", id: null };
      let tokens = null;
      // 区域由 token 自身决定：先看 JWT 的 iss，再退回请求里带的 region。
      // 不做「失败就换区」的无脑回退——CN token 打国际版会被 APISIX 网关 401（纯文本），
      // 既浪费请求，又会用后一次的错误盖掉真实原因。只有明确是网关拒绝时才换区试一次。
      //
      // iss 解析必须放在 rtCandidates 判断之外：否则国际版 token 一旦没有 refresh_token
      // （或长度不足 40），primary 会永远停在默认的 cn，接着拿它去读账号信息、永久 token_dead。
      let primary = region;
      try {
        const rawTok = String(item.refreshToken || item.accessToken || "");
        const pj = rawTok.split(".");
        if (pj.length === 3) {
          const b64 = pj[1].replace(/-/g, "+").replace(/_/g, "/");
          const js = JSON.parse(atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4)));
          const iss = String(js.iss || "");
          if (iss.includes("workbuddy.ai")) primary = "intl";
          else if (iss.includes("codebuddy.cn") || iss.includes("copilot.tencent.com")) primary = "cn";
        }
      } catch {
      }
      // 区域提前定下来：后面即使不走续期（authMode=token），也要用对的区域读账号信息。
      let usedRegion = primary;
      // 用户从浏览器复制出来的可能是 refresh_token，也可能只是 access_token。
      // 两种都拿来试一次续期：能刷新成功就升级成可自动续期的账号（authMode=refresh），
      // 只有都刷不动时才退成「手贴 access_token」的一次性模式。
      const rtCandidates = [item.refreshToken, item.accessToken].filter((x) => x && String(x).length > 40);
      for (const cand of rtCandidates) {
        try {
          tokens = await refreshTokens(cand, primary);
          usedRegion = primary;
          row.msg = "";
          break;
        } catch (e) {
          row.msg = String(e && e.message || e);
          // 纯文本 401 + APISIX 才是网关拒绝（区域选错了），这时才换区重试一次
          const gwReject = /(HTTP 401|HTTP 403)/.test(row.msg) && /APISIX|Authorization Required|not JSON|\u4E0D\u662F JSON/i.test(row.msg);
          if (gwReject) {
            const other = primary === "cn" ? "intl" : "cn";
            try {
              tokens = await refreshTokens(cand, other);
              usedRegion = other;
              row.msg = "";
              break;
            } catch (e2) {
              row.msg = String(e2 && e2.message || e2);
            }
          }
        }
      }
      let authMode = "refresh";
      let accessToken = tokens ? tokens.accessToken : item.accessToken;
      let refreshToken = tokens ? tokens.refreshToken || item.refreshToken : item.refreshToken;
      // expiresIn 是 exp-iat（iat 比现在早 8 小时），不能直接 now+expiresIn，优先用 JWT 自己的 exp
      let accessExp = tokens ? (jwtExpSec(tokens.accessToken) || Math.floor(Date.now() / 1e3) + (Number(tokens.expiresIn) || 0)) : jwtExpSec(item.accessToken);
      if (!tokens) {
        if (!accessExp || accessExp <= Math.floor(Date.now() / 1e3)) {
          row.msg = row.msg || "access_token \u5DF2\u8FC7\u671F\u4E14 refresh_token \u4E0D\u53EF\u7528";
          results.push(row);
          continue;
        }
        authMode = "token";
        row.msg = "access_token \u53EF\u7528\uFF0C\u4F46\u65E0\u6CD5\u81EA\u52A8\u7EED\u671F\uFF08\u5230\u671F\u540E\u9700\u91CD\u65B0\u7C98\u8D34\uFF09";
      }
      const self = await fetchSelfInfo(accessToken, usedRegion);
      const uid = item.uid || (self && self.uid) || "";
      const uin = item.uin || (self && self.uin) || "";
      let nickname = item.nickname || (self && self.nickname) || "";
      // 查重必须用「用户粘进来的原始 token」比对。
      // 因为 refresh 会轮换 refresh_token，用刷新后的新值去比，老账号必然匹配不上，
      // 结果同一份 token 导一次就多一个账号。这里同时比原始输入与历史值两套。
      const inputRt = String(item.refreshToken || "");
      const inputAt = String(item.accessToken || "");
      // 同一批里可能重复：existingFull 会在每次成功写入后追加，保证批内去重
      const dup = existingFull.find((a) =>
        (uid && a.uid === uid) ||
        (inputRt && (a.refreshToken === inputRt || a.prevRefreshToken === inputRt)) ||
        (refreshToken && (a.refreshToken === refreshToken || a.prevRefreshToken === refreshToken)) ||
        (inputAt && a.accessToken && a.accessToken === inputAt) ||
        (accessToken && a.accessToken && a.accessToken === accessToken)
      );
      const acct = await persistAccount(env, {
        refreshToken,
        label: nickname,
        accessToken,
        region: usedRegion,
        uid,
        uin,
        authMode,
        accessExp,
        keepId: dup ? dup.id : "",
        // 记下轮换前的旧值，下次导入同一份原始 token 时还能认出来
        prevRefreshToken: inputRt && inputRt !== refreshToken ? inputRt : ""
      });
      row.ok = true;
      row.id = acct.id;
      row.label = acct.label;
      row.region = acct.region;
      row.dup = !!dup;
      existingFull.push(acct);
      results.push(row);
    }
    const okCount = results.filter((r) => r.ok).length;
    const rootKv = env.ROOT_KV || env.KV || null;
    if (rootKv) await rootKv.delete("bal:cache").catch(() => null);
    return json2({
      ok: okCount > 0,
      imported: okCount,
      total: results.length,
      results
    });
  }
  __name(handleLoginToken, "handleLoginToken");
  __name2(handleLoginToken, "handleLoginToken");
  async function handleList(request, env) {
    const list = await listAccounts(env);
    const out = [];
    const today = new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10);
    for (const meta of list) {
      const a = await getAccount(env, meta.id);
      if (!a) continue;
      // \u9650\u6D41\u662F\u5E26\u5230\u671F\u65F6\u95F4\u7684\u4E34\u65F6\u72B6\u6001\uFF1A\u4E0A\u6E38\u89E3\u9650\u540E\u9875\u9762\u4E0D\u8BE5\u7EE7\u7EED\u6302\u7EA2\u7AE0\u3002
      // \u5230\u70B9\u5C31\u5728\u8FD9\u91CC\u5F53\u4F5C\u6CA1\u6709\u8FD9\u4E2A\u72B6\u6001\uFF0C\u4E0D\u56DE\u5199 KV\uFF08\u907F\u514D\u6BCF\u6B21\u5217\u8868\u90FD\u5199\u76D8\uFF09\u3002
      const banExpire = a.banState === "rate" ? (Number(a.banResetAt || 0) > 0 ? Number(a.banResetAt) : 0) : 0;
      const banStateEff = a.banState === "rate" && banExpire > 0 && banExpire <= Date.now() ? "" : (a.banState || "");
      if (a.banState === "rate" && banStateEff === "") {
        // \u987A\u624B\u628A\u8FC7\u671F\u7684\u9650\u6D41\u72B6\u6001\u4ECE KV \u91CC\u6D17\u6389\uFF0C\u4E0B\u6B21\u4E0D\u7528\u518D\u7B97
        a.banState = "";
        a.banMsg = "";
        a.banCode = null;
        a.banResetAt = null;
        a.banCheckedAt = null;
        putAccount(env, a).catch(() => null);
      }
      out.push({
        id: a.id,
        label: a.label,
        region: regionOf(a.region).key,
        regionName: regionOf(a.region).name,
        lastState: a.lastState,
        lastMsg: a.lastMsg,
        lastRun: a.lastRun ? new Date(a.lastRun + 8 * 36e5).toISOString().replace("Z", " +08:00") : null,
        lastOkDate: a.lastOkDate ?? null,
        streak: a.streak ?? null,
        total: a.total ?? null,
        // \u672C\u6B21\u83B7\u5F97\u7684\u79EF\u5206\uFF1AUI \u9700\u8981\u5355\u72EC\u7684\u300C\u672C\u6B21\u300D\u5217\uFF0C\u4E0D\u80FD\u62FF total\uFF08\u4F59\u989D\uFF09\u5145\u5F53
        lastCredit: a.lastCredit ?? null,
        plan: a.plan ?? null,
        totalSigned: a.totalSigned ?? 0,
        authMode: a.authMode === "token" ? "token" : "refresh",
        uid: a.uid || "",
        uin: a.uin || "",
        accessExp: a.accessExp || null,
        banState: banStateEff,
        // 封禁文案固定输出：旧版本写入 KV 的中英拼接旧值不再透出界面
        banMsg: banStateEff === "banned" ? "\u8D26\u53F7\u5B58\u5728\u5F02\u5E38\u884C\u4E3A\uFF0C\u5DF2\u88AB\u9650\u5236\u4F7F\u7528\uFF08\u4E0A\u6E38\u98CE\u63A7\uFF09" : banStateEff === "" ? "" : (a.banMsg || ""),
        banCode: banStateEff === "" ? null : (a.banCode ?? null),
        banResetAt: banStateEff === "rate" ? (a.banResetAt || null) : null,
        banCheckedAt: a.banCheckedAt || null,
        banProbe: Array.isArray(a.banProbe) ? a.banProbe : null
        // \u6C38\u8FDC\u4E0D\u8FD4\u56DE\u4EE4\u724C\uFF0C\u8FDE\u6307\u7EB9\u90FD\u4E0D\u7ED9
      });
    }
    // \u4E0E Trae \u4FA7\u5BF9\u9F50\uFF1A\u628A\u670D\u52A1\u7AEF\u7684\u300C\u4ECA\u5929\u300D\u4E00\u8D77\u4E0B\u53D1\u3002
    // \u5426\u5219\u524D\u7AEF state.today \u53EA\u80FD\u9760 Trae \u5217\u8868\u586B\uFF0C\u53EA\u52A0\u8F7D WorkBuddy \u65F6\u65E5\u671F\u95E8\u7981\u4F1A\u5931\u6548\u3002
    return json2({ count: out.length, today, accounts: out });
  }
  __name(handleList, "handleList");
  async function handleProbe(request, env, onlyId) {
    const out = [];
    var metaList = await listAccounts(env);
    if (onlyId) metaList = metaList.filter(function (x) { return String((x && x.id) || "") === String(onlyId); });
    for (const meta of metaList) {
      const acct = await getAccount(env, meta.id);
      if (!acct) continue;
      const row = { id: acct.id, label: acct.label, region: regionOf(acct.region).key, tokenRefreshedAt: acct.tokenRefreshedAt || null, authMode: acct.authMode === "token" ? "token" : "refresh" };
      try {
        const t = await ensureAccessToken(env, acct, row.region);
        if (t && t.refreshToken && t.refreshToken !== acct.refreshToken) {
          acct.refreshToken = t.refreshToken;
          acct.tokenRefreshedAt = Date.now();
          await safePutAccount(env, acct);
        }
        const at = t.accessToken;
        row.fromCache = t.fromCache === true;
        try {
          const p = String(at).split(".");
          if (p.length === 3) {
            const j = JSON.parse(atob(p[1].replace(/-/g, "+").replace(/_/g, "/")));
            row.accessExp = j.exp || null;
          }
        } catch {
        }
        // PageSize 必须给足：上游默认只回 50 条，而一个账号的积分包能到 50+（签到一次一个包），
        // 真实余额经常正好落在第 50 条之后，截断就会把「有余额的包」整段丢掉。
        const pk = { PageNumber: 1, PageSize: 100, Status: [0, 3], OnlyValidPeriod: true, IsDisplayTotalInfo: true, OrderBy: "endTime", SortBy: "asc" };
        const calls = [
          ["/v2/billing/meter/checkin-activity-status", "{}"],
          ["/billing/meter/get-user-resource-summary", "{}"]
        ];
        row.calls = {};
        const domHeader = { ...authHeader(at), "X-Domain": regionOf(row.region).domain };
        for (const [p, body] of calls) {
          try {
            const r = await wbFetch(p, { headers: domHeader, body, region: row.region });
            row.calls[p] = r.json;
          } catch (e) {
            row.calls[p] = "ERR " + String(e && e.message || e).slice(0, 140);
          }
        }
        try {
          const sum = row.calls["/billing/meter/get-user-resource-summary"] || {};
          const codes = (sum.data && sum.data.Packages || []).map((x) => x.PackageCode).filter(Boolean);
          for (const p of ["/billing/meter/get-user-resource-paid-packages", "/billing/meter/get-user-resource-free-packages"]) {
            // \u5206\u9875\u62FF\u5168\uFF1APageSize=100 \u5DF2\u7ECF\u591F\u5927\uFF0C\u4F46 TotalCount \u53EF\u80FD\u66F4\u5927\uFF0C
            // \u62FF\u5230\u7684\u5305\u6570\u4E0D\u591F TotalCount \u5C31\u7EE7\u7EED\u7FFB\u9875\uFF08\u4E0A\u6E38\u4E0D\u6536 PageSize>=500\uFF09\u3002
            const accs = [];
            let totalCount = null;
            for (let page = 1; page <= 8; page++) {
              let r;
              try {
                r = await wbFetch(p, { headers: domHeader, body: JSON.stringify(Object.assign({}, pk, { PageNumber: page, PackageCodes: codes })), region: row.region });
              } catch (e) {
                if (page === 1) row.calls[p] = "ERR " + String(e && e.message || e).slice(0, 140);
                break;
              }
              const d = (r && r.json && r.json.data) || {};
              const got = Array.isArray(d.Accounts) ? d.Accounts : [];
              const tc = numOr(d.TotalCount);
              if (tc !== null) totalCount = tc;
              for (const x of got) accs.push(x);
              if (!got.length || got.length < (pk.PageSize || 50)) break;
              if (totalCount !== null && accs.length >= totalCount) break;
            }
            row.calls[p] = { code: 0, msg: "OK", data: { Accounts: accs, TotalCount: totalCount === null ? accs.length : totalCount } };
          }
        } catch {
        }
      } catch (e) {
        row.error = String(e && e.message || e);
      }
      out.push(row);
    }
    return json2({ accounts: out }, 200);
  }
  __name(handleProbe, "handleProbe");
  __name2(handleProbe, "handleProbe");
  __name2(handleList, "handleList");
  async function handleRemove(request, env) {
    const body = await readBody(request);
    const id = String(body.id ?? "").trim();
    if (!id) return json2({ error: "\u7F3A\u5C11 id" }, 400);
    await env.WB_KV.delete(acctKey(id));
    const list = (await listAccounts(env)).filter((x) => x.id !== id);
    await saveIndex(env, list);
    // 删账号后必须清掉余额缓存，否则「即将过期」会继续显示已删账号
    const rk2 = env.ROOT_KV || null;
    if (rk2) await rk2.delete("bal:cache").catch(() => null);
    return json2({ ok: true, removed: id });
  }
  __name(handleRemove, "handleRemove");
  __name2(handleRemove, "handleRemove");
  async function handleRename(request, env) {
    const body = await readBody(request);
    const id = String(body.id ?? "").trim();
    const label = String(body.label ?? "").trim().slice(0, 40);
    if (!id) return json2({ error: "\u7F3A\u5C11 id" }, 400);
    if (!label) return json2({ error: "\u5907\u6CE8\u4E0D\u80FD\u4E3A\u7A7A" }, 400);
    const acct = await getAccount(env, id);
    if (!acct) return json2({ error: "\u8D26\u53F7\u4E0D\u5B58\u5728" }, 404);
    acct.label = label;
    await safePutAccount(env, acct);
    const list = await listAccounts(env);
    await saveIndex(env, list.map((x) => x.id === id ? { ...x, label } : x));
    return json2({ ok: true, id, label });
  }
  __name(handleRename, "handleRename");
  __name2(handleRename, "handleRename");
  async function handleRun(request, env, force, onlyId) {
    let list = await listAccounts(env);
    // \u6309\u5355\u4E2A\u8D26\u53F7\u8DD1\uFF1A\u8BA9\u8D26\u53F7\u591A\u7684\u573A\u666F\u80FD\u62C6\u6210\u591A\u6B21\u72EC\u7ACB\u8C03\u7528\uFF0C
    // \u907F\u5F00\u5355 invocation 50 \u6B21 subrequest \u4E0A\u9650
    if (onlyId) list = list.filter((x) => String(x && x.id || "") === String(onlyId));
    const results = [];
    for (const meta of list) {
      const a = await getAccount(env, meta.id);
      if (!a) continue;
      try {
        results.push(await signinOne(env, a, { force }));
      } catch (e) {
        results.push({ id: a.id, label: a.label, state: "error", msg: e.message });
      }
    }
    const summary = {
      at: new Date(Date.now() + 8 * 36e5).toISOString().replace("Z", " +08:00"),
      accounts: results.length,
      checked: results.filter((r) => r.state === "checked").length,
      already: results.filter((r) => r.state === "already" || r.state === "skipped").length,
      failed: results.filter((r) => r.state === "error" || r.state === "token_dead").length,
      results
    };
    return json2(summary);
  }
  __name(handleRun, "handleRun");
  __name2(handleRun, "handleRun");
  const PAGE2 = '<!DOCTYPE html><meta charset="utf-8"><title>\u63A7\u5236\u53F0</title><p>\u63A7\u5236\u53F0\u5728\u6839\u8DEF\u5F84 <a href="/">/</a>\u3002</p>';
  const __mod = {
    async fetch(request, env, ctx) {
      const url = new URL(request.url);
      const path = url.pathname.replace(/\/+$/, "") || "/";
      const method = request.method.toUpperCase();
      try {
        if (path === "/" || path === "/index.html") {
          return new Response(PAGE2, {
            headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
          });
        }
        if (path === "/cron") {
          const c = requireCron2(request, env);
          if (!c.ok) return c.res;
          return handleRun(request, env, false, url.searchParams.get("id") || "");
        }
        if (!path.startsWith("/api/")) return json2({ error: "not found" }, 404);
        const a = requireAdmin2(request, env);
        if (!a.ok) return a.res;
        if (path === "/api/list" && method === "GET") return handleList(request, env);
        if (path === "/api/probe" && method === "GET") return handleProbe(request, env, url.searchParams.get("id") || "");
        if (path === "/api/bancheck" && method === "POST") return handleBanCheck(request, env, url.searchParams.get("id") || "");
        if (path === "/api/login/start" && method === "POST") return handleLoginStart(request, env);
        if (path === "/api/login/poll" && method === "GET") return handleLoginPoll(request, env);
        if (path === "/api/login/token" && method === "POST") return handleLoginToken(request, env);
        if (path === "/api/remove" && method === "POST") return handleRemove(request, env);
        if (path === "/api/export" && method === "POST") return handleExportAccounts(request, env, url.searchParams.get("id") || "");
        if (path === "/api/rename" && method === "POST") return handleRename(request, env);
        if (path === "/api/run" && method === "POST") {
          const force = url.searchParams.get("force") === "1";
          return handleRun(request, env, force, url.searchParams.get("id") || "");
        }
        return json2({ error: "not found" }, 404);
      } catch (e) {
        return json2({ error: e.message || String(e) }, 500);
      }
    },
    /** Cloudflare Cron Trigger 鍒扮偣鑷姩璺?*/
    async scheduled(event, env, ctx) {
      ctx.waitUntil(
        (async () => {
          const list = await listAccounts(env);
          for (const meta of list) {
            const acct = await getAccount(env, meta.id);
            if (!acct) continue;
            try {
              await signinOne(env, acct, { force: false });
            } catch {
            }
          }
        })()
      );
    }
  };
  return { fetch: __mod.fetch, scheduled: __mod.scheduled };
})();
function kvScope(kv, prefix) {
  const strip = /* @__PURE__ */ __name2((keys) => (keys || []).map((x) => ({ ...x, name: String(x.name).slice(prefix.length) })), "strip");
  return {
    async get(k, o) {
      return kv.get(prefix + k, o);
    },
    async put(k, v, o) {
      return kv.put(prefix + k, v, o);
    },
    async delete(k) {
      return kv.delete(prefix + k);
    },
    async list(o = {}) {
      const r = await kv.list({ ...o, prefix: prefix + (o.prefix || "") });
      return { ...r, keys: strip(r.keys) };
    }
  };
}
__name(kvScope, "kvScope");
__name2(kvScope, "kvScope");
function missingKV(hint) {
  const boom = /* @__PURE__ */ __name2(() => {
    throw new Error(hint);
  }, "boom");
  return { get: boom, put: boom, delete: boom, list: boom };
}
__name(missingKV, "missingKV");
__name2(missingKV, "missingKV");
function kvFor(env, prefix) {
  if (env.KV) return kvScope(env.KV, prefix);
  return missingKV("\u672A\u7ED1\u5B9A KV\uFF1A\u8BF7\u7ED9 Worker \u6DFB\u52A0\u4E00\u4E2A KV \u547D\u540D\u7A7A\u95F4\uFF0C\u53D8\u91CF\u540D\u586B KV");
}
__name(kvFor, "kvFor");
__name2(kvFor, "kvFor");
function traeEnv(env) {
  return {
    TRAE_KV: kvFor(env, "trae:"),
    TRAE_MASTER_KEY: env.MASTER_KEY,
    ADMIN_TOKEN: env.ADMIN_TOKEN,
    CRON_SECRET: env.CRON_SECRET,
    ROOT_KV: env.KV || null
  };
}
__name(traeEnv, "traeEnv");
__name2(traeEnv, "traeEnv");
function wbEnv(env) {
  return {
    WB_KV: kvFor(env, "wb:"),
    WB_MASTER_KEY: env.MASTER_KEY,
    ADMIN_TOKEN: env.ADMIN_TOKEN,
    CRON_SECRET: env.CRON_SECRET,
    ROOT_KV: env.KV || null
  };
}
__name(wbEnv, "wbEnv");
__name2(wbEnv, "wbEnv");
function json(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}
__name(json, "json");
__name2(json, "json");
function htmlResponse(body, status = 200) {
  return new Response(body, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
  });
}
__name(htmlResponse, "htmlResponse");
__name2(htmlResponse, "htmlResponse");
function safeEqual(a, b) {
  const x = new TextEncoder().encode(String(a ?? ""));
  const y = new TextEncoder().encode(String(b ?? ""));
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
__name(safeEqual, "safeEqual");
__name2(safeEqual, "safeEqual");
function requireAdmin(request, env) {
  const url = new URL(request.url);
  const given = request.headers.get("X-Admin-Token") || (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!env.ADMIN_TOKEN) return { ok: false, res: json({ error: "\u672A\u914D\u7F6E ADMIN_TOKEN" }, 500) };
  if (!safeEqual(given, env.ADMIN_TOKEN)) return { ok: false, res: json({ error: "\u767B\u5F55\u5BC6\u7801\u4E0D\u6B63\u786E" }, 401) };
  return { ok: true };
}
__name(requireAdmin, "requireAdmin");
__name2(requireAdmin, "requireAdmin");
function requireCron(request, env) {
  const secret = env.CRON_SECRET;
  const url = new URL(request.url);
  const given = request.headers.get("X-Cron-Secret") || "";
  if (!secret) return { ok: false, res: json({ error: "\u672A\u914D\u7F6E CRON_SECRET" }, 500) };
  if (!safeEqual(given, secret)) return { ok: false, res: json({ error: "\u53E3\u4EE4\u4E0D\u5BF9" }, 401) };
  return { ok: true };
}
__name(requireCron, "requireCron");
__name2(requireCron, "requireCron");
function repath(request, path) {
  const u = new URL(request.url);
  u.pathname = path || "/";
  return new Request(u.toString(), request);
}
__name(repath, "repath");
__name2(repath, "repath");
async function runPlatform(mod, env, origin, force) {
  const target = new URL("/api/run" + (force ? "?force=1" : ""), origin);
  const req = new Request(target.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Admin-Token": String(env.ADMIN_TOKEN || "") },
    body: "{}"
  });
  const res = await mod.fetch(req, env, { waitUntil() {
  } });
  const data = await res.json().catch(() => ({ error: "HTTP " + res.status }));
  return data;
}
__name(runPlatform, "runPlatform");
__name2(runPlatform, "runPlatform");
// \u81EA\u5DF1\u7684\u516C\u5171\u57DF\u540D\u3002\u4E0D\u80FD\u7528 mod.fetch()\uFF1A\u90A3\u662F\u540C\u4E00 invocation \u5185\u7684\u51FD\u6570\u8C03\u7528\uFF0C
// \u91CC\u9762\u6240\u6709\u4E0A\u6E38\u8BF7\u6C42\u5171\u7528\u4E00\u4EFD 50 \u6B21 subrequest \u914D\u989D\uFF0C\u8D26\u53F7\u4E00\u591A\u5C31\u4F1A\u62A5
// "Too many subrequests by single Worker invocation"\u3002
// \u53EA\u6709\u771F\u6B63 fetch \u56DE\u81EA\u5DF1\u7684\u57DF\u540D\u624D\u80FD\u5F00\u4E00\u6B21\u65B0 invocation\uFF0C\u5404\u81EA\u72EC\u7ACB\u8BA1\u914D\u989D\u3002
var DEFAULT_SELF_ORIGIN = "https://work.king1337.xyz";
function selfOrigin(env, origin) {
  const fixed = String(env && env.SELF_ORIGIN || "").trim();
  if (/^https?:\/\//i.test(fixed)) return fixed.replace(/\/+$/, "");
  const o = String(origin || "").trim();
  if (/^https?:\/\//i.test(o)) {
    let host = "";
    try {
      host = new URL(o).hostname;
    } catch {
      host = "";
    }
    if (host && !/(^|\.)internal$/i.test(host)) return o.replace(/\/+$/, "");
  }
  return DEFAULT_SELF_ORIGIN;
}
__name(selfOrigin, "selfOrigin");
__name2(selfOrigin, "selfOrigin");
async function selfCall(env, origin, path, opts = {}) {
  const headers = { "Content-Type": "application/json" };
  // 两套口令都带上：下游端点可能只认 admin，也可能只认 cron
  if (env && env.ADMIN_TOKEN) headers["X-Admin-Token"] = String(env.ADMIN_TOKEN);
  if (env && env.CRON_SECRET) headers["X-Cron-Secret"] = String(env.CRON_SECRET);
  const method = opts.method || "POST";
  const init = { method, headers };
  if (method !== "GET" && method !== "HEAD") {
    init.body = opts.body === void 0 ? "{}" : opts.body;
  }
  const rel = String(path || "/");
  const relPath = rel.charAt(0) === "/" ? rel : "/" + rel;
  // 优先走 Service Binding：Cloudflare 不允许 Worker fetch 同 zone 上另一个 Worker 的域名（错误 1042），
  // 只有 Service Binding 能可靠地自调用。没有绑定才退回真实域名。
  if (env && env.SELF && typeof env.SELF.fetch === "function") {
    const req = new Request("https://self.internal" + relPath, init);
    const res2 = await env.SELF.fetch(req);
    return await res2.json().catch(() => ({ error: "HTTP " + res2.status }));
  }
  const u = new URL(relPath, selfOrigin(env, origin) + "/");
  const res = await fetch(u.toString(), init);
  return await res.json().catch(() => ({ error: "HTTP " + res.status }));
}
__name(selfCall, "selfCall");
__name2(selfCall, "selfCall");
// \u9010\u8D26\u53F7\u6D3E\u53D1\u3002\u6BCF\u4E2A\u8D26\u53F7\u4E00\u6B21\u72EC\u7ACB\u8C03\u7528\uFF0C\u4E92\u4E0D\u5F71\u54CD\u914D\u989D\uFF0C
// \u8D26\u53F7\u6570\u91CF\u589E\u957F\u4E0D\u4F1A\u518D\u628A\u6574\u4F53\u62D6\u5230 50 \u6B21\u4E0A\u9650\u3002
async function runAllDistributed(env, origin, force) {
  const out = {};
  const pairs = [
    ["trae", "/trae", Trae, traeEnv(env)],
    ["wb", "/wb", WorkBuddy, wbEnv(env)]
  ];
  for (const [key, prefix, mod, e] of pairs) {
    try {
      const accounts = await platformAccounts(mod, e, env, prefix);
      if (!accounts.length) {
        out[key] = { at: new Date(Date.now() + 8 * 36e5).toISOString().replace("Z", " +08:00"), accounts: 0, checked: 0, already: 0, failed: 0, cooling: 0, results: [] };
        continue;
      }
      const settled = await Promise.all(
        accounts.map(async (a) => {
          const id = String(a && a.id || "");
          if (!id) return null;
          const q = "/api/run?id=" + encodeURIComponent(id) + (force ? "&force=1" : "");
          try {
            return await selfCall(env, origin, prefix + q, {});
          } catch (err) {
            return { error: String(err && err.message || err) };
          }
        })
      );
      const results = [];
      const errs = [];
      for (const r of settled) {
        if (!r) continue;
        if (r.error) {
          errs.push(String(r.error));
          continue;
        }
        if (Array.isArray(r.results)) for (const x of r.results) results.push(x);
      }
      // \u5168\u9762\u5931\u8D25\uFF08\u5982\u57DF\u540D\u4E0D\u901A\uFF09\u65F6\u9000\u56DE\u540C\u4E00 invocation \u7684\u65E7\u8DEF\u5F84\uFF0C
      // \u5B81\u53EF\u8D26\u53F7\u591A\u65F6\u8D85\u9650\uFF0C\u4E5F\u4E0D\u80FD\u4E00\u4E2A\u90FD\u6CA1\u7B7E\u6210\u3002
      if (!results.length && errs.length === accounts.length) {
        out[key] = await runPlatform(mod, e, origin, force);
        continue;
      }
      const failRows = errs.map((m) => ({ id: "", label: PLATFORM_LABEL[key] || key, state: "error", msg: m }));
      const all = results.concat(failRows);
      out[key] = {
        at: new Date(Date.now() + 8 * 36e5).toISOString().replace("Z", " +08:00"),
        accounts: all.length,
        checked: all.filter((r) => r.state === "checked").length,
        already: all.filter((r) => r.state === "already" || r.state === "skipped").length,
        failed: all.filter((r) => r.state === "error" || r.state === "token_dead").length,
        cooling: all.filter((r) => r.state === "rate" || r.state === "cooldown" || r.state === "pending").length,
        results: all
      };
    } catch (err) {
      out[key] = { error: String(err && err.message || err) };
    }
  }
  return out;
}
__name(runAllDistributed, "runAllDistributed");
__name2(runAllDistributed, "runAllDistributed");
function allDoneToday(result) {
  const okStates = ["checked", "already", "skipped"];
  let total = 0;
  for (const k of ["trae", "wb"]) {
    const d = result[k];
    if (!d) continue;
    if (d.error) return false;
    const rs = Array.isArray(d.results) ? d.results : [];
    for (const r of rs) {
      total++;
      if (!okStates.includes(r.state)) return false;
    }
  }
  return total > 0;
}
__name(allDoneToday, "allDoneToday");
__name2(allDoneToday, "allDoneToday");
async function runAll(env, origin, force) {
  if (!force) {
    const doneKey = "daydone:" + bjDateKey(Date.now());
    if (env.KV) {
      const done = await env.KV.get(doneKey).catch(() => null);
      if (done) {
        return { at: new Date(Date.now() + 8 * 36e5).toISOString().replace("Z", " +08:00"), daydone: true, skipped: true };
      }
    }
  }
  const out = {};
  // \u8D70\u9010\u8D26\u53F7\u5206\u6D3E\uFF08\u6BCF\u4E2A\u8D26\u53F7\u4E00\u6B21\u72EC\u7ACB invocation\uFF09\uFF0C
  // \u800C\u4E0D\u662F mod.fetch() \u540C\u4E00\u6B21\u8C03\u7528\u5185\u8DD1\u5B8C\u6240\u6709\u8D26\u53F7\uFF08\u4F1A\u78B0 50 \u6B21 subrequest \u4E0A\u9650\uFF09\u3002
  const distributed = await runAllDistributed(env, origin, force);
  for (const key of ["trae", "wb"]) {
    out[key] = distributed[key] || { error: "no result" };
  }
  const result = {
    at: new Date(Date.now() + 8 * 36e5).toISOString().replace("Z", " +08:00"),
    ...out
  };
  if (!force && allDoneToday(result)) {
    result.notifySkipped = true;
    result.daydone = true;
    if (env.KV) await env.KV.put("daydone:" + bjDateKey(Date.now()), "1").catch(() => null);
  } else {
    try {
      const n = await notifyRun(env, result);
      if (n && n.errors) result.notifyError = n.errors;
      else if (n && n.skipped) result.notifySkipped = true;
    } catch (err) {
      result.notifyError = [String(err.message || err)];
    }
  }
  await recordNotifyStatus(env, result);
  return result;
}
__name(runAll, "runAll");
__name2(runAll, "runAll");
var HIST_LOG_PREFIX = "hist:log:";
var HIST_KEEP_DAYS = 120;
function numOr(v) {
  // \u7A7A\u767D\u4E32\u4E0D\u80FD\u5F53 0\uFF1ANumber(" ") === 0\uFF0C\u4F1A\u628A\u672A\u77E5\u4F59\u989D\u9759\u9ED8\u5F53\u6210\u96F6
  if (v === null || v === void 0) return null;
  if (typeof v === "string" && !v.trim()) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
__name(numOr, "numOr");
__name2(numOr, "numOr");
function round2(v) {
  return Math.round((Number(v) || 0) * 100) / 100;
}
__name(round2, "round2");
__name2(round2, "round2");
// 余额缓存 TTL：5 分钟。太短会让每次轮询都写 KV，把 1000 次/天的
// 写入额度烧光，进而导致签到结果写不进库、索引无法自愈。
const BAL_CACHE_TTL_MS = 3e5;
function bjDateKey(ts) {
  return new Date((ts || Date.now()) + 8 * 36e5).toISOString().slice(0, 10);
}
__name(bjDateKey, "bjDateKey");
__name2(bjDateKey, "bjDateKey");
async function platformAccounts(mod, e, rootEnv, prefix) {
  if (rootEnv && prefix) {
    try {
      const d = await selfCall(rootEnv, "", prefix + "/api/list", { method: "GET", body: null });
      if (Array.isArray(d.accounts)) return d.accounts;
    } catch {
    }
  }
  const req = new Request("https://hist.internal/api/list", {
    method: "GET",
    headers: { "X-Admin-Token": String(e.ADMIN_TOKEN || "") }
  });
  const res = await mod.fetch(req, e, { waitUntil: /* @__PURE__ */ __name2(() => {
  }, "waitUntil") });
  const data = await res.json().catch(() => ({}));
  return Array.isArray(data.accounts) ? data.accounts : [];
}
__name(platformAccounts, "platformAccounts");
__name2(platformAccounts, "platformAccounts");
async function snapshotHistory(env, nowTs) {
  const day = bjDateKey(nowTs);
  const out = { day, platforms: {} };
  if (!env.KV) return out;
  const pairs = [
    ["trae", Trae, traeEnv(env)],
    ["wb", WorkBuddy, wbEnv(env)],
  ];
  let balLive = null;
  try {
    balLive = await balancesOf(env);
  } catch {
    balLive = null;
  }
  for (const [key, mod, e] of pairs) {
    try {
      const accounts = await platformAccounts(mod, e, env, "/" + key);
      let gain = 0, bal = null, signed = 0, failures = 0, streak = 0;
      // \u6BCF\u8D26\u53F7\u7684\u5B9E\u65F6\u5269\u4F59\u4F18\u5148\u7528 balancesOf \u7684 rows.remain\uFF08\u5B57\u6BB5\u5DF2\u4FEE\u6B63\uFF09\uFF0C\u907F\u514D\u7528\u8D26\u53F7\u4E0A\u6B21\u7B7E\u5230\u65F6\u7684\u65E7\u503C
      const liveRows = balLive && balLive.platforms && balLive.platforms[key] ? (balLive.platforms[key].rows || []) : [];
      const liveById = {};
      for (const r of liveRows) if (r && r.id) liveById[String(r.id)] = r;
      const accs = [];
      for (const a of accounts) {
        // \u53EA\u7EDF\u8BA1\u300C\u4ECA\u5929\u786E\u5B9E\u7B7E\u5230\u8FC7\u300D\u7684\u8D26\u53F7\uFF1AlastCredit \u662F\u4E0A\u4E00\u6B21\u7B7E\u5230\u7684\u5FEB\u7167\u503C\uFF0C
        // \u4E0D\u52A0\u65E5\u671F\u9650\u5B9A\u4F1A\u628A\u6628\u5929\u7684 +100 \u53CD\u590D\u6EDA\u8FDB\u4ECA\u5929\u7684 gain\u3002
        const signedToday = a.signedToday === true || a.lastOkDate === day;
        const g = signedToday ? numOr(a.lastCredit) : null;
        if (g !== null) gain += g;
        const live = liveById[String(a.id || "")];
        const b = live && typeof live.remain === "number" ? live.remain
          : key === "trae" ? numOr(a.credits) : a.total !== void 0 ? numOr(a.total) : numOr(a.totalCredit);
        if (b !== null) bal = (bal === null ? 0 : bal) + b;
        accs.push({ id: String(a.id || ""), label: String(a.label || a.id || ""), bal: b === null ? null : round2(b) });
        if (a.signedToday === true || a.lastOkDate === day) signed++;
        const st = numOr(a.streak);
        if (st !== null && st > streak) streak = st;
        if (a.lastState === "error" || a.lastState === "token_dead") failures++;
      }
      const liveTotal = balLive && balLive.platforms && balLive.platforms[key] ? numOr(balLive.platforms[key].total) : null;
      if (liveTotal !== null) bal = liveTotal;
      const entry = {
        d: day,
        gain: round2(gain),
        bal: bal === null ? null : round2(bal),
        accs,
        n: accounts.length,
        s: signed,
        f: failures,
        k: streak
      };
      const logKey = HIST_LOG_PREFIX + key;
      let log = [];
      const raw = await env.KV.get(logKey);
      if (raw) {
        try {
          log = JSON.parse(raw) || [];
        } catch {
          log = [];
        }
      }
      if (!Array.isArray(log)) log = [];
      const at = log.findIndex((x) => x && x.d === day);
      if (at >= 0) {
        const prev = log[at] || {};
        entry.gain = round2(Math.max(numOr(prev.gain) || 0, entry.gain));
        entry.s = Math.max(numOr(prev.s) || 0, entry.s);
        entry.k = Math.max(numOr(prev.k) || 0, entry.k);
        // \u7C7B\u578B\u5FC5\u987B\u4E25\u683C\u68C0\u67E5\uFF1A\u53EA\u770B\u201C\u771F\u503C + length\u201D\u4F1A\u8BA9\u5B57\u7B26\u4E32 "\u200B" \u7C7B\u810F\u503C\u88AB\u5F53\u6210\u6570\u7EC4\u7EE7\u627F\u4E0B\u6765\uFF0C
        // \u800C\u4E14\u4E00\u65E6\u8FDB\u5165 KV \u5C31\u6C38\u8FDC\u6D17\u4E0D\u6389\uFF08\u540C\u5929\u91CD\u590D\u5FEB\u7167\u4F1A\u4E00\u76F4\u628A\u5B83\u642C\u56DE\u6765\uFF09\u3002
        if (entry.bal === null && typeof prev.bal === "number" && Number.isFinite(prev.bal)) entry.bal = prev.bal;
        // \u7EE7\u627F\u540C\u4E00\u5929\u66F4\u65E9\u7684 accs \u65F6\u5FC5\u987B\u6309\u5F53\u524D\u8D26\u53F7\u88C1\u526A\uFF1A
        // \u5426\u5219\u5220\u5149\u8D26\u53F7\u540E\u5FEB\u7167\u4F1A\u628A\u542B\u5DF2\u5220\u8D26\u53F7\u7684\u65E7 accs \u642C\u56DE\u6765\uFF0C
        // \u8D8B\u52BF\u56FE\u5C31\u4F1A\u7ED9\u5DF2\u5220\u8D26\u53F7\u7EED\u547D\u5230 120 \u5929\u3002
        if (!entry.accs.length && Array.isArray(prev.accs) && prev.accs.length) {
          const curIds = new Set(accounts.map((x) => String((x && x.id) || "")));
          entry.accs = prev.accs.filter((x) => x && curIds.has(String(x.id || "")));
        }
        log[at] = entry;
      } else {
        log.push(entry);
      }
      log.sort((a, b) => String(a && a.d).localeCompare(String(b && b.d)));
      if (log.length > HIST_KEEP_DAYS) log = log.slice(log.length - HIST_KEEP_DAYS);
      await env.KV.put(logKey, JSON.stringify(log));
      out.platforms[key] = entry;
    } catch (err) {
      out.platforms[key] = { error: String(err && err.message || err) };
    }
  }
  return out;
}
__name(snapshotHistory, "snapshotHistory");
__name2(snapshotHistory, "snapshotHistory");
async function recordNotifyStatus(env, result) {
  if (!env.KV) return;
  const status = {
    at: result && result.at ? result.at : bjDateKey(Date.now()),
    ts: Date.now(),
    ok: !(result && result.notifyError) && !(result && result.notifySkipped),
    skipped: !!(result && result.notifySkipped),
    errors: result && result.notifyError ? result.notifyError : null
  };
  try {
    await env.KV.put("notify:last", JSON.stringify(status));
  } catch {
  }
}
__name(recordNotifyStatus, "recordNotifyStatus");
__name2(recordNotifyStatus, "recordNotifyStatus");
// 逐账号探测余额：先取列表，再对每个 id 发一次独立调用，
// 避免单次 invocation 遍历全部账号时撞上 50 次 subrequest 上限。
async function probeAll(env, prefix, mod, e) {
  const accounts = await platformAccounts(mod, e, env, prefix);
  if (!accounts.length) return [];
  const settled = await Promise.all(
    accounts.map(async (m) => {
      const id = String((m && m.id) || "");
      if (!id) return null;
      try {
        const d = await selfCall(env, "", prefix + "/api/probe?id=" + encodeURIComponent(id), { method: "GET", body: null });
        const row = Array.isArray(d.accounts) && d.accounts.length ? d.accounts[0] : null;
        return row || { id, label: (m && m.label) || id };
      } catch (err) {
        return { id, label: (m && m.label) || id, error: String((err && err.message) || err) };
      }
    })
  );
  return settled.filter(Boolean);
}
__name(probeAll, "probeAll");
__name2(probeAll, "probeAll");
async function probePlatform(mod, e, rootEnv, prefix) {
  if (rootEnv && prefix) {
    try {
      const d = await selfCall(rootEnv, "", prefix + "/api/probe", { method: "GET", body: null });
      if (Array.isArray(d.accounts)) return d.accounts;
    } catch {
    }
  }
  const req = new Request("https://bal.internal/api/probe", {
    headers: { "X-Admin-Token": String(e.ADMIN_TOKEN || "") }
  });
  const res = await mod.fetch(req, e, { waitUntil: /* @__PURE__ */ __name2(() => {
  }, "waitUntil") });
  const data = await res.json().catch(() => ({}));
  return Array.isArray(data.accounts) ? data.accounts : [];
}
__name(probePlatform, "probePlatform");
__name2(probePlatform, "probePlatform");
function daysFromSec(sec) {
  const n = numOr(sec);
  if (!n) return null;
  const ms = n > 1e12 ? n : n * 1e3;
  const now = Date.now();
  // \u5269\u4F59\u65F6\u95F4\u5FC5\u987B\u662F\u771F\u5B9E\u503C\uFF1A\u65E2\u4E0D\u80FD ceil \u4E5F\u4E0D\u80FD floor\u3002
  // \u539F\u6765\u7528 Math.ceil((ms-now)/864e5)\uFF0C14.37 \u5929\u4F1A\u88AB\u8BF4\u6210\u300C\u5269 15 \u5929\u300D\uFF0C
  // \u7528\u6237\u7167\u7740 15 \u5929\u53BB\u5B89\u6392\uFF0C\u7ED3\u679C\u7B2C 15 \u5929\u4E00\u65E9\u79EF\u5206\u5C31\u6CA1\u4E86\u3002
  // \u8FD9\u91CC\u6539\u4E3A\u4FDD\u7559 2 \u4F4D\u5C0F\u6570\u7684\u5929\u6570\uFF08\u4EC3\u503C\uFF09\uFF0C\u5C55\u793A\u5C42\u518D\u7528 fmtLeft \u62C6\u6210\u5929/\u5C0F\u65F6/\u5206\u3002
  // \u5DF2\u8FC7\u671F\u7EDF\u4E00\u8FD4\u56DE\u8D1F\u6570\uFF0C\u5C55\u793A\u5C42\u624D\u80FD\u533A\u5206\u300C\u5DF2\u8FC7\u671F\u300D\u4E0E\u300C\u4ECA\u5929\u5230\u671F\u300D\u3002
  return Math.round((ms - now) / 864e5 * 100) / 100;
}
// \u628A\u5269\u4F59\u5929\u6570\uFF08\u5C0F\u6570\uFF09\u8F6C\u6210\u771F\u5B9E\u53EF\u8BFB\u6587\u6848\uFF1A
//   >365  \u2192 \u957F\u671F
//   >=1   \u2192 N \u5929 M \u5C0F\u65F6\uFF08\u4E0D\u8DB3 1 \u5C0F\u65F6\u5C31\u53EA\u5199\u5929\uFF09
//   <1    \u2192 N \u5C0F\u65F6 M \u5206\uFF0C\u4E0D\u8DB3 1 \u5C0F\u65F6\u5199 M \u5206\uFF0C\u4E0D\u8DB3 1 \u5206\u5199\u300C\u5373\u5C06\u5230\u671F\u300D
//   <=0   \u2192 \u5DF2\u8FC7\u671F
function fmtLeft(days) {
  if (typeof days !== "number" || !isFinite(days)) return "";
  if (days <= 0) {
    const over = -days;
    if (over < 1) return "\u5DF2\u8FC7\u671F";
    return "\u5DF2\u8FC7\u671F";
  }
  if (days > 365) return "\u957F\u671F";
  const totalMin = Math.floor(days * 1440);
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if (d >= 1) return h ? d + " \u5929 " + h + " \u5C0F\u65F6" : d + " \u5929";
  if (h >= 1) return m ? h + " \u5C0F\u65F6 " + m + " \u5206" : h + " \u5C0F\u65F6";
  if (m >= 1) return m + " \u5206\u949F";
  return "\u5373\u5C06\u5230\u671F";
}
__name(fmtLeft, "fmtLeft");
__name2(fmtLeft, "fmtLeft");
__name(daysFromSec, "daysFromSec");
__name2(daysFromSec, "daysFromSec");
function daysFromStr(s) {
  const t = String(s || "").trim();
  if (!t) return null;
  const m = t.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/);
  const ms = m ? Date.parse(m[1] + "-" + m[2] + "-" + m[3] + "T" + m[4] + ":" + m[5] + ":" + (m[6] || "00") + "+08:00") : Date.parse(t);
  if (!ms || Number.isNaN(ms)) return null;
  // \u540C daysFromSec\uFF1A\u4E0D\u80FD ceil \u6210\u6574\u5929\uFF0C\u5426\u5219\u53C8\u4F1A\u591A\u62A5\u4E00\u5929
  return Math.round((ms - Date.now()) / 864e5 * 100) / 100;
}
__name(daysFromStr, "daysFromStr");
__name2(daysFromStr, "daysFromStr");
function groupPacks(packs) {
  const map = {};
  for (const p of packs) {
    const k = String(p.name || "");
    // \u540C\u540D\u5305\u5FC5\u987B\u6309\u300C\u540C\u4E00\u5230\u671F\u65E5\u300D\u624D\u80FD\u5408\u5E76\uFF1A
    // \u540C\u540D\u4E0D\u540C\u671F\u7684\u5305\u5408\u5E76\u540E\u53D6\u6700\u65E9\u5230\u671F\uFF0C\u4F1A\u628A\u540E\u671F\u90A3\u6279\u4F59\u989D
    // \u8BF4\u6210\u300C\u51E0\u5929\u540E\u5230\u671F\u300D\uFF0C\u4F59\u989D\u672C\u6765\u8FD8\u80FD\u7528\u4E00\u4E2A\u6708\u3002
    const key = k + "@" + (p.exp || 0);
    if (!map[key]) map[key] = { name: k, left: 0, exp: p.exp || null, days: p.days === void 0 ? null : p.days, n: 0 };
    map[key].left = Math.round((map[key].left + (Number(p.left) || 0)) * 100) / 100;
    map[key].n++;
    if (p.exp && (!map[key].exp || p.exp < map[key].exp)) {
      map[key].exp = p.exp;
      map[key].days = p.days;
    }
  }
  return Object.keys(map).map((k) => map[k]).sort((a, b) => (a.exp || 0) - (b.exp || 0));
}
__name(groupPacks, "groupPacks");
__name2(groupPacks, "groupPacks");
async function balancesOf(env) {
  const out = { at: Date.now(), platforms: {} };
  await Promise.all([
    (async () => {
  try {
    let total = 0;
    const rows = [];
    for (const a of await probeAll(env, "/trae", Trae, traeEnv(env))) {
      const en = a.entitle || {};
      const us = en.usage_summary || {};
      let remain = numOr(en.total_balance);
      if (remain === null) {
        const t = numOr(us.total_amount), u = numOr(us.consumed_amount);
        if (t !== null) remain = Math.max(t - (u || 0), 0);
      }
      let nearest = null;
      const packs = [];
      for (const p of en.user_entitlement_pack_list || []) {
        const q = p && p.entitlement_base_info && p.entitlement_base_info.quota;
        const limit = numOr(q && q.credits_limit) || 0;
        const used = numOr(p && p.usage && p.usage.credits_amount) || 0;
        const exp = numOr(p && p.expire_time) || numOr(p && p.entitlement_base_info && p.entitlement_base_info.end_time) || 0;
        if (limit <= 0) continue;
        packs.push({
          name: String(p.display_desc || p.entitlement_base_info && p.entitlement_base_info.product_extra && "" || ""),
          left: round2(Math.max(limit - used, 0)),
          limit,
          exp,
          days: exp ? daysFromSec(exp) : null
        });
        if (limit - used > 0 && exp > 0 && (!nearest || exp < nearest.exp)) nearest = { exp, left: round2(limit - used), name: String(p.display_desc || "") };
      }
      packs.sort((a2, b) => (a2.exp || 0) - (b.exp || 0));
      // \u540C\u6837\u53EA\u770B\u6709\u4F59\u989D\u3001\u4E14\u4E00\u5E74\u5185\u4F1A\u5230\u671F\u7684\u5305\uFF1B\u8D85\u957F\u6709\u6548\u671F\u7684\u5305\u4E0D\u80FD\u5145\u5F53\u4E3B\u663E\u793A\u3002
      let lastExp = 0;
      let longTerm = 0;
      const near = Date.now() + 365 * 864e5;
      for (const p of packs) {
        if (!((Number(p.left) || 0) > 0)) continue;
        if (p.exp && p.exp <= near) { if (p.exp > lastExp) lastExp = p.exp; }
        else longTerm += Number(p.left) || 0;
      }
      if (remain !== null) total += remain;
      rows.push({
        id: String(a.id || ""),
        label: a.label || a.id,
        remain,
        // \u4E3B\u663E\u793A\u53D6\u6700\u65E9\u4E00\u6279\uFF08\u771F\u6B63\u5F00\u59CB\u6389\u79EF\u5206\u7684\u65F6\u95F4\uFF09\uFF0C\u4E0E WorkBuddy \u4FA7\u4E00\u81F4
        expireAt: nearest ? nearest.exp * 1e3 : null,
        days: nearest ? daysFromSec(nearest.exp) : null,
        lastExpireAt: lastExp ? lastExp * 1e3 : null,
        lastDays: lastExp ? daysFromSec(lastExp) : null,
        longTerm: longTerm > 0 ? Math.round(longTerm * 100) / 100 : null,
        note: nearest ? nearest.name + " " + nearest.left : "",
        packs: groupPacks(packs.filter((p) => (Number(p.left) || 0) > 0)),
        err: a.error || null
      });
    }
    out.platforms.trae = { unit: "\u79EF\u5206", total: rows.length ? round2(total) : null, rows };
  } catch (e) {
    out.platforms.trae = { error: String(e && e.message || e) };
  }
    })(),
    (async () => {
  try {
    let total = 0;
    const rows = [];
    const pkBase = { PageNumber: 1, PageSize: 50, Status: [0, 3], OnlyValidPeriod: true, IsDisplayTotalInfo: true, OrderBy: "endTime", SortBy: "asc" };
    for (const a of await probeAll(env, "/wb", WorkBuddy, wbEnv(env))) {
      const calls = a.calls || {};
      const act = (calls["/v2/billing/meter/checkin-activity-status"] || {}).data || {};
      const sum = (calls["/billing/meter/get-user-resource-summary"] || {}).data || {};
      let remain = numOr(sum.TotalCredits);
      const packs = [];
      // \u300C\u5269\u4F59 N \u5929\u300D\u5FC5\u987B\u6309\u300C\u771F\u6B63\u8FD8\u6709\u4F59\u989D\u7684\u5305\u300D\u91CC\u6700\u65E9\u5230\u671F\u7684\u90A3\u4E2A\u7B97\uFF1A
      // \u4E0D\u80FD\u62FF\u540C\u4E00 PackageCode \u7684\u6700\u65E9\u65E5\u671F\uFF08\u90A3\u4E2A\u5305\u5F88\u53EF\u80FD\u5DF2\u7ECF\u7528\u5149\uFF09\uFF0C
      // \u5426\u5219\u4F1A\u628A\u4E00\u4E2A\u6708\u540E\u624D\u5230\u671F\u7684\u4F59\u989D\u62A5\u6210\u300C\u5269 1 \u5929\u300D\u3002
      // \u6BCF\u4E2A\u5305\u7684\u5269\u4F59\u7528 CycleCapacityRemainPrecise\uFF08\u9AD8\u7CBE\u5EA6\uFF09\uFF0C\u6CA1\u6709\u624D\u9000\u56DE CapacityRemain\u3002
      const seenPack = {};
      for (const key of ["/billing/meter/get-user-resource-free-packages", "/billing/meter/get-user-resource-paid-packages"]) {
        const accs = ((calls[key] || {}).data || {}).Accounts || [];
        for (const p of accs) {
          const code = String(p.PackageCode || "");
          const nm = String(p.PackageName || p.PackageCode || "\u79EF\u5206\u5305");
          const exp = numOr(p.DeductionEndTime);
          const precise = p.CycleCapacityRemainPrecise !== void 0 && p.CycleCapacityRemainPrecise !== "" ? numOr(p.CycleCapacityRemainPrecise) : null;
          const left = precise !== null ? precise : (numOr(p.CycleCapacityRemain) !== null ? numOr(p.CycleCapacityRemain) : numOr(p.CapacityRemain) || 0);
          // \u540C\u4E00\u4E2A\u5305\u4F1A\u5728 free/paid \u4E24\u4E2A\u63A5\u53E3\u91CC\u5404\u51FA\u73B0\u4E00\u6B21\uFF0C\u6309\u8D44\u6E90\u6807\u8BC6\u53BB\u91CD
          const rid = String(p.ResourceId || "") + "|" + code + "|" + String(exp || 0) + "|" + String(p.AccountId || "");
          if (seenPack[rid]) continue;
          seenPack[rid] = 1;
          packs.push({ name: nm, left: Math.round((left || 0) * 100) / 100, exp: exp || null, days: exp ? daysFromSec(exp) : null });
        }
      }
      packs.sort((x, y) => (x.exp || 0) - (y.exp || 0));
      const livePacks = packs.filter((p) => (Number(p.left) || 0) > 0);
      let nearest = null;
      let lastExp = null;
      let longTerm = 0;
      for (const p of livePacks) if (p.exp && (!nearest || p.exp < nearest.exp)) nearest = p;
      // \u300C\u79EF\u5206\u6709\u6548\u671F\u81F3\u300D\u53D6\u4E00\u5E74\u5185\u771F\u6B63\u4F1A\u5230\u671F\u7684\u6700\u540E\u4E00\u6279\uFF1B
      // \u4F53\u9A8C\u7248 / Free Plan \u90A3\u7C7B 3000 \u5929\u7684\u5305\u6709\u4F59\u989D\u4E5F\u4E0D\u80FD\u5F53\u4E3B\u663E\u793A\uFF0C\u5426\u5219\u6EE1\u5C4F 2035 \u5E74\u3002
      const near = Date.now() + 365 * 864e5;
      for (const p of livePacks) if (p.exp && p.exp <= near && (!lastExp || p.exp > lastExp)) lastExp = p.exp;
      for (const p of livePacks) if (!p.exp || p.exp > near) longTerm += Number(p.left) || 0;
      if (remain !== null) total += remain;
      // \u6CA1\u4F59\u989D\u5C31\u6CA1\u6709\u300C\u5269\u4F59\u65F6\u95F4\u300D\u53EF\u8A00\uFF1A\u4E0D\u80FD\u62FF\u7B7E\u5230\u6D3B\u52A8\u7684 end_time \u5192\u5145\u79EF\u5206\u5230\u671F\u65E5\uFF0C
      // \u5426\u5219\u4F1A\u51FA\u73B0\u300C0 \u79EF\u5206 \u5269 21 \u5929\u300D\u8FD9\u79CD\u81EA\u76F8\u77DB\u76FE\u7684\u884C\u3002
      const noBal = remain !== null && remain <= 0;
      // \u4E3B\u663E\u793A = \u6700\u65E9\u4E00\u6279\u8FD8\u6709\u4F59\u989D\u7684\u5305\u5230\u671F\uFF08\u771F\u6B63\u5F00\u59CB\u6389\u79EF\u5206\u7684\u65F6\u95F4\uFF09\u3002
      // \u540C\u65F6\u7ED9 lastExpireAt\uFF08\u4E00\u5E74\u5185\u6700\u665A\uFF09\u4E0E longTerm\uFF08\u8D85\u4E00\u5E74 / \u957F\u671F\uFF09\uFF0C\u60AC\u6D6E\u91CC\u4E09\u4E2A\u6570\u5B57\u90FD\u8981\u80FD\u5BF9\u4E0A\uFF0C
      // \u5426\u5219\u7528\u6237\u53EA\u770B\u5230\u4E00\u4E2A\u300C\u5269 31 \u5929\u300D\uFF0C\u4F1A\u4EE5\u4E3A 22 \u5929\u540E\u90A3 30 \u5206\u4E5F\u80FD\u7528\u3002
      rows.push({
        id: String(a.id || ""),
        label: a.label || a.id,
        remain: remain === null ? null : Math.round(remain * 100) / 100,
        expireAt: noBal ? null : nearest ? nearest.exp : act.end_time || null,
        days: noBal ? null : nearest ? nearest.days : daysFromStr(act.end_time),
        lastExpireAt: noBal ? null : lastExp || null,
        lastDays: noBal ? null : lastExp ? daysFromSec(lastExp) : null,
        longTerm: noBal ? null : Math.round(longTerm * 100) / 100,
        note: noBal ? "\u65E0\u53EF\u7528\u79EF\u5206" : nearest ? nearest.name : String(act.activity_name || ""),
        packs: groupPacks(livePacks),
        err: a.error || null
      });
    }
    out.platforms.wb = { unit: "\u79EF\u5206", total: rows.length ? round2(total) : null, rows };
  } catch (e) {
    out.platforms.wb = { error: String(e && e.message || e) };
  }
    })(),
  ]);
  return out;
}
__name(balancesOf, "balancesOf");
__name2(balancesOf, "balancesOf");
var NOTIFY_TIMEOUT = 12e3;
var QQ_OPENID_HELPER = `#!/usr/bin/env node
/**
 * \u53D6 QQ \u673A\u5668\u4EBA\u7ED9\u4F60\u7684 user_openid
 *
 * \u7528\u6CD5\uFF1A node openid-helper.mjs <AppID> <AppSecret>
 *
 * \u539F\u7406\uFF1AWebSocket \u662F\u5BA2\u6237\u7AEF\u4E3B\u52A8\u5F80\u5916\u8FDE\uFF0C\u4E0D\u9700\u8981\u57DF\u540D\u3001\u4E0D\u9700\u8981\u5907\u6848\u3002
 * \u8FDE\u4E0A\u540E\u7528 intents(1<<25) \u8BA2\u9605\u300C\u79C1\u804A / \u7FA4\u91CC @\u300D\u4E8B\u4EF6\uFF0C\u4F60\u7ED9\u673A\u5668\u4EBA\u53D1\u4E00\u6761\u6D88\u606F\uFF0C
 * \u811A\u672C\u4ECE\u4E8B\u4EF6\u91CC\u53D6\u51FA author.user_openid \u6253\u5370\u51FA\u6765\uFF0C\u7136\u540E\u81EA\u5DF1\u9000\u51FA\u3002
 *
 * \u53EA\u4F9D\u8D56 Node 18+\uFF08\u5185\u7F6E fetch \u548C WebSocket\uFF09\u3002
 */
const [appId, secret] = process.argv.slice(2);

if (!appId || !secret) {
  console.error('\u7528\u6CD5: node openid-helper.mjs <AppID> <AppSecret>');
  process.exit(1);
}

const TOKEN_URL = 'https://bots.qq.com/app/getAppAccessToken';
const API = 'https://api.sgroup.qq.com';
const INTENTS_GROUP_AND_C2C = 1 << 25;

async function main() {
  console.log('1/3 \u6362\u53D6 access_token\u2026');
  const tr = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ appId, clientSecret: secret }),
  });
  const tj = await tr.json().catch(() => ({}));
  if (!tj.access_token) {
    console.error('\u2717 \u6362\u53D6 token \u5931\u8D25\uFF1A' + JSON.stringify(tj));
    console.error('  \u68C0\u67E5 AppID / AppSecret \u662F\u5426\u6B63\u786E\u3002');
    process.exit(1);
  }

  console.log('2/3 \u83B7\u53D6 WebSocket \u7F51\u5173\u2026');
  const gr = await fetch(API + '/gateway', {
    headers: { authorization: 'QQBot ' + tj.access_token },
  });
  const gj = await gr.json().catch(() => ({}));
  if (!gj.url) {
    console.error('\u2717 \u83B7\u53D6\u7F51\u5173\u5931\u8D25\uFF1A' + JSON.stringify(gj));
    process.exit(1);
  }

  console.log('3/3 \u5DF2\u8FDE\u63A5\uFF0C\u8BF7\u73B0\u5728\u7528\u624B\u673A QQ \u7ED9\u673A\u5668\u4EBA\u53D1\u4E00\u6761\u79C1\u804A\u6D88\u606F\u2026');
  console.log('    \uFF0860 \u79D2\u5185\u6709\u6548\uFF0C\u6536\u5230\u540E\u811A\u672C\u4F1A\u81EA\u5DF1\u9000\u51FA\uFF09');
  console.log('');

  const ws = new WebSocket(gj.url);
  let seq = null;
  let heartbeat = null;
  const timer = setTimeout(() => {
    console.error('\u2717 \u8D85\u65F6\uFF1A60 \u79D2\u5185\u6CA1\u6536\u5230\u6D88\u606F\u3002');
    console.error('  \u786E\u8BA4\u673A\u5668\u4EBA\u5DF2\u5F00\u901A\u300C\u79C1\u804A\u6D88\u606F\u300D\u6743\u9650\uFF0C\u5E76\u4E14\u662F\u76F4\u63A5\u79C1\u804A\u5B83\u3002');
    cleanup(1);
  }, 60000);

  function cleanup(code) {
    clearTimeout(timer);
    if (heartbeat) clearInterval(heartbeat);
    try { ws.close(); } catch (e) {}
    setTimeout(() => process.exit(code), 80);
  }

  ws.onopen = () => console.log('   \u8FDE\u63A5\u5DF2\u5EFA\u7ACB\uFF0C\u7B49\u5F85\u9274\u6743\u2026');

  ws.onmessage = (ev) => {
    let p2;
    try { p2 = JSON.parse(ev.data); } catch (e) { return; }
    if (p2.s) seq = p2.s;

    if (p2.op === 10) {
      ws.send(JSON.stringify({
        op: 2,
        d: {
          token: 'QQBot ' + tj.access_token,
          intents: INTENTS_GROUP_AND_C2C,
          shard: [0, 1],
          properties: { $os: 'linux', $browser: 'node', $device: 'node' },
        },
      }));
      heartbeat = setInterval(() => {
        try { ws.send(JSON.stringify({ op: 1, d: seq })); } catch (e) {}
      }, 40000);
      return;
    }

    if (p2.op === 9) {
      console.error('\u2717 \u9274\u6743\u5931\u8D25\uFF1Aintents \u6CA1\u6743\u9650\u3002\u53BB q.qq.com \u786E\u8BA4\u673A\u5668\u4EBA\u5F00\u901A\u4E86\u300C\u79C1\u804A\u6D88\u606F\u300D\u4E8B\u4EF6\u3002');
      cleanup(1);
      return;
    }

    if (p2.op !== 0 || !p2.t) return;

    if (p2.t === 'READY') {
      console.log('   \u9274\u6743\u901A\u8FC7\uFF0C\u6B63\u5728\u7B49\u4F60\u53D1\u6D88\u606F\u2026');
      return;
    }

    const d = p2.d || {};
    const author = d.author || {};
    const oid = author.user_openid || author.member_openid || d.user_openid || '';
    if (oid) {
      console.log('');
      console.log('==============================================');
      console.log('\u2705 \u62FF\u5230\u4E86 OpenID\uFF1A');
      console.log('');
      console.log('   ' + oid);
      console.log('');
      console.log('\u4E8B\u4EF6\u7C7B\u578B: ' + p2.t);
      console.log('==============================================');
      console.log('');
      console.log('\u628A\u4E0A\u9762\u8FD9\u4E32\u586B\u8FDB\u7B7E\u5230\u63A7\u5236\u53F0 \u2192 \u901A\u77E5 \u2192 QQ \u673A\u5668\u4EBA\u7684\u300COpenID\u300D\uFF0C\u4FDD\u5B58\u5373\u53EF\u3002');
      cleanup(0);
      return;
    }

    console.log('   \u6536\u5230\u4E8B\u4EF6 ' + p2.t + '\uFF0C\u4E0D\u662F\u6D88\u606F\u4E8B\u4EF6\uFF0C\u7EE7\u7EED\u7B49\u2026');
  };

  ws.onerror = () => console.error('   \u8FDE\u63A5\u5F02\u5E38\uFF0C\u7EE7\u7EED\u7B49\u5F85\u2026');
}

main().catch((e) => {
  console.error('\u2717 ' + (e && e.message ? e.message : e));
  process.exit(1);
});
`;
var NOTIFY_KEY = "config";
function envNotifyDefaults(env) {
  const s = /* @__PURE__ */ __name2((k) => String(env?.[k] || "").trim(), "s");
  const cfg = {};
  if (s("TG_BOT_TOKEN") || s("TG_CHAT_ID")) {
    cfg.telegram = { enabled: true, token: s("TG_BOT_TOKEN"), chatId: s("TG_CHAT_ID") };
  }
  if (s("QQ_APP_ID") || s("QQ_OPENID")) {
    cfg.qq = {
      enabled: true,
      appId: s("QQ_APP_ID"),
      secret: s("QQ_APP_SECRET"),
      openid: s("QQ_OPENID"),
      sandbox: /^(1|true|yes)$/i.test(s("QQ_SANDBOX"))
    };
  }
  return cfg;
}
__name(envNotifyDefaults, "envNotifyDefaults");
__name2(envNotifyDefaults, "envNotifyDefaults");
function nvB64(buf) {
  const b = new Uint8Array(buf);
  let out = "";
  for (let i = 0; i < b.length; i++) out += String.fromCharCode(b[i]);
  return btoa(out);
}
__name(nvB64, "nvB64");
__name2(nvB64, "nvB64");
function nvUnb64(str) {
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
__name(nvUnb64, "nvUnb64");
__name2(nvUnb64, "nvUnb64");
async function nvKey(env, salt) {
  const raw = String(env.MASTER_KEY || "").trim();
  if (!raw) throw new Error("\u7F3A\u5C11 MASTER_KEY");
  const master = nvUnb64(raw);
  if (master.length !== 32) throw new Error("MASTER_KEY \u5FC5\u987B\u662F 32 \u5B57\u8282");
  const base = await crypto.subtle.importKey("raw", master, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt, info: new TextEncoder().encode("notify/v1/config") },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}
__name(nvKey, "nvKey");
__name2(nvKey, "nvKey");
async function nvSeal(env, obj) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await nvKey(env, salt);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(obj)));
  return JSON.stringify({ v: 1, s: nvB64(salt), i: nvB64(iv), d: nvB64(ct) });
}
__name(nvSeal, "nvSeal");
__name2(nvSeal, "nvSeal");
async function nvOpen(env, text) {
  const box = JSON.parse(text);
  const key = await nvKey(env, nvUnb64(box.s));
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: nvUnb64(box.i) }, key, nvUnb64(box.d));
  return JSON.parse(new TextDecoder().decode(pt));
}
__name(nvOpen, "nvOpen");
__name2(nvOpen, "nvOpen");
async function loadNotifyConfig(env) {
  try {
    const raw = await kvFor(env, "notify:").get(NOTIFY_KEY);
    if (raw) return await nvOpen(env, raw);
  } catch {
  }
  return envNotifyDefaults(env);
}
__name(loadNotifyConfig, "loadNotifyConfig");
__name2(loadNotifyConfig, "loadNotifyConfig");
async function saveNotifyConfig(env, cfg) {
  await kvFor(env, "notify:").put(NOTIFY_KEY, await nvSeal(env, cfg));
}
__name(saveNotifyConfig, "saveNotifyConfig");
__name2(saveNotifyConfig, "saveNotifyConfig");
async function notifyChannels(env) {
  const cfg = await loadNotifyConfig(env);
  const ch = {};
  const str = /* @__PURE__ */ __name2((v) => String(v || "").trim(), "str");
  const t = cfg.telegram || {};
  if (t.enabled !== false && str(t.token) && str(t.chatId)) {
    ch.telegram = { token: str(t.token), chatId: str(t.chatId) };
  }
  const q = cfg.qq || {};
  if (q.enabled !== false && str(q.appId) && str(q.secret) && str(q.openid)) {
    ch.qq = {
      appId: str(q.appId),
      secret: str(q.secret),
      openid: str(q.openid),
      sandbox: !!q.sandbox
    };
  }
  return ch;
}
__name(notifyChannels, "notifyChannels");
__name2(notifyChannels, "notifyChannels");
async function notifyConfigForUi(env) {
  const cfg = await loadNotifyConfig(env);
  const mask = /* @__PURE__ */ __name2((v) => v ? "\u5DF2\u914D\u7F6E \xB7" + String(v).slice(-4) : "", "mask");
  const t = cfg.telegram || {};
  const q = cfg.qq || {};
  return {
    // 鏄庢枃瀛楁锛氳繖涓帴鍙ｈ admin token 鎵嶈兘璋冿紝鏂逛究鐢ㄦ埛涓嬫鎵撳紑鏍稿/淇敼
    telegram: { enabled: t.enabled !== false, token: mask(t.token), chatId: t.chatId || "", tokenSet: !!t.token },
    qq: {
      enabled: q.enabled !== false,
      appId: q.appId || "",
      secret: mask(q.secret),
      secretSet: !!q.secret,
      openid: q.openid || "",
      sandbox: !!q.sandbox
    },
    fromEnv: !await kvFor(env, "notify:").get(NOTIFY_KEY)
  };
}
__name(notifyConfigForUi, "notifyConfigForUi");
__name2(notifyConfigForUi, "notifyConfigForUi");
async function notifyFetch(url, { method = "POST", headers = {}, body, timeout = NOTIFY_TIMEOUT } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const r = await fetch(url, {
      method,
      headers: { accept: "application/json", ...headers },
      body: body === void 0 ? void 0 : JSON.stringify(body),
      signal: ctrl.signal
    });
    const text = await r.text();
    let json2 = {};
    try {
      json2 = text ? JSON.parse(text) : {};
    } catch {
      json2 = {};
    }
    return { status: r.status, json: json2, text };
  } finally {
    clearTimeout(timer);
  }
}
__name(notifyFetch, "notifyFetch");
__name2(notifyFetch, "notifyFetch");
async function sendTelegram(cfg, text) {
  const r = await notifyFetch("https://api.telegram.org/bot" + cfg.token + "/sendMessage", {
    headers: { "content-type": "application/json" },
    body: { chat_id: cfg.chatId, text, disable_web_page_preview: true }
  });
  if (r.status >= 400 || r.json.ok === false) {
    throw new Error("Telegram HTTP " + r.status + "\uFF1A" + (r.json.description || r.text.slice(0, 120)));
  }
}
__name(sendTelegram, "sendTelegram");
__name2(sendTelegram, "sendTelegram");
var qqToken = null;
async function qqAccessToken(cfg) {
  if (qqToken && qqToken.appId === cfg.appId && qqToken.exp > Date.now()) return qqToken.token;
  const r = await notifyFetch("https://bots.qq.com/app/getAppAccessToken", {
    headers: { "content-type": "application/json" },
    body: { appId: cfg.appId, clientSecret: cfg.secret }
  });
  const token = r.json.access_token || r.json.accessToken;
  if (r.status >= 400 || !token) {
    throw new Error("QQ \u6362 access_token \u5931\u8D25 HTTP " + r.status + "\uFF1A" + r.text.slice(0, 140));
  }
  const ttl = Number(r.json.expires_in || r.json.expiresIn || 7200);
  qqToken = { appId: cfg.appId, token, exp: Date.now() + Math.max(60, ttl - 120) * 1e3 };
  return token;
}
__name(qqAccessToken, "qqAccessToken");
__name2(qqAccessToken, "qqAccessToken");
async function sendQQ(cfg, text) {
  const token = await qqAccessToken(cfg);
  const base = cfg.sandbox ? "https://sandbox.api.sgroup.qq.com" : "https://api.sgroup.qq.com";
  const r = await notifyFetch(base + "/v2/users/" + encodeURIComponent(cfg.openid) + "/messages", {
    headers: { "content-type": "application/json", authorization: "QQBot " + token },
    body: { content: text, msg_type: 0 }
  });
  if (r.status >= 400) {
    throw new Error("QQ \u53D1\u9001\u5931\u8D25 HTTP " + r.status + "\uFF1A" + (r.json.message || r.text.slice(0, 140)));
  }
}
__name(sendQQ, "sendQQ");
__name2(sendQQ, "sendQQ");
var PLATFORM_LABEL = { trae: "Trae", wb: "WorkBuddy" };
// Credits expiry reminder: packs with days-left <= EXPIRY_WARN_DAYS get listed
var EXPIRY_WARN_DAYS = 15;
// Collect soon-to-expire account rows from balancesOf() result.
// Returns [{ platform, label, remain, total, exp, days, unit, parts }]
//   total = sum of credits across this account's soon-expiring packs
//   exp   = earliest expiry timestamp (sec or ms, as-is)
//   parts = [{ name, left, days }] for each soon-expiring pack
function collectExpiryWarnings(balances) {
  const out = [];
  if (!balances || !balances.platforms) return out;
  for (const key of ["trae", "wb"]) {
    const plat = balances.platforms[key];
    if (!plat || !Array.isArray(plat.rows)) continue;
    const unit = plat.unit || "\u79EF\u5206";
    for (const row of plat.rows) {
      if (!row || row.err) continue;
      const packs = Array.isArray(row.packs) ? row.packs : [];
      // soon-expiring pack: has remaining credits, has days-left, and <= threshold
      let soon = packs.filter((p) => p && numOr(p.left) > 0 && numOr(p.days) !== null && p.days <= EXPIRY_WARN_DAYS);
      if (!soon.length && packs.length === 0 && numOr(row.remain) > 0 && numOr(row.days) !== null && row.days <= EXPIRY_WARN_DAYS) {
        soon = [{ name: String(row.note || "credits"), left: numOr(row.remain), days: numOr(row.days), exp: row.expireAt }];
      }
      if (!soon.length) continue;
      // sort by days-left ascending, earliest first
      soon.sort((a, b) => (numOr(a.days) ?? 9e9) - (numOr(b.days) ?? 9e9));
      const total = round2(soon.reduce((s, p) => s + (numOr(p.left) || 0), 0));
      const first = soon[0];
      out.push({
        platform: PLATFORM_LABEL[key] || key,
        label: String(row.label || "?"),
        remain: numOr(row.remain),
        total,
        days: numOr(first.days),
        exp: numOr(first.exp) !== null ? first.exp : row.expireAt,
        unit,
        parts: soon.map((p) => ({ name: String(p.name || "\u79EF\u5206\u5305"), left: round2(numOr(p.left) || 0), days: numOr(p.days) }))
      });
    }
  }
  // global sort by earliest days-left
  out.sort((a, b) => (a.days ?? 9e9) - (b.days ?? 9e9));
  return out;
}
__name(collectExpiryWarnings, "collectExpiryWarnings");
// Format a sec/ms timestamp as "M\u6708D\u65E5" in GMT+8
function fmtMd(exp) {
  let ms = numOr(exp);
  if (ms === null) return "";
  if (ms < 1e12) ms = ms * 1e3;
  const d = new Date(ms + 8 * 36e5);
  if (Number.isNaN(d.getTime())) return "";
  return d.getUTCMonth() + 1 + "\u6708" + d.getUTCDate() + "\u65E5";
}
__name(fmtMd, "fmtMd");
function tally(d) {
  const rs = Array.isArray(d?.results) ? d.results : [];
  let ok = 0, skip = 0, bad = 0;
  for (const r of rs) {
    if (r.state === "checked") ok++;
    else if (r.state === "skipped" || r.state === "already") skip++;
    else bad++;
  }
  return { ok, skip, bad, total: rs.length };
}
__name(tally, "tally");
__name2(tally, "tally");
function formatReport(result, balances) {
  const lines = [];
  const at = String(result.at || "").replace(" +08:00", "");
  lines.push("\u{1F4CB} \u7B7E\u5230\u5B8C\u6210 \xB7 " + (at ? at.slice(5, 16) : ""));
  let anyBad = false;
  for (const key of ["trae", "wb"]) {
    const d = result[key];
    const name = PLATFORM_LABEL[key];
    if (!d) continue;
    if (d.error) {
      lines.push(`${name}  \u274C ${String(d.error).slice(0, 90)}`);
      anyBad = true;
      continue;
    }
    const t = tally(d);
    if (!t.total) {
      lines.push(`${name}  \u2014 \u6CA1\u6709\u8D26\u53F7`);
      continue;
    }
    const mark = t.bad ? "\u26A0\uFE0F" : "\u2705";
    if (t.bad) anyBad = true;
    const done = t.ok + t.skip;
    const extra = [];
    if (t.ok) extra.push(`\u65B0\u7B7E ${t.ok}`);
    if (t.skip) extra.push(`\u5DF2\u7B7E ${t.skip}`);
    if (t.bad) extra.push(`\u5931\u8D25 ${t.bad}`);
    const suffix = extra.length > 1 || t.skip || t.bad ? " \xB7 " + extra.join(" \xB7 ") : "";
    lines.push(`${name}  ${mark} ${done}/${t.total}${suffix}`);
    for (const r of (d.results || []).slice(0, 6)) {
      if (r.state === "checked" && r.msg) lines.push("   \xB7 " + r.label + " " + String(r.msg).slice(0, 60));
      else if (r.state !== "checked" && r.state !== "skipped" && r.msg) {
        lines.push("   \xB7 " + r.label + " " + String(r.msg).slice(0, 60));
      }
    }
    if ((d.results || []).length > 6) lines.push("   \xB7 \u2026\u8FD8\u6709 " + (d.results.length - 6) + " \u4E2A");
  }
  if (anyBad) lines.push("", "\u9700\u8981\u5904\u7406\u7684\u90E8\u5206\u53EF\u4EE5\u6253\u5F00\u63A7\u5236\u53F0\u770B\u4E00\u773C\u3002");
  const warns = collectExpiryWarnings(balances);
  if (warns.length) {
    lines.push("", "\u23F0 \u79EF\u5206\u5230\u671F\u63D0\u9192\uFF08\u2264" + EXPIRY_WARN_DAYS + " \u5929\uFF09");
    for (const w of warns.slice(0, 12)) {
      const remain = w.remain === null ? "?" : w.remain;
      const dateStr = fmtMd(w.exp);
      // \u4E0D\u80FD\u7528\u300Cw.days + \u5929\u540E\u300D\uFF1Adays \u73B0\u5728\u662F\u5C0F\u6570\uFF0C\u76F4\u63A5\u62FC\u4F1A\u51FA\u73B0\u300C14.37 \u5929\u540E\u300D\u8FD9\u79CD\u4E0D\u53EF\u8BFB\u7684\u6587\u6848
      // 文案在发送那一刻生成，但剩余时间要从绝对到期时刻算：
      // days 是余额快照里的舍入值（2 位小数 ≈ ±7 分钟），直接拼会报错。
      const expMsNotify = (() => { const n = numOr(w.exp); return n ? (n > 1e12 ? n : n * 1e3) : 0; })();
      const leftDays = expMsNotify ? (expMsNotify - Date.now()) / 864e5 : w.days;
      const leftTxt = leftDays === null || leftDays === void 0 ? "" : fmtLeft(leftDays);
      const dayStr = !leftTxt ? "" : (leftDays <= 0 ? leftTxt : leftTxt + "\u540E");
      let line = "   \xB7 " + w.platform + " " + w.label + " \u5269\u4F59" + remain + w.unit
        + " \xB7 \u6709" + w.total + w.unit + "\u5C06\u5728" + (dateStr || "?") + "\u5230\u671F"
        + (dayStr ? "\uFF08" + dayStr + "\uFF09" : "");
      if (w.parts.length > 1) {
        line += " [" + w.parts.map((p) => p.name + " " + p.left).join("\u3001") + "]";
      }
      lines.push(line);
    }
    if (warns.length > 12) lines.push("   \xB7 \u2026\u8FD8\u6709 " + (warns.length - 12) + " \u4E2A\u8D26\u53F7\u6709\u5FEB\u5230\u671F\u79EF\u5206");
  }
  return lines.join("\n");
}
__name(formatReport, "formatReport");
__name2(formatReport, "formatReport");
async function notifyRun(env, result) {
  const ch = await notifyChannels(env);
  if (!ch.telegram && !ch.qq) return { skipped: true };
  let bal = null;
  try { bal = await balancesOf(env); } catch (e) { bal = null; }
  const text = formatReport(result, bal);
  const jobs = [];
  if (ch.telegram) jobs.push(sendTelegram(ch.telegram, text).then(() => null, (e) => "Telegram\uFF1A" + (e.message || e)));
  if (ch.qq) jobs.push(sendQQ(ch.qq, text).then(() => null, (e) => "QQ\uFF1A" + (e.message || e)));
  const errors = (await Promise.all(jobs)).filter(Boolean);
  return errors.length ? { errors } : { ok: true, channels: Object.keys(ch) };
}
__name(notifyRun, "notifyRun");
__name2(notifyRun, "notifyRun");
var BUILD = "3.0.9";
var PAGE = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>\u7B7E\u5230\u63A7\u5236\u53F0 \xB7 Trae + WorkBuddy</title>
<style>
  :root{
    --bg:#eef1f5;--glow-a:rgba(16,160,110,.11);--glow-b:rgba(56,110,220,.09);--grid:rgba(15,23,42,.035);
    --surface:#fff;--surface-2:#f6f8fa;--line:rgba(15,23,42,.09);--line-2:rgba(15,23,42,.16);
    --txt:#0c141d;--dim:#5e6a78;--pri:#0d8a61;--pri-ink:#fff;--ring:rgba(13,138,97,.16);
    --ok:#0d8a61;--ok-bg:rgba(13,138,97,.10);--warn:#9a6407;--warn-bg:rgba(190,124,15,.13);
    --bad:#bf3529;--bad-bg:rgba(191,53,41,.10);--idle:#5e6a78;--idle-bg:rgba(15,23,42,.055);
    --bar:rgba(238,241,245,.78);--sh-1:0 1px 2px rgba(15,23,42,.04),0 10px 26px -16px rgba(15,23,42,.22);
    --sh-2:0 18px 44px -22px rgba(15,23,42,.35);--r:16px;
    --mono:ui-monospace,"SF Mono",SFMono-Regular,Menlo,Consolas,monospace;
  }
  @media (prefers-color-scheme:dark){
    :root{
      --bg:#070a0e;--glow-a:rgba(45,208,126,.16);--glow-b:rgba(70,110,255,.13);--grid:rgba(255,255,255,.035);
      --surface:#101822;--surface-2:#0c131b;--line:rgba(255,255,255,.075);--line-2:rgba(255,255,255,.14);
      --txt:#e8eef5;--dim:#8b98a7;--pri:#2fd07e;--pri-ink:#04150d;--ring:rgba(47,208,126,.20);
      --ok:#3ddc97;--ok-bg:rgba(61,220,151,.13);--warn:#e6ae4a;--warn-bg:rgba(230,174,74,.13);
      --bad:#ff7d6e;--bad-bg:rgba(255,125,110,.13);--idle:#8b98a7;--idle-bg:rgba(255,255,255,.06);
      --bar:rgba(7,10,14,.72);--sh-1:0 1px 0 rgba(255,255,255,.03),0 14px 34px -22px rgba(0,0,0,.95);
      --sh-2:0 26px 60px -30px rgba(0,0,0,1);
    }
  }
  *{box-sizing:border-box}
  [hidden]{display:none!important}
  body{margin:0;background:var(--bg);color:var(--txt);-webkit-font-smoothing:antialiased;
       font:14px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif}
  body::before{content:"";position:fixed;inset:0;pointer-events:none;z-index:0;
    background:radial-gradient(58% 46% at 8% -6%,var(--glow-a),transparent 62%),
               radial-gradient(46% 42% at 96% 2%,var(--glow-b),transparent 62%)}
  body::after{content:"";position:fixed;inset:0;pointer-events:none;z-index:0;background-image:
      linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px);
    background-size:46px 46px;
    -webkit-mask-image:radial-gradient(72% 58% at 50% 0%,#000,transparent 78%);
            mask-image:radial-gradient(72% 58% at 50% 0%,#000,transparent 78%)}
  .wrap{position:relative;z-index:1;max-width:1920px;margin:0 auto;
        padding:clamp(16px,2.6vw,36px) clamp(16px,3vw,44px) 68px}

  .brand{display:flex;align-items:center;gap:13px}
  .mark{width:44px;height:44px;flex:0 0 auto;border-radius:14px;display:grid;place-items:center;
        background:linear-gradient(155deg,var(--pri),#0a6a4a);
        box-shadow:var(--sh-2),inset 0 1px 0 rgba(255,255,255,.3)}
  .mark svg{width:21px;height:21px;fill:none;stroke:#fff;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
  .eyebrow{font-family:var(--mono);font-size:10px;letter-spacing:.18em;text-transform:uppercase;color:var(--dim)}
  .eyebrow .ver{display:inline-block;margin-left:6px;padding:1px 5px;border-radius:4px;
    background:var(--idle-bg);color:var(--dim);letter-spacing:0;font-size:9.5px;text-transform:none}
  h1{font-size:clamp(19px,2.6vw,23px);margin:1px 0 0;font-weight:700;letter-spacing:-.02em;line-height:1.25}

  #loginView{min-height:min(74dvh,640px);display:grid;place-content:center;gap:26px}
  .login-card{width:min(470px,92vw);padding:26px;background:var(--surface);border:1px solid var(--line);
              border-radius:var(--r);box-shadow:var(--sh-1)}
  .lbl{display:block;font-family:var(--mono);font-size:10.5px;letter-spacing:.14em;
       text-transform:uppercase;color:var(--dim);margin-bottom:9px}
  .field{display:flex;gap:10px}
  .field input{flex:1;min-width:0}
  .tokarea{width:100%;box-sizing:border-box;min-height:112px;max-height:280px;resize:vertical;
    padding:11px 12px;margin-top:10px;border-radius:10px;border:1px solid var(--line);
    background:var(--idle-bg);color:var(--txt);font-family:var(--mono);font-size:11.5px;line-height:1.55;
    outline:none;transition:border-color .15s,box-shadow .15s}
  .tokarea:focus{border-color:var(--acc);box-shadow:0 0 0 3px color-mix(in srgb,var(--acc) 18%,transparent)}
  #wbTokStatus{white-space:pre-line;line-height:1.6}

  input{font:inherit;padding:12px 14px;border:1px solid var(--line-2);border-radius:12px;
        background:var(--surface);color:var(--txt);outline:none;transition:border-color .18s,box-shadow .18s;width:100%}
  input::placeholder{color:var(--dim)}
  input:focus{border-color:var(--pri);box-shadow:0 0 0 4px var(--ring)}
  button{font:inherit;font-weight:600;display:inline-flex;align-items:center;justify-content:center;gap:8px;
         padding:11px 18px;border-radius:12px;border:1px solid var(--line-2);background:var(--surface);color:var(--txt);
         cursor:pointer;transition:transform .12s ease,box-shadow .18s ease,border-color .18s ease,filter .18s ease}
  button:hover{border-color:var(--txt);transform:translateY(-1px);box-shadow:var(--sh-1)}
  button:active{transform:none}
  button:focus-visible{outline:2px solid var(--pri);outline-offset:2px}
  button.pri{background:var(--pri);border-color:transparent;color:var(--pri-ink);
             box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 12px 26px -14px var(--pri)}
  button.pri:hover{border-color:transparent;filter:brightness(1.06)}
  button:disabled{opacity:.55;cursor:not-allowed;transform:none;box-shadow:none}
  .row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}

  .topbar{position:sticky;top:0;z-index:4;display:flex;align-items:center;justify-content:space-between;
          gap:14px;flex-wrap:wrap;padding:12px 0 14px;margin-bottom:14px;background:var(--bar);
          backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-bottom:1px solid var(--line)}
  .chip{display:inline-flex;align-items:center;gap:8px;padding:7px 13px;border-radius:999px;border:1px solid var(--line);
        background:var(--surface);font-size:12.5px;color:var(--dim);white-space:nowrap;box-shadow:var(--sh-1)}
  .chip b{color:var(--txt);font-family:var(--mono);font-variant-numeric:tabular-nums;font-size:12px}
  .chip .dot{width:7px;height:7px;border-radius:50%;background:var(--ok);box-shadow:0 0 0 3px var(--ok-bg)}

  /* GitHub \u4ED3\u5E93\u5165\u53E3 */
  .gh{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:11px 15px;border-radius:12px;
      border:1px solid var(--line-2);background:var(--surface);color:var(--txt);font-size:13px;font-weight:600;
      text-decoration:none;white-space:nowrap;
      transition:transform .12s ease,box-shadow .18s ease,border-color .18s ease,color .18s ease}
  .gh svg{width:16px;height:16px;flex:0 0 auto;fill:currentColor}
  .gh:hover{border-color:var(--txt);transform:translateY(-1px);box-shadow:var(--sh-1)}
  .gh:active{transform:none}
  .gh:focus-visible{outline:2px solid var(--pri);outline-offset:2px}

  .tabs{display:flex;gap:4px;margin-bottom:18px;padding:4px;border:1px solid var(--line);border-radius:14px;
        background:var(--surface-2);width:fit-content;max-width:100%;overflow:auto}
  .tab{display:inline-flex;align-items:center;gap:9px;padding:10px 20px;border:0;border-radius:10px;background:transparent;
       color:var(--dim);font-size:14px;font-weight:600;white-space:nowrap;box-shadow:none}
  .tab:hover{color:var(--txt);background:var(--ok-bg);transform:none;box-shadow:none}
  .tab.on{background:var(--pri);color:var(--pri-ink);font-weight:700;box-shadow:0 6px 16px var(--ring)}
  .tab.on:hover{background:var(--pri);color:var(--pri-ink)}
  .tab b{font-family:var(--mono);font-size:11px;font-weight:600;padding:1px 7px;border-radius:999px;
         background:var(--idle-bg);color:var(--dim);font-variant-numeric:tabular-nums;transition:background .18s,color .18s}
  .tab.on b{background:rgba(0,0,0,.16);color:var(--pri-ink)}

  .grid{display:grid;gap:18px;grid-template-columns:minmax(0,1fr) clamp(400px,32vw,560px);align-items:start}
  .col{display:grid;gap:18px;min-width:0}
  .card{background:var(--surface);border:1px solid var(--line);border-radius:var(--r);padding:20px;box-shadow:var(--sh-1)}
  .card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px;flex-wrap:wrap}
  .card-head h2{margin:0;font-family:var(--mono);font-size:10.5px;letter-spacing:.16em;
                text-transform:uppercase;color:var(--dim);font-weight:600}
  .card-head .meta{font-family:var(--mono);font-size:11.5px;color:var(--dim);font-variant-numeric:tabular-nums}
  .actions{display:flex;flex-wrap:wrap;align-items:center;gap:10px}
  .actions .err{flex:1 1 100%;margin-top:2px}

  .list table{width:100%;border-collapse:separate;border-spacing:0;font-size:13.5px}
  .list td.time{white-space:nowrap;font-variant-numeric:tabular-nums;font-size:12.5px;color:var(--dim)}
  .list th{text-align:left;padding:0 10px 9px;border-bottom:1px solid var(--line);color:var(--dim);
           font-family:var(--mono);font-size:10px;letter-spacing:.12em;text-transform:uppercase;
           font-weight:600;white-space:nowrap}
  .list td{padding:11px 10px;border-bottom:1px solid var(--line);vertical-align:middle}
  .list tbody tr{transition:background .16s ease}
  .list tbody tr:hover{background:var(--surface-2)}
  .list tbody tr:last-child td{border-bottom:0}
  .list td:first-child{font-weight:600}
  /* \u5907\u6CE8\uFF1A\u540D\u5B57 + \u4E00\u652F\u5E38\u9A7B\u7684\u94C5\u7B14\uFF0C\u70B9\u54EA\u4E2A\u90FD\u80FD\u5C31\u5730\u6539\u540D */
  .list .lab-wrap{display:inline-flex;align-items:center;gap:6px;min-width:0;max-width:100%}
  /* \u5907\u6CE8\u683C\u91CC\u7684\u7248\u672C\u5C0F\u6807\u4E0D\u8BB8\u6362\u884C\uFF0C\u540D\u5B57\u592A\u957F\u5C31\u7701\u7565\uFF0C\u907F\u514D\u540C\u4E00\u5217\u6709\u7684\u6298\u884C\u6709\u7684\u4E0D\u6298 */
  .list td.labcell{white-space:nowrap}
  .list .lab{cursor:pointer;max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
             border-bottom:1px dashed transparent;transition:border-color .15s}
  .list .lab:hover{border-bottom-color:var(--dim)}
  .list .pen{width:26px;height:26px;padding:0;flex:0 0 auto;display:inline-grid;place-items:center;
             border:1px solid var(--line-2);border-radius:9px;background:var(--surface-2);
             color:var(--dim);cursor:pointer;box-shadow:none;
             transition:color .15s,border-color .15s,background .15s}
  .list .pen svg{width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:2;
                 stroke-linecap:round;stroke-linejoin:round}
  .list .pen:hover,.list .pen:focus-visible{color:var(--pri);border-color:var(--pri);background:var(--surface)}
  .list .lab-edit{font:inherit;font-weight:600;font-size:13.5px;padding:5px 9px;width:auto;min-width:130px;
                  max-width:210px;border:1px solid var(--pri);border-radius:9px;background:var(--surface);
                  color:var(--txt);box-shadow:0 0 0 3px var(--ring);outline:none}
  .list .thint{color:var(--dim);font-size:11.5px;margin:9px 2px 0;opacity:.85}
  .list .num{font-family:var(--mono);font-variant-numeric:tabular-nums;font-size:13px}
  .list .time{font-family:var(--mono);font-size:11.5px;color:var(--dim);white-space:nowrap}
  .list table button{padding:6px 12px;border-radius:10px;font-size:12.5px;box-shadow:none;white-space:nowrap}
  .list td.ops{white-space:nowrap}
  .list td.ops button{padding:5px 9px}
  .list td.ops button + button{margin-left:5px}
  .list table button:hover{color:var(--bad);border-color:var(--bad);background:var(--bad-bg)}

  /* \u7248\u672C\u5C0F\u6807 */
  .list .rgn{display:inline-block;margin-left:7px;padding:1px 7px;border-radius:7px;
       font-size:10.5px;font-weight:600;letter-spacing:.02em;vertical-align:2px;
       background:var(--idle-bg);color:var(--dim)}

  .tag{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;
       font-size:12px;font-weight:600;white-space:nowrap}
  .tag::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;flex:0 0 auto}
  .t-ok{background:var(--ok-bg);color:var(--ok)}
  .t-warn{background:var(--warn-bg);color:var(--warn)}
  .t-bad{background:var(--bad-bg);color:var(--bad)}
  /* \u88AB\u5C01\u7981\uFF1A\u53EA\u7559\u5907\u6CE8\u6E05\u6670\uFF0C\u5176\u4F59\u5168\u90E8\u6BDB\u73BB\u7483\u6A21\u7CCA\uFF0C\u5E76\u76D6\u4E00\u679A\u7EA2\u7AE0 */
  .list tbody tr.ban{position:relative}
  .list tbody tr.ban td:not(.labcell):not(.ops):not(.gain){filter:blur(4.2px) saturate(.55);opacity:.4;user-select:none}
  /* \u9650\u6D41/\u8017\u5C3D\uFF1A\u6570\u5B57\u5217\u6A21\u7CCA\uFF0C\u4F46\u72B6\u6001\u683C\u4E0E\u64CD\u4F5C\u5217\u4FDD\u6301\u6E05\u6670\uFF0C\u89E3\u9650\u7EA2\u5B57\u548C\u5220\u9664\u952E\u5FC5\u987B\u80FD\u770B\u80FD\u70B9 */
  .list tbody tr.rate{position:relative}
  .list tbody tr.rate td:not(.labcell):not(.st):not(.ops):not(.gain){filter:blur(4.2px) saturate(.55);opacity:.4;user-select:none}
  /* \u300C\u672C\u6B21\u300D\u5217\u6C38\u8FDC\u6E05\u6670\uFF1A\u9650\u6D41/\u5C01\u7981\u4E5F\u8981\u80FD\u770B\u5230\u4ECA\u5929\u5230\u5E95\u52A0\u4E86\u591A\u5C11\u5206 */
  .list tbody tr.rate td.gain,
  .list tbody tr.ban td.gain{filter:none;opacity:1;user-select:auto}
  /* \u64CD\u4F5C\u5217\u6C38\u8FDC\u6E05\u6670\u53EF\u70B9\uFF1A\u6A21\u7CCA\u53EA\u662F\u89C6\u89C9\u906E\u853D\uFF0C\u4E0D\u80FD\u628A\u5220\u9664\u6309\u94AE\u4E5F\u4E00\u8D77\u5E9F\u6389 */
  .list tbody tr.ban td.ops,
  .list tbody tr.rate td.ops{filter:none;opacity:1;user-select:auto;position:relative;z-index:5}
  /* \u9650\u6D41\u76D6\u7AE0\u538B\u5728\u300C\u672C\u671F / \u4F59\u989D\u300D\u5217\uFF08\u672C\u5C31\u88AB\u6A21\u7CCA\uFF09\uFF0C\u4E0D\u906E\u300C\u672C\u6B21\u300D\u7684 +N */
  .banstamp.warn{border-color:var(--warn);color:var(--warn);background:var(--warn-bg);box-shadow:inset 0 0 0 1px rgba(190,124,15,.18);
    left:auto;right:86px;transform:translateY(-50%) rotate(-9deg)}
  .banstamp{position:absolute;left:52%;top:50%;z-index:4;transform:translate(-50%,-50%) rotate(-9deg);
    border:2px solid var(--bad);border-radius:8px;padding:2px 10px 1px;background:var(--bad-bg);
    color:var(--bad);font:700 14px/1.5 var(--mono);letter-spacing:.28em;text-indent:.28em;
    box-shadow:inset 0 0 0 1px rgba(191,53,41,.18);opacity:.92;pointer-events:none;white-space:nowrap}
  .washint{color:var(--bad);font-size:12.5px;margin-top:2px;font-weight:600}
  .t-idle{background:var(--idle-bg);color:var(--idle)}
  .hint{color:var(--dim);font-size:12.5px;margin-top:9px}
  code{font-family:var(--mono);font-size:11.5px;background:var(--idle-bg);color:var(--txt);padding:2px 6px;border-radius:6px}
  .empty{color:var(--dim);text-align:center;padding:26px 16px;font-size:13px}
  .err{color:var(--bad);font-size:13px;margin-top:10px;white-space:pre-wrap}

  /* \u8BBE\u5907\u901A\u884C\u8BC1 */
  .pass-input{width:100%;box-sizing:border-box;margin-top:4px;padding:9px 11px;border:1px solid var(--line-2);
    border-radius:9px;background:var(--surface-2);color:var(--txt);font-family:var(--mono);font-size:11.5px;
    line-height:1.55;resize:vertical;outline:none;transition:border-color .15s,box-shadow .15s}
  .pass-input:focus{border-color:var(--pri);box-shadow:0 0 0 3px var(--ring)}
  .pass-ok{display:flex;align-items:center;gap:8px;margin-top:4px;padding:9px 11px;border-radius:9px;
    background:var(--ok-bg);color:var(--ok);font-size:12.5px;font-family:var(--mono);word-break:break-all}
  .pass-bad{background:var(--warn-bg);color:var(--warn)}
  .pass-help{margin-top:10px;padding:11px 12px;border-radius:9px;background:var(--surface-2);border:1px solid var(--line)}
  .pass-help pre{margin:6px 0 0;font-family:var(--mono);font-size:11px;line-height:1.6;color:var(--txt);
    white-space:pre-wrap;word-break:break-all}
  .pass-steps{margin:10px 0 0;padding-left:18px;font-size:12.5px;color:var(--dim);line-height:1.7}
  .pass-steps li{margin:2px 0}

  @keyframes rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
  .card,.login-card,.topbar,.tabs{animation:rise .55s cubic-bezier(.22,.9,.28,1) both}
  .col>.card:nth-child(2){animation-delay:.06s}
  .col:nth-child(2)>.card{animation-delay:.12s}
  @media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}

  @media (max-width:1080px){
    .grid{grid-template-columns:minmax(0,1fr)}
    .topbar{position:static}
  }
  @media (max-width:640px){
    #loginView{min-height:auto;padding:36px 0}
    .topbar .gh{padding:11px 12px}
    .topbar .gh .gh-t{display:none}
    .list table,.list tbody,.list tr,.list td{display:block}
    .list thead{display:none}
    .list tbody{display:grid;gap:10px}
    .list tr{padding:12px 14px;border:1px solid var(--line);border-radius:14px;background:var(--surface-2)}
    .list td{display:flex;align-items:center;justify-content:space-between;gap:14px;
             padding:5px 0;border:0;text-align:right}
    .list td::before{content:attr(data-label);flex:0 0 auto;text-align:left;font-family:var(--mono);
             font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:var(--dim)}
    .list td:first-child{font-size:15px;padding-bottom:9px;margin-bottom:5px;border-bottom:1px solid var(--line)}
    .list td:first-child::before{display:none}
    .list td.st{flex-wrap:wrap;justify-content:flex-end}
    .list td.st>div{flex:1 1 100%;text-align:right;margin-top:4px}
    .list td:last-child{padding-top:9px}
    .tab{padding:8px 13px;font-size:13px}
  }
  /* ---------- \u901A\u77E5\u8BBE\u7F6E\u5F39\u7A97 ---------- */
  .nv-mask{position:fixed;inset:0;z-index:60;background:rgba(8,15,24,.42);
    display:flex;align-items:center;justify-content:center;padding:24px;backdrop-filter:blur(3px)}
  .nv-card{width:min(560px,100%);max-height:min(88vh,820px);display:flex;flex-direction:column;
    background:var(--surface);border:1px solid var(--line);border-radius:16px;box-shadow:var(--sh-2);overflow:hidden}
  .nv-head{display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid var(--line)}
  .nv-head h3{margin:0;font-size:15px}
  .nv-x{border:0;background:none;font-size:20px;line-height:1;color:var(--dim);padding:4px 8px;box-shadow:none}
  .nv-x:hover{color:var(--txt);transform:none}
  .nv-body{padding:6px 18px 14px;overflow:auto}
  .nv-sec{padding:12px 0;border-bottom:1px dashed var(--line)}
  .nv-sec:last-child{border-bottom:0}
  .nv-h{display:flex;align-items:center;gap:8px;font-size:13.5px;font-weight:700;margin-bottom:10px;cursor:pointer}
  .nv-h input{width:15px;height:15px;accent-color:var(--pri);cursor:pointer}
  .nv-row{display:flex;align-items:center;gap:10px;margin-bottom:7px}
  .nv-row>span{width:56px;flex:none;font-size:12.5px;color:var(--dim)}
  .nv-row input,.nv-row select{flex:1;min-width:0;font-size:13px;padding:8px 10px;border-radius:9px;
    border:1px solid var(--line-2);background:var(--surface-2);color:var(--txt);font-family:inherit}
  .nv-row input:focus,.nv-row select:focus{outline:2px solid var(--ring);border-color:var(--pri)}
  .nv-tip{margin:8px 0 0;font-size:11.5px;line-height:1.7;color:var(--dim)}
  .nv-tip code{font-family:var(--mono);font-size:11px;padding:1px 5px;border-radius:5px;background:var(--surface-2)}
  .nv-warn{color:var(--warn)}
  .nv-tip a{color:var(--pri);text-decoration:none}
  .nv-tip a:hover{text-decoration:underline}
  .nv-copy{flex:none;padding:6px 11px;font-size:12px;border-radius:8px;box-shadow:none;white-space:nowrap}
  .nv-cmd{display:flex;align-items:center;gap:8px;margin-top:8px;padding:7px 10px;border-radius:9px;
    background:var(--surface-2);border:1px solid var(--line)}
  .nv-cmd code{flex:1;min-width:0;font-family:var(--mono);font-size:11.5px;color:var(--txt);overflow-x:auto;white-space:nowrap}
  .nv-os{display:inline-flex;gap:2px;margin-top:8px;padding:2px;background:var(--surface-2);
    border:1px solid var(--line);border-radius:8px}
  .nv-os button{padding:4px 12px;border:0;background:none;border-radius:6px;font-size:11.5px;
    color:var(--dim);box-shadow:none}
  .nv-os button:hover{color:var(--pri);transform:none}
  .nv-os button.on{background:var(--surface);color:var(--txt);box-shadow:0 1px 2px rgba(15,23,42,.08)}
  .nv-foot{display:flex;align-items:center;gap:10px;padding:12px 18px;border-top:1px solid var(--line);background:var(--surface-2)}
  .nv-foot button{padding:8px 16px;font-size:13px}
  .nv-msg{flex:1;font-size:12px;color:var(--dim);min-height:16px}

  /* EXPORT */
  .ex-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px}
  .ex-tools button{padding:5px 11px;font-size:12px;border-radius:8px;box-shadow:none}
  .ex-tools .ex-cnt{margin-left:auto;font-size:12px;color:var(--dim)}
  .ex-list{border:1px solid var(--line);border-radius:10px;overflow:auto;max-height:min(38vh,320px);background:var(--surface-2)}
  .ex-row{display:flex;align-items:center;gap:9px;padding:8px 11px;border-bottom:1px solid var(--line);cursor:pointer;font-size:13px}
  .ex-row:last-child{border-bottom:0}
  .ex-row:hover{background:var(--surface)}
  .ex-row input{width:15px;height:15px;flex:none;accent-color:var(--pri);cursor:pointer}
  .ex-pf{flex:none;font-family:var(--mono);font-size:9.5px;letter-spacing:.06em;padding:2px 6px;border-radius:5px;
    background:var(--surface);border:1px solid var(--line);color:var(--dim);text-transform:uppercase}
  .ex-lab{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .ex-sub{flex:none;font-size:11.5px;color:var(--dim)}
  .ex-mode{display:flex;gap:14px;flex-wrap:wrap;margin:12px 0 2px;font-size:13px}
  .ex-mode label{display:flex;align-items:center;gap:7px;cursor:pointer}
  .ex-mode input{width:15px;height:15px;accent-color:var(--pri);cursor:pointer}
  .ex-empty{padding:22px;text-align:center;font-size:12.5px;color:var(--dim)}

  /* TREND */
  .trend{margin-bottom:18px}
  .bal{margin-bottom:18px}
  .bal-top{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}
  .bal-chip{flex:1 1 120px;border:1px solid var(--line);border-radius:10px;padding:8px 11px;background:var(--surface-2)}
  .bal-chip .bk{font-family:var(--mono);font-size:9.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--dim)}
  .bal-chip .bv{font-family:var(--mono);font-size:17px;font-weight:700;font-variant-numeric:tabular-nums;margin-top:1px;letter-spacing:-.02em}
  .bal-chip .bs{font-size:9.5px;color:var(--dim);font-family:var(--mono)}
  .bal-scroll{max-height:248px;overflow-y:auto;border-top:1px solid var(--line);margin-top:2px;
              scrollbar-width:thin;overscroll-behavior:contain}
  .bal-scroll::-webkit-scrollbar{width:8px}
  .bal-scroll::-webkit-scrollbar-thumb{background:var(--line-2);border-radius:99px}
  .bal-scroll::-webkit-scrollbar-track{background:transparent}
  .bal-item{border-bottom:1px solid var(--line)}
  .bal-item:last-child{border-bottom:0}
  .bal-row{display:grid;grid-template-columns:66px minmax(0,1fr) 104px 64px;gap:9px;align-items:center;
           padding:10px 4px;font-size:13px;cursor:pointer;border-radius:8px}
  .bal-row:hover{background:var(--surface-2)}
  .bal-pf{font-family:var(--mono);font-size:10px;color:var(--dim);text-transform:uppercase;letter-spacing:.1em;
          overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .bal-nm{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
  .bal-rt{font-family:var(--mono);font-variant-numeric:tabular-nums;font-weight:700;text-align:right;white-space:nowrap;font-size:15px}
  .bal-rt small{font-size:9.5px;color:var(--dim);font-weight:600;margin-left:3px;letter-spacing:0}
  .bal-ex{font-family:var(--mono);font-size:10.5px;color:var(--dim);text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
  .bal-ex.warn{color:var(--warn)}
  .bal-ex.bad{color:var(--bad)}
  .bal-sum{font-family:var(--mono);font-size:10.5px;color:var(--dim);padding:0 0 4px}
  .bal-det{padding:0 4px 10px 4px;display:grid;gap:3px}
  .bal-det[hidden]{display:none}
  .bal-pack{display:grid;grid-template-columns:minmax(0,1fr) 64px 76px;gap:8px;
            font-family:var(--mono);font-size:11px;color:var(--dim)}
  .bal-pack b{color:var(--txt);font-weight:700;text-align:right;font-variant-numeric:tabular-nums}
  .bal-pack span:last-child{text-align:right}
  /* 绉垎鍒版湡鎻愰啋锛堝祵鍦ㄤ綑棰濆崱鐗囧唴锛屾寜鍖呭垪鍑猴級 */
  .exp-strip{margin:0 0 10px;padding:11px 13px;border-radius:10px;
             border:1px solid var(--line);background:var(--surface-2);display:none}
  .exp-strip.on{display:block}
  .exp-strip.has-risk{border-color:rgba(191,53,41,.35);background:rgba(191,53,41,.045)}
  .exp-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12.5px;
            padding-bottom:9px;border-bottom:1px dashed var(--line)}
  .exp-head .eh-t{font-family:var(--mono);font-size:10px;letter-spacing:.1em;
                  text-transform:uppercase;color:var(--dim)}
  .exp-head .eh-v{font-family:var(--mono);font-size:17px;font-weight:700;
                  font-variant-numeric:tabular-nums;letter-spacing:-.02em;color:var(--txt)}
  .exp-head .eh-v.risk{color:var(--bad)}
  .exp-head .eh-s{font-family:var(--mono);font-size:10.5px;color:var(--dim)}
  .exp-head .eh-r{font-family:var(--mono);font-size:10.5px;color:var(--bad);margin-left:auto}
  .exp-lines{margin-top:9px;display:grid;gap:2px}
  .exp-pk{display:grid;grid-template-columns:64px minmax(0,1fr) 96px 112px;gap:10px;align-items:center;
          font-size:12.5px;padding:5px 8px;border-left:2px solid transparent;border-radius:5px}
  .exp-pk.t-red{border-left-color:var(--bad);background:rgba(191,53,41,.055)}
  .exp-pk.t-orange{border-left-color:var(--warn);background:rgba(190,124,15,.05)}
  .exp-pk.t-gray{border-left-color:var(--line-2)}
  .exp-pk .pk-pf{font-family:var(--mono);font-size:9px;color:var(--dim);
                 text-transform:uppercase;letter-spacing:.1em;
                 overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .exp-pk .pk-nm{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
                 color:var(--txt);font-weight:600}
  .exp-pk .pk-nm small{color:var(--dim);font-weight:400;font-family:var(--mono);
                       font-size:10.5px;margin-left:6px}
  .exp-pk .pk-amt{font-family:var(--mono);font-weight:700;font-variant-numeric:tabular-nums;
                  text-align:right;white-space:nowrap;font-size:13px}
  .exp-pk.t-red .pk-amt{color:var(--bad)}
  .exp-pk.t-orange .pk-amt{color:var(--warn)}
  .exp-pk .pk-when{font-family:var(--mono);font-size:10.5px;color:var(--dim);
                   text-align:right;white-space:nowrap}
  .exp-pk.t-red .pk-when{color:var(--bad);font-weight:700}
  .exp-pk.t-orange .pk-when{color:var(--warn);font-weight:700}
  .exp-more{font-family:var(--mono);font-size:11px;color:var(--dim);padding:6px 0 0 10px}
  @media (max-width:600px){
    .exp-pk{grid-template-columns:52px minmax(0,1fr) 74px 88px;gap:6px;font-size:11.5px;padding:5px 5px}
    .exp-head .eh-v{font-size:15px}
  }
  @media (max-width:600px){
    .bal-row{grid-template-columns:46px minmax(0,1fr) 72px 54px;gap:5px;font-size:12px}
    .bal-rt{font-size:13.5px}
  }
  .trend-grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(240px,1fr))}
  .tcell{border:1px solid var(--line);border-radius:14px;padding:14px 15px;background:var(--surface-2);min-width:0}
  .tcell .th{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:2px}
  .tcell .tn{font-weight:700;font-size:13px;letter-spacing:-.01em;color:var(--txt)}
  .tcell .tv{font-family:var(--mono);font-size:22px;font-weight:700;line-height:1.15;color:var(--txt);
             font-variant-numeric:tabular-nums;letter-spacing:-.03em;margin-top:4px}
  .tcell .tv .u{font-size:10.5px;color:var(--dim);font-weight:600;margin-left:4px;letter-spacing:0}
  .tcell .tsub{font-family:var(--mono);font-size:10.5px;color:var(--dim);margin-top:4px;
               font-variant-numeric:tabular-nums;line-height:1.5}
  .tcell svg.spark{display:block;width:100%;height:50px;margin-top:10px}
  .tcell .taxis{display:flex;justify-content:space-between;font-family:var(--mono);font-size:10px;
                color:var(--dim);margin-top:5px;font-variant-numeric:tabular-nums}
  .tpill{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-family:var(--mono);
         font-size:10px;background:var(--ok-bg);color:var(--ok);white-space:nowrap}
  .tpill.idle{background:var(--idle-bg);color:var(--dim)}
  .tempty{padding:18px;text-align:center;color:var(--dim);font-size:12.5px}
  .tcell.acc .th{justify-content:flex-start;gap:8px}
  .tcell.acc .tpf{font-size:9.5px;font-weight:700;letter-spacing:.05em;padding:1px 7px;border-radius:6px;
    background:var(--idle-bg);color:currentColor;flex:0 0 auto}
  .tcell.acc .tname{font-size:12.5px;font-weight:600;color:var(--txt);letter-spacing:-.01em;
    overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .tcell.acc .tv{font-size:20px}
  .tcell.acc .tsub{font-size:10px}
  .tcell .taccs{display:flex;flex-direction:column;gap:3px;margin-top:9px;padding-top:9px;border-top:1px dashed var(--line)}
  .tcell .tacct{display:flex;justify-content:space-between;gap:10px;font-size:11.5px;color:var(--dim)}
  .tcell .tacct b{color:var(--txt);font-family:var(--mono);font-variant-numeric:tabular-nums;font-weight:600}

  /* GitHub 更新横幅：固定在视口最顶端，body 让出高度，sticky 的 topbar 跟着下移 */
  .upd{position:fixed;top:0;left:0;right:0;z-index:60;display:flex;align-items:center;gap:12px;
       padding:10px 18px;background:linear-gradient(90deg,rgba(13,138,97,.97),rgba(56,110,220,.95));
       color:#fff;font-size:13px;line-height:1.4;box-shadow:0 10px 26px -14px rgba(15,23,42,.6)}
  .upd .upd-ic{width:22px;height:22px;border-radius:50%;background:rgba(255,255,255,.22);
       display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;flex:none}
  .upd .upd-tx{min-width:0}
  .upd .upd-tx b{font-weight:700}
  .upd .upd-meta{margin-left:8px;opacity:.9;font-family:var(--mono);font-size:12px;
       white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:inline-block;max-width:52vw;vertical-align:bottom}
  .upd .upd-sp{flex:1}
  .upd .upd-pull{background:#fff;color:#0d8a61;border:0;padding:7px 15px;border-radius:9px;
       font-weight:700;font-size:13px;cursor:pointer;white-space:nowrap}
  .upd .upd-pull:disabled{opacity:.65;cursor:default}
  .upd .upd-a{color:#fff;text-decoration:underline;opacity:.92;white-space:nowrap}
  .upd .upd-x{background:transparent;border:0;color:#fff;font-size:20px;line-height:1;
       cursor:pointer;opacity:.75;padding:0 2px}
  .upd .upd-x:hover{opacity:1}
  body.has-upd{padding-top:50px}
  body.has-upd .topbar{top:50px}
  @media (max-width:720px){
    .upd{flex-wrap:wrap;gap:8px;padding:9px 12px}
    .upd .upd-meta{max-width:100%;display:block;margin:2px 0 0}
    .upd .upd-sp{display:none}
    body.has-upd{padding-top:96px}
    body.has-upd .topbar{top:96px}
  }

</style>
</head>
<body>
<div class="wrap">

  <div id="loginView">
    <div class="brand">
      <span class="mark"><svg viewBox="0 0 24 24"><path d="M4.5 12.6l4.6 4.6L19.5 6.8"/></svg></span>
      <div>
        <div class="eyebrow">Daily Check-in</div>
        <h1>\u7B7E\u5230\u63A7\u5236\u53F0</h1>
      </div>
    </div>

    <div class="login-card">
      <label class="lbl" for="pwd">\u767B\u5F55\u5BC6\u7801</label>
      <div class="field">
        <input id="pwd" type="password" placeholder="\u8F93\u5165\u767B\u5F55\u5BC6\u7801" autocomplete="current-password">
        <button id="loginbtn" class="pri">\u767B\u5F55</button>
      </div>
      <div class="hint">\u5BC6\u7801\u5373\u540E\u53F0\u7684 <code>ADMIN_TOKEN</code>\u3002\u767B\u5F55\u72B6\u6001\u5B58\u5728\u672C\u673A\u6D4F\u89C8\u5668\uFF0C\u516C\u5171\u7535\u8111\u7528\u5B8C\u8BF7\u70B9\u300C\u9000\u51FA\u767B\u5F55\u300D\u3002</div>
      <div class="err" id="loginErr"></div>
    </div>
  </div>

  <div id="mainView" hidden>
    <div class="upd" id="updBar" hidden>
      <span class="upd-ic">↑</span>
      <div class="upd-tx">
        <b>GitHub 上有新版本</b>
        <span class="upd-meta" id="updMeta"></span>
      </div>
      <span class="upd-sp"></span>
      <button class="upd-pull" id="updPull">一键更新</button>
      <a class="upd-a" id="updLink" href="https://github.com/king78big/workbuddy-checkin-live" target="_blank" rel="noopener noreferrer">看改动</a>
      <button class="upd-x" id="updClose" title="本次先不看">&times;</button>
    </div>
    <header class="topbar">
      <div class="brand">
        <span class="mark"><svg viewBox="0 0 24 24"><path d="M4.5 12.6l4.6 4.6L19.5 6.8"/></svg></span>
        <div>
          <div class="eyebrow">Daily Check-in <span class="ver">${BUILD}</span></div>
          <h1>\u7B7E\u5230\u63A7\u5236\u53F0</h1>
        </div>
      </div>
      <div class="row">
        <span class="chip"><i class="dot"></i>\u4ECA\u65E5\u5DF2\u7B7E <b id="statAll">\u2014</b></span>
        <span class="chip" id="statGainChip" title="\u4ECA\u5929\u6240\u6709\u5E73\u53F0\u7B7E\u5230\u5B9E\u9645\u5230\u8D26\u7684\u79EF\u5206\u5408\u8BA1" hidden><i class="dot"></i>\u4ECA\u65E5\u83B7\u5F97 <b id="statGain">0</b></span>
        <span class="chip" id="statBan" style="color:var(--bad)" hidden><i class="dot"></i>\u5DF2\u5C01\u7981 <b id="banCnt">0</b></span>
        <a class="gh" href="https://github.com/king78big/workbuddy-checkin-live" target="_blank" rel="noopener noreferrer" title="GitHub \u4ED3\u5E93 \xB7 king78big/workbuddy-checkin-live" aria-label="GitHub \u4ED3\u5E93">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .5C5.73.5.9 5.34.9 11.6c0 4.91 3.17 9.07 7.57 10.53.55.1.75-.24.75-.53 0-.26-.01-1.13-.02-2.05-3.08.67-3.73-1.31-3.73-1.31-.5-1.28-1.23-1.62-1.23-1.62-1-.69.08-.67.08-.67 1.11.08 1.7 1.14 1.7 1.14.98 1.69 2.58 1.2 3.21.92.1-.72.39-1.21.7-1.48-2.46-.28-5.05-1.23-5.05-5.48 0-1.21.43-2.2 1.14-2.98-.12-.28-.5-1.41.11-2.94 0 0 .93-.3 3.05 1.14a10.5 10.5 0 0 1 5.56 0c2.11-1.44 3.04-1.14 3.04-1.14.61 1.53.23 2.66.11 2.94.71.78 1.14 1.77 1.14 2.98 0 4.26-2.6 5.19-5.07 5.47.4.34.75 1.01.75 2.04 0 1.48-.01 2.68-.01 3.04 0 .29.19.64.76.53 4.4-1.46 7.56-5.62 7.56-10.53C23.1 5.34 18.27.5 12 .5z"/></svg>
          <span class="gh-t">GitHub</span>
        </a>
        <button id="runAll" class="pri">\u5168\u90E8\u7B7E\u5230</button>
        <button id="exportBtn" title="\u628A\u5168\u90E8\u8D26\u53F7\u5BFC\u51FA\u6210 JSON \u6587\u4EF6\uFF08\u53EF\u539F\u6837\u518D\u5BFC\u5165\uFF09">\u5BFC\u51FA\u8D26\u53F7</button>
        <button id="notifyOpen" title="\u914D\u7F6E\u7B7E\u5230\u7ED3\u679C\u901A\u77E5">\u901A\u77E5</button>
        <button id="logout">\u9000\u51FA\u767B\u5F55</button>
      </div>
      <div class="hint" id="exportTip" hidden style="margin-top:8px"></div>
    </header>

    <section class="card bal">
      <div class="card-head">
        <h2>\u5404\u8D26\u53F7\u5269\u4F59\u79EF\u5206</h2>
        <span class="meta" id="balMeta" style="cursor:pointer" onclick="loadBal(1)" title="\u70B9\u51FB\u5F3A\u5236\u5237\u65B0\uFF08\u7ED5\u8FC7 2 \u5206\u949F\u7F13\u5B58\uFF09">\u2014</span>
      </div>
      <div class="bal-top" id="balTop"><div class="tempty">\u52A0\u8F7D\u4E2D\u2026</div></div>
      <div class="exp-strip" id="expSummary"></div>
      <div class="bal-scroll" id="balList"></div>
    </section>


    <section class="card trend">
      <div class="card-head">
        <h2>\u5269\u4F59\u79EF\u5206\u8D8B\u52BF</h2>
        <span class="meta" id="trendMeta">\u2014</span>
      </div>
      <div class="trend-grid" id="trendGrid"><div class="tempty">\u52A0\u8F7D\u4E2D\u2026</div></div>
    </section>

    <nav class="tabs">
      <button class="tab on" data-tab="trae">Trae <b id="cntTrae">0</b></button>
      <button class="tab" data-tab="wb">WorkBuddy <b id="cntWb">0</b></button>
    </nav>

    <section class="panel" id="panel-trae">
      <div class="grid">
        <div class="col">
          <div class="card actions">
            <button class="pri" data-run="trae">\u7ACB\u5373\u7B7E\u5230</button>
            <button data-bancheck="trae">\u68C0\u6D4B\u5C01\u7981</button>
            <button data-refresh="trae">\u5237\u65B0</button>
            <div class="err" id="err-trae"></div>
          </div>
          <div class="card">
            <div class="card-head"><h2>Trae \u8D26\u53F7</h2><span class="meta" id="lastRun-trae">\u2014</span></div>
            <div class="list" id="list-trae"><div class="empty">\u52A0\u8F7D\u4E2D\u2026</div></div>
          </div>
        </div>
        <div class="col">
          <div class="card">
            <div class="card-head"><h2>\u626B\u7801\u767B\u5F55 \xB7 Trae</h2></div>
            <div class="row">
              <button class="pri" id="traeQr">\u6DFB\u52A0\u8D26\u53F7</button>
            </div>
            <div class="hint" id="traeQrStatus">\u70B9\u6309\u94AE\u6253\u5F00\u5B98\u65B9\u767B\u5F55\u9875\uFF0C\u7528\u6296\u97F3\u626B\u7801\u3002\u767B\u5F55\u5B8C\u6210\u540E\u6D4F\u89C8\u5668\u4F1A\u505C\u5728\u4E00\u4E2A\u6253\u4E0D\u5F00\u7684\u672C\u5730\u9875\u9762\uFF0C\u628A\u5730\u5740\u680F\u91CC\u7684\u6574\u6BB5\u94FE\u63A5\u590D\u5236\u8FC7\u6765\u5373\u53EF\u3002</div>
            <div id="traeQrFallback" style="margin-top:10px">
              <input id="traeQrUrl" placeholder="\u7C98\u8D34\u767B\u5F55\u540E\u5730\u5740\u680F\u7684\u6574\u6BB5\u94FE\u63A5\uFF08127.0.0.1:17388/\u2026\uFF09">
              <div class="row" style="margin-top:8px">
                <button id="traeQrClaim">\u7ED1\u5B9A\u8D26\u53F7</button>
              </div>
              <div class="err" id="traeQrErr"></div>
            </div>
            <div class="hint">\u626B\u7801\u8D70\u5B98\u7F51\u6296\u97F3\u6388\u6743\uFF0C\u8BBE\u5907\u5BC6\u94A5\u7531\u672C\u670D\u52A1\u73B0\u573A\u751F\u6210\u5E76\u52A0\u5BC6\u4FDD\u5B58\u3002\u5168\u7A0B\u65E0\u9700\u5728\u672C\u673A\u5B89\u88C5\u6216\u8FD0\u884C\u4EFB\u4F55\u4E1C\u897F\u3002</div>
            <div class="card-head" style="margin-top:18px"><h2>\u5BFC\u5165\u4EE4\u724C \xB7 Trae</h2></div>
            <div class="hint">\u9002\u7528\u4E8E\u5DF2\u5728\u522B\u5904\u767B\u5F55\u8FC7\u3001\u53EA\u6709 refreshToken \u7684\u8D26\u53F7\uFF08\u4F8B\u5982 DSH \u7684 <code>.trae-auth.cn.json</code>\uFF09\u3002\u7C98\u5165\u6574\u4E2A JSON \u6216\u5355\u7EAF\u4E00\u6BB5 refreshToken \u90FD\u53EF\u4EE5\uFF0C\u4E5F\u652F\u6301\u4E00\u6B21\u7C98\u591A\u4E2A\u3002</div>
            <textarea id="traeTokText" class="tokarea" spellcheck="false" placeholder="{&quot;credentials&quot;:[{&quot;accountName&quot;:&quot;...&quot;,&quot;refreshToken&quot;:&quot;...&quot;}]}"></textarea>
            <div class="row" style="margin-top:8px">
              <button id="traeTokImport">\u5BFC\u5165\u8D26\u53F7</button>
            </div>
            <div class="err" id="traeTokErr"></div>
            <div class="hint" id="traeTokStatus">\u5BFC\u5165\u540E\u8D26\u53F7\u4F1A\u8DDF\u626B\u7801\u8D26\u53F7\u4E00\u6837\u53C2\u4E0E\u7B7E\u5230\u4E0E\u9650\u6D41\u68C0\u6D4B\u3002</div>
          </div>
        </div>
      </div>
    </section>

    <section class="panel" id="panel-wb" hidden>
      <div class="grid">
        <div class="col">
          <div class="card actions">
            <button class="pri" data-run="wb">\u7ACB\u5373\u7B7E\u5230</button>
            <button data-bancheck="wb">\u68C0\u6D4B\u5C01\u7981</button>
            <button data-refresh="wb">\u5237\u65B0</button>
            <div class="err" id="err-wb"></div>
          </div>
          <div class="card">
            <div class="card-head"><h2>WorkBuddy \u8D26\u53F7</h2><span class="meta" id="lastRun-wb">\u2014</span></div>
            <div class="list" id="list-wb"><div class="empty">\u52A0\u8F7D\u4E2D\u2026</div></div>
          </div>
        </div>
        <div class="col">
          <div class="card">
            <div class="card-head"><h2>\u626B\u7801\u767B\u5F55 \xB7 WorkBuddy</h2></div>
            <div class="row">
              <button class="pri" id="wbQr">\u6DFB\u52A0\u8D26\u53F7\uFF08\u56FD\u5185\u7248\uFF09</button>
              <button class="pri" id="wbQrIntl">\u6DFB\u52A0\u8D26\u53F7\uFF08\u56FD\u9645\u7248\uFF09</button>
            </div>
            <div class="hint" id="wbQrStatus">\u56FD\u5185\u7248\u8D70 copilot.tencent.com\uFF0C\u7528\u5FAE\u4FE1\u626B\u7801\uFF1B\u56FD\u9645\u7248\u8D70 www.workbuddy.ai\uFF0C\u7528\u8BE5\u7AD9\u70B9\u8D26\u53F7\u767B\u5F55\u3002\u767B\u5F55\u5B8C\u6210\u8D26\u53F7\u4F1A\u81EA\u52A8\u4FDD\u5B58\u3002</div>
            <div class="hint">\u4E8C\u7EF4\u7801\u7531\u5B98\u65B9\u767B\u5F55\u9875\u6E32\u67D3\uFF0C\u672C\u670D\u52A1\u4E0D\u63A5\u89E6\u4F60\u7684\u767B\u5F55\u51ED\u636E\u3002</div>
          </div>
          <div class="card">
            <div class="card-head"><h2>\u4EE4\u724C\u767B\u5F55 \xB7 WorkBuddy</h2></div>
            <div class="hint">\u628A\u5B98\u7F51\u767B\u5F55\u540E\u7684 access_token / refresh_token JSON \u7C98\u5728\u8FD9\u91CC\uFF0C\u652F\u6301\u4E00\u6B21\u7C98\u591A\u4E2A\u8D26\u53F7\u3002\u683C\u5F0F\uFF1A{\"access_token\":\"...\",\"refresh_token\":\"...\"}\uFF0C\u4E5F\u63A5\u53D7\u6574\u6BB5 auth_raw \u539F\u6837 JSON\u3002</div>
            <textarea id="wbTokText" class="tokarea" spellcheck="false" placeholder="{&#10;  &quot;access_token&quot;: &quot;eyJhbGciOi...&quot;,&#10;  &quot;refresh_token&quot;: &quot;...&quot;&#10;}"></textarea>
            <div class="row" style="margin-top:10px">
              <button class="pri" id="wbTokSave">\u5BFC\u5165\u8D26\u53F7</button>
            </div>
            <div class="hint" id="wbTokStatus">\u2705 \u6709 refresh_token \u65F6\u53EF\u4EE5\u81EA\u52A8\u7EED\u671F\uFF1B\u53EA\u6709 access_token \u65F6\u4E5F\u80FD\u5F55\u5165\uFF0C\u4F46\u5230\u671F\u540E\u9700\u8981\u91CD\u65B0\u7C98\u8D34\u3002</div>
          </div>
        </div>
      </div>
    </section>

    </section>
  </div>

</div>
<script>
var $ = function(s){ return document.querySelector(s); };
var PWD_KEY = 'signin-admin-pwd';
var state = { tok:'', tab:'trae', data:{ trae:null, wb:null }, upd:null };

function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g, function(c){
  return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];
}); }
function fmt(n){ return n==null||n==='' ? '\u2014' : String(n); }

/* \u72B6\u6001\u7531\u670D\u52A1\u7AEF\u6309\u5F53\u5929\u5224\u5B9A\uFF08signedToday / ranToday\uFF09\uFF0C\u524D\u7AEF\u4E0D\u81EA\u884C\u63A8\u6D4B */
function bjToday(){
  return new Date(Date.now() + 8*3600e3).toISOString().slice(0,10);
}
function bjHour(){
  return new Date(Date.now() + 8*3600e3).getUTCHours();
}

function tagTrae(a, now){
  // 封禁 / 限流 / 耗尽必须排在「已签」之前：签到成功不代表账号还能用
  if(a.banState==='banned') return '<span class="tag t-bad">\u5DF2\u5C01\u7981</span>';
  if(banRateActive(a)) return '<span class="tag t-warn">\u9650\u6D41</span>';
  if(a.banState==='exhausted') return '<span class="tag t-bad">\u989D\u5EA6\u8017\u5C3D</span>';
  if(a.banState==='restricted') return '<span class="tag t-bad">\u53D7\u9650</span>';
  if(a.banState==='token_dead') return '<span class="tag t-bad">\u4EE4\u724C\u5931\u6548</span>';
  if(a.signedToday) return '<span class="tag t-ok">\u5DF2\u7B7E</span>';
  if(a.cooldownUntil && a.cooldownUntil > now){
    return '<span class="tag t-warn">\u9650\u6D41 ' + Math.ceil((a.cooldownUntil-now)/60000) + ' \u5206\u949F</span>';
  }
  if(a.lastState==='token_dead') return '<span class="tag t-bad">\u4EE4\u724C\u5931\u6548</span>';
  if(a.lastState==='pending' && a.ranToday) return '<span class="tag t-warn">\u5F85\u786E\u8BA4</span>';
  if(a.lastState==='error' && a.ranToday) return '<span class="tag t-bad">\u7B7E\u5230\u5931\u8D25</span>';
  // 上游已签成功、但本地记录没写进去（KV 写入额度耗尽）。
  // 这不是签到失败，必须区分，否则用户会反复去点签到。
  if(a.saved===false && a.signedToday) return '<span class="tag t-warn">已签（未存）</span>';
  // unknown / 无 banState：探活没给出确定结论，如实显示「未检测」，
  // 绝不能落到「已签」——那会把限流、风控、探测失败全吞掉，用户看到的是一排绿。
  if(!a.hasKeys) return '<span class="tag t-warn">\u7F3A\u8BBE\u5907\u5BC6\u94A5</span>';
  if(!a.banState || a.banState==='unknown') return '<span class="tag t-idle">\u672A\u68C0\u6D4B</span>';
  return '<span class="tag t-idle">\u4ECA\u65E5\u672A\u7B7E</span>';
}
function banAgoText(ms){
  if(!ms) return '';
  var diff = Date.now() - Number(ms);
  if(!(diff >= 0)) return '';
  var mn = Math.floor(diff/60000);
  if(mn < 1) return '\u521A\u68C0\u6D4B';
  if(mn < 60) return mn + ' \u5206\u949F\u524D\u68C0\u6D4B';
  var h = Math.floor(mn/60);
  if(h < 24) return h + ' \u5C0F\u65F6\u524D\u68C0\u6D4B';
  return Math.floor(h/24) + ' \u5929\u524D\u68C0\u6D4B';
}
function banHintTrae(a){
  if(banRateActive(a)){
    if(!a.banResetAt){
      /* \u4E0A\u6E38\u6CA1\u7ED9\u65F6\u95F4\uFF08Trae 4011 \u7684\u5E38\u6001\uFF09\uFF1A\u4E0D\u80FD\u81EA\u5DF1\u7F16\u4E00\u4E2A\u5012\u8BA1\u65F6\uFF0C
         \u4F46\u4E5F\u4E0D\u80FD\u53EA\u8BF4\u300C\u7B49\u5F85\u89E3\u9664\u300D\u2014\u2014\u90A3\u53E5\u8BDD\u4ECE\u6765\u4E0D\u53D8\uFF0C\u7528\u6237\u5206\u4E0D\u6E05\u5B83\u662F\u771F\u9650\u6D41\u8FD8\u662F\u9875\u9762\u5361\u4F4F\u4E86\u3002
         \u6240\u4EE5\u628A\u300C\u4E0A\u6E38\u672A\u7ED9\u65F6\u95F4\u300D\u548C\u300C\u4E0A\u6B21\u63A2\u6D4B\u65F6\u95F4\u300D\u4E00\u8D77\u5199\u51FA\u6765\uFF0C\u5B83\u4EEC\u90FD\u662F\u53EF\u6838\u5B9E\u7684\u4E8B\u5B9E\u3002 */
      var since = banAgoText(a.banCheckedAt);
      return '<div class="washint">\u5DF2\u9650\u6D41\uFF08\u4E0A\u6E38\u672A\u7ED9\u51FA\u89E3\u9664\u65F6\u95F4\uFF09'
        + (since ? '\u00B7 ' + since : '') + '</div>';
    }
    return '<div class="washint">\u9650\u6D41\u81F3 ' + banTimeText(a.banResetAt)
      + '\uFF08\u7EA6 ' + banLeftText(a.banResetAt) + '\u540E\u89E3\u9650\uFF09</div>';
  }
  if(a.banState==='banned') return '<div class="washint">\u8D26\u53F7\u5B58\u5728\u5F02\u5E38\u884C\u4E3A\uFF0C\u5DF2\u88AB\u9650\u5236\u4F7F\u7528\uFF08\u4E0A\u6E38\u98CE\u63A7\uFF09</div>';
  if(a.banState==='exhausted') return '<div class="washint">\u79EF\u5206\u5DF2\u8017\u5C3D\uFF0C\u8865\u989D\u540E\u624D\u80FD\u7528</div>';
  if(a.banState==='restricted') return '<div class="washint">\u4E0A\u6E38\u62D2\u7EDD\u8BE5\u8D26\u53F7\u8BF7\u6C42</div>';
  if(a.banState==='token_dead') return '<div class="washint">\u4EE4\u724C\u5931\u6548\uFF0C\u9700\u91CD\u65B0\u626B\u7801</div>';
  if(a.banState==='unknown' && a.banMsg) return '<div class="washint">\u63A2\u6D3B\u672A\u5F97\u51FA\u7ED3\u8BBA\uFF1A' + esc(String(a.banMsg).slice(0,120)) + '</div>';
  // 状态正常时也要说清「上次什么时候检测的」：否则用户无法区分
  // 「真的没被限流」和「根本没检测过」，这正是之前漏报被当成正常的土壤。
  var ago = banAgoText(a.banCheckedAt);
  if(ago) return '<div class="hint" style="margin:2px 0 0;opacity:.7">' + ago + '</div>';
  return '';
}

function msgTrae(a){
  if(a.signedToday) return a.lastState==='checked' ? (a.lastMsg||'') : '';
  if(a.lastState==='token_dead') return a.lastMsg || '';
  if(a.lastState==='pending' && a.ranToday) return a.lastMsg || '';
  if(a.lastState==='error' && a.ranToday) return a.lastMsg || '';
  if(a.saved===false && a.signedToday) return '上游已签到，但本地记录未保存（KV 写入额度耗尽）';
  return '';
}

/* \u9650\u6D41\u5E26\u5230\u671F\u65F6\u95F4\uFF1A\u5230\u70B9\u5C31\u8BE5\u5F53\u5B83\u4E0D\u5B58\u5728\uFF0C\u5426\u5219\u89E3\u9650\u540E\u7EA2\u7AE0\u3001\u6A21\u7CCA\u3001\u9650\u6D41\u6807\u7B7E\u5168\u90FD\u7559\u7740 */
function banRateActive(a){
  if(!a || a.banState !== 'rate') return false;
  var t = Number(a.banResetAt || 0);
  /* \u53EA\u6709\u4E0A\u6E38\u7ED9\u51FA\u7684 resetAt \u5230\u70B9\u624D\u7B97\u89E3\u9664\u3002
     \u4E0A\u6E38\u6CA1\u7ED9\u65F6\u95F4\uFF08Trae 4011 \u7684\u5E38\u6001\uFF09\u5C31\u4E00\u76F4\u6302\u7740\u9650\u6D41\uFF0C
     \u76F4\u5230\u4E0B\u4E00\u6B21 bancheck \u771F\u63A2\u901A\u4E3A\u6B62\u3002\u4E0D\u80FD\u7528\u672C\u5730 6 \u5C0F\u65F6
     \u8BA1\u65F6\u5668\u628A\u7EA2\u7AE0\u62B9\u6389\u2014\u2014\u90A3\u6B63\u662F\u300C\u88AB\u9650\u6D41\u4F46\u9875\u9762\u4E0D\u663E\u793A\u300D\u7684\u6210\u56E0\u3002 */
  if(!t) return true;
  return t > Date.now();
}

function tagWb(a){
  var intl = a.region === 'intl';
  var ok = intl ? '\u5DF2\u4FDD\u53F7' : '\u5DF2\u7B7E';
  var idle = intl ? '\u4ECA\u65E5\u672A\u4FDD\u53F7' : '\u4ECA\u65E5\u672A\u7B7E';
  var bad = intl ? '\u4FDD\u53F7\u5931\u8D25' : '\u7B7E\u5230\u5931\u8D25';
  // 封禁必须排在最前面：被封禁的账号签到照样成功，但根本用不了
  if(a.banState==='banned') return '<span class="tag t-bad">\u5DF2\u5C01\u7981</span>';
  // \u9650\u6D41/\u989D\u5EA6\u8017\u5C3D\u4E5F\u5FC5\u987B\u5728\u300C\u5DF2\u7B7E\u300D\u4E4B\u524D\u5224\u6389\uFF1A\u7B7E\u5230\u6210\u529F\u4E0D\u4EE3\u8868\u8FD8\u80FD\u7528
  if(banRateActive(a)) return '<span class="tag t-warn">\u9650\u6D41</span>';
  if(a.banState==='exhausted') return '<span class="tag t-bad">\u989D\u5EA6\u8017\u5C3D</span>';
  if(a.banState==='restricted') return '<span class="tag t-bad">\u53D7\u9650</span>';
  if(a.banState==='token_dead') return '<span class="tag t-bad">\u4EE4\u724C\u5931\u6548</span>';
  if(a.signedToday) return '<span class="tag t-ok">' + ok + '</span>';
  if(a.lastState==='token_dead') return '<span class="tag t-bad">\u4EE4\u724C\u5931\u6548</span>';
  if(a.lastState==='error' && a.ranToday) return '<span class="tag t-bad">' + bad + '</span>';
  // 同 tagTrae：unknown 不能被「今日未签」吞掉，否则探测失败看起来一切正常
  if(!a.banState || a.banState==='unknown') return '<span class="tag t-idle">\u672A\u68C0\u6D4B</span>';
  return '<span class="tag t-idle">' + idle + '</span>';
}
/* \u9650\u6D41/\u8017\u5C3D\u7684\u7EA2\u5B57\u63D0\u793A\uFF1A\u76F4\u63A5\u8BF4\u6E05\u695A\u4EC0\u4E48\u65F6\u5019\u89E3\u9650 */
function banTimeText(ms){
  var d = new Date(ms + 8*3600*1000).toISOString().slice(5,16);   // MM-DDTHH:MM
  return d.slice(0,5) + ' ' + d.slice(6,11);
}
function banStampText(ms){
  var d = new Date(ms + 8*3600*1000).toISOString().slice(0,16);   // YYYY-MM-DDTHH:MM
  var now = new Date(Date.now() + 8*3600*1000).toISOString().slice(0,10);
  var hm = d.slice(11,16);
  return d.slice(0,10) === now ? hm : d.slice(5,10) + ' ' + hm;
}
function banLeftText(ms){
  var diff = ms - Date.now();
  if(diff <= 0) return '\u968F\u65F6\u53EF\u7528';
  var h = Math.floor(diff/3600000), mn = Math.floor(diff%3600000/60000);
  if(h > 0) return h + ' \u5C0F\u65F6 ' + mn + ' \u5206';
  return mn + ' \u5206\u949F';
}
function banHintWb(a){
  if(banRateActive(a)){
    if(!a.banResetAt){
      /* \u4E0A\u6E38\u6CA1\u7ED9\u65F6\u95F4\uFF08Trae 4011 \u7684\u5E38\u6001\uFF09\uFF1A\u4E0D\u80FD\u81EA\u5DF1\u7F16\u4E00\u4E2A\u5012\u8BA1\u65F6\uFF0C
         \u4F46\u4E5F\u4E0D\u80FD\u53EA\u8BF4\u300C\u7B49\u5F85\u89E3\u9664\u300D\u2014\u2014\u90A3\u53E5\u8BDD\u4ECE\u6765\u4E0D\u53D8\uFF0C\u7528\u6237\u5206\u4E0D\u6E05\u5B83\u662F\u771F\u9650\u6D41\u8FD8\u662F\u9875\u9762\u5361\u4F4F\u4E86\u3002
         \u6240\u4EE5\u628A\u300C\u4E0A\u6E38\u672A\u7ED9\u65F6\u95F4\u300D\u548C\u300C\u4E0A\u6B21\u63A2\u6D4B\u65F6\u95F4\u300D\u4E00\u8D77\u5199\u51FA\u6765\uFF0C\u5B83\u4EEC\u90FD\u662F\u53EF\u6838\u5B9E\u7684\u4E8B\u5B9E\u3002 */
      var since = banAgoText(a.banCheckedAt);
      return '<div class="washint">\u5DF2\u9650\u6D41\uFF08\u4E0A\u6E38\u672A\u7ED9\u51FA\u89E3\u9664\u65F6\u95F4\uFF09'
        + (since ? '\u00B7 ' + since : '') + '</div>';
    }
    return '<div class="washint">\u9650\u6D41\u81F3 ' + banTimeText(a.banResetAt)
      + '\uFF08\u7EA6 ' + banLeftText(a.banResetAt) + '\u540E\u89E3\u9650\uFF09</div>';
  }
  if(a.banState==='exhausted') return '<div class="washint">\u79EF\u5206\u5DF2\u8017\u5C3D\uFF0C\u8865\u989D\u540E\u624D\u80FD\u7528</div>';
  if(a.banState==='restricted') return '<div class="washint">\u4E0A\u6E38\u62D2\u7EDD\u8BE5\u8D26\u53F7\u8BF7\u6C42</div>';
  return '';
}

function msgWb(a){
  if(a.banState==='banned') return '\u8D26\u53F7\u5B58\u5728\u5F02\u5E38\u884C\u4E3A\uFF0C\u5DF2\u88AB\u9650\u5236\u4F7F\u7528\uFF08\u4E0A\u6E38\u98CE\u63A7\uFF09';
  // already\uFF08\u4ECA\u65E5\u5DF2\u7B7E\uFF09\u4E5F\u8981\u628A lastMsg \u900F\u51FA\u6765\uFF1A\u91CC\u9762\u5E26\u7740\u5F53\u65E5\u5B9E\u53D1\u79EF\u5206
  if(a.signedToday && (a.lastState==='checked' || a.lastState==='already')) return a.lastMsg || '';
  if(a.lastState==='token_dead') return a.lastMsg || '';
  if(a.lastState==='error' && a.ranToday) return a.lastMsg || '';
  return '';
}

function api(path, opts){
  opts = opts || {};
  return fetch(path, {
    method: opts.method || 'GET',
    body: opts.body,
    headers: { 'Content-Type':'application/json', 'X-Admin-Token': state.tok }
  }).then(function(res){
    return res.json().catch(function(){ return { error:'\u54CD\u5E94\u65E0\u6CD5\u89E3\u6790' }; }).then(function(data){
      if(res.status === 401){
        var msg = data.error || '\u767B\u5F55\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55';
        logout(msg);
        throw new Error(msg);
      }
      if(!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
      return data;
    });
  });
}

function setLoginErr(m){ $('#loginErr').textContent = m ? String(m) : ''; }
function showErr(p, e){ $('#err-' + p).textContent = e ? String(e.message || e) : ''; }

/* ---------------- \u767B\u5F55 / \u767B\u51FA ---------------- */

function login(password){
  var v = String(password==null?'':password).trim();
  if(!v){ setLoginErr('\u8BF7\u8F93\u5165\u767B\u5F55\u5BC6\u7801'); return; }
  var btn = $('#loginbtn');
  btn.disabled = true; btn.textContent = '\u767B\u5F55\u4E2D\u2026';
  return fetch('/api/ping', { headers: { 'X-Admin-Token': v } })
    .then(function(res){
      return res.json().catch(function(){ return { error:'\u54CD\u5E94\u65E0\u6CD5\u89E3\u6790' }; }).then(function(d){
        if(!res.ok) throw new Error(d.error || ('HTTP ' + res.status));
        state.tok = v;
        localStorage.setItem(PWD_KEY, v);
        setLoginErr('');
        $('#loginView').hidden = true;
        $('#mainView').hidden = false;
        loadAll();
        checkUpdate(true);
      });
    })
    .catch(function(e){ setLoginErr(e.message || e); })
    .then(function(){ btn.disabled = false; btn.textContent = '\u767B\u5F55'; });
}

function logout(msg){
  stopWbQr();
  state.tok = '';
  state.data = { trae:null, wb:null };
  localStorage.removeItem(PWD_KEY);
  $('#pwd').value = '';
  $('#list-trae').innerHTML = '<div class="empty">\u52A0\u8F7D\u4E2D\u2026</div>';
  $('#list-wb').innerHTML = '<div class="empty">\u52A0\u8F7D\u4E2D\u2026</div>';
  $('#statAll').textContent = '\u2014';
  showErr('trae',''); showErr('wb','');
  setLoginErr(msg || '');
  $('#mainView').hidden = true;
  $('#loginView').hidden = false;
}

/* ---------------- \u5217\u8868\u6E32\u67D3 ---------------- */

function lastRunOf(list){
  var times = list.map(function(a){ return a.lastRun; }).filter(Boolean).sort();
  return times.length ? times[times.length-1].replace('T',' ').slice(0,16) : (list.length ? '\u6682\u65E0\u8BB0\u5F55' : '\u6682\u65E0\u8D26\u53F7');
}

function renderTrae(d){
  var box = $('#list-trae'), now = Date.now();
  state.data.trae = d;
  $('#lastRun-trae').textContent = lastRunOf(d.accounts);
  $('#cntTrae').textContent = d.accounts.filter(function(a){ return a.signedToday; }).length + '/' + d.accounts.length;
  if(!d.accounts.length){ box.innerHTML = '<div class="empty">\u8FD8\u6CA1\u6709\u8D26\u53F7\uFF0C\u53F3\u4FA7\u626B\u7801\u6DFB\u52A0</div>'; return; }
  box.innerHTML = '<table><thead><tr><th>\u5907\u6CE8</th><th>\u72B6\u6001</th><th>\u672C\u6B21</th><th>\u4F59\u989D</th><th>\u4E0A\u6B21\u8FD0\u884C</th><th></th></tr></thead><tbody>'
    + d.accounts.map(function(a){
        var m = msgTrae(a);
        var gain = (a.signedToday && a.lastCredit!=null) ? '+' + a.lastCredit : '\u2014';
        var isBanT = a.banState === 'banned';
        var isRateT = banRateActive(a);
        var bhT = banHintTrae(a);
        var stampT = isBanT ? '<span class="banstamp">\u5DF2\u5C01\u7981</span>'
          : (isRateT ? '<span class="banstamp warn">\u5DF2\u9650\u6D41</span>' : '');
        return '<tr' + (isBanT ? ' class="ban"' : (isRateT ? ' class="rate"' : '')) + '>'
          + '<td class="labcell" data-label="\u5907\u6CE8">' + labCellHtml('trae', a.id, a.label) + stampT + '</td>'
          + '<td class="st" data-label="\u72B6\u6001">' + tagTrae(a, now)
            + (bhT || (m ? '<div class="hint" style="margin:2px 0 0">' + esc(m) + '</div>' : '')) + '</td>'
          + '<td class="num" data-label="\u672C\u6B21">' + gain + '</td>'
          + '<td class="num" data-label="\u4F59\u989D">' + fmt(a.credits) + '</td>'
          + '<td class="time" data-label="\u4E0A\u6B21\u8FD0\u884C">' + (a.lastRun ? esc(a.lastRun.replace('T',' ').slice(5,16)) : '\u2014') + '</td>'
          + '<td class="ops" data-label="\u64CD\u4F5C"><button data-del="trae|' + esc(a.id) + '">\u5220\u9664</button></td>'
          + '</tr>';
      }).join('') + '</tbody></table>'
    + '<div class="thint">\u70B9\u8D26\u53F7\u540D\u6216\u53F3\u8FB9\u7684\u94C5\u7B14\uFF0C\u53EF\u4EE5\u6539\u5907\u6CE8</div>';
  bindDel();
}

function renderWb(d){
  var box = $('#list-wb');
  var today = bjToday();
  // WorkBuddy \u7684\u5217\u8868\u63A5\u53E3\u53EA\u8FD4\u56DE lastOkDate / lastRun\uFF0C\u8FD9\u91CC\u6309\u5F53\u5929\u73B0\u7B97\u4ECA\u65E5\u72B6\u6001
  d.accounts.forEach(function(a){
    a.signedToday = a.lastOkDate === today;
    a.ranToday = !!a.lastRun && a.lastRun.slice(0,10) === today;
  });
  state.data.wb = d;
  $('#lastRun-wb').textContent = lastRunOf(d.accounts);
  $('#cntWb').textContent = d.accounts.filter(function(a){ return a.signedToday; }).length + '/' + d.accounts.length;
  /* 已封禁计数改由 renderStat 统一统计（含 Trae） */
  var banBox = $('#statBan');

  if(!d.accounts.length){ box.innerHTML = '<div class="empty">\u8FD8\u6CA1\u6709\u8D26\u53F7\uFF0C\u53F3\u4FA7\u626B\u7801\u6DFB\u52A0</div>'; return; }
  box.innerHTML = '<table><thead><tr><th>\u5907\u6CE8</th><th>\u72B6\u6001</th><th>\u8FDE\u7B7E / \u4FDD\u53F7</th><th>\u672C\u6B21</th><th>\u672C\u671F / \u4F59\u989D</th><th>\u4E0A\u6B21\u8FD0\u884C</th><th></th></tr></thead><tbody>'
    + d.accounts.map(function(a){
        var m = msgWb(a);
        var intl = a.region === 'intl';
        var rgn = intl
          ? '<span class="rgn" title="\u56FD\u9645\u7248 www.workbuddy.ai">\u56FD\u9645\u7248</span>'
          : '<span class="rgn" title="\u56FD\u5185\u7248 copilot.tencent.com">\u56FD\u5185\u7248</span>';
        // \u56FD\u9645\u7248\u6CA1\u6709\u8FDE\u7B7E\u6D3B\u52A8\uFF0C\u5217\u610F\u4E49\u6539\u4E3A\u300C\u5DF2\u4FDD\u53F7\u5929\u6570 / \u4F59\u989D\u300D\uFF1B\u8FDE\u7B7E\u5929\u6570\u53D6 growth streak days\uFF0C\u56FD\u5185\u53D6\u7B7E\u5230 streak_days
        var c3 = (a.streak==null ? '\u2014' : a.streak + ' \u5929');
        // \u672C\u6B21\u83B7\u5F97\uFF1Aintl \u53EA\u4FDD\u53F7\u4E0D\u53D1\u79EF\u5206\uFF0C\u56FD\u5185\u53D6 lastCredit\uFF08\u5DF2\u7B7E\u4E5F\u4F1A\u56DE\u586B today_credit\uFF09\u3002
        // \u5FC5\u987B\u9501\u5728\u300C\u4ECA\u5929\u786E\u5B9E\u7B7E\u8FC7\u300D\uFF1A\u5426\u5219\u8DE8\u5929\u540E lastCredit \u8FD8\u662F\u6628\u5929\u7684\u503C\uFF0C
        // \u4F1A\u628A\u6628\u5929\u7684 +100 \u4F2A\u9020\u6210\u4ECA\u5929\u7684\u589E\u91CF\u3002
        var cGain = (!a.signedToday || intl)
          ? '\u2014'
          : (a.lastCredit == null ? '\u2014' : '+' + fmt(a.lastCredit));
        var c4 = intl
          ? (a.total==null ? '\u2014' : fmt(a.total) + (a.plan ? '<div class="hint">' + esc(a.plan) + '</div>' : ''))
          : fmt(a.total);
        var isBan = a.banState === 'banned';
        var isRate = banRateActive(a);
        var bh = banHintWb(a);
        var stampW = isBan ? '<span class="banstamp">\u5DF2\u5C01\u7981</span>'
          : (isRate ? '<span class="banstamp warn">' + '\u5DF2\u9650\u6D41' + '</span>' : '');
        return '<tr' + (isBan ? ' class="ban"' : (isRate ? ' class="rate"' : '')) + '>'
          + '<td class="labcell" data-label="\u5907\u6CE8">' + labCellHtml('wb', a.id, a.label, rgn) + stampW + '</td>'
          + '<td class="st" data-label="\u72B6\u6001">' + tagWb(a)
            + (bh || (m ? '<div class="hint" style="margin:2px 0 0">' + esc(m) + '</div>' : '')) + '</td>'
          + '<td class="num" data-label="' + (intl ? '\u4FDD\u53F7' : '\u8FDE\u7B7E') + '">' + c3 + '</td>'
          + '<td class="num gain" data-label="\u672C\u6B21">' + cGain + '</td>'
          + '<td class="num" data-label="' + (intl ? '\u4F59\u989D' : '\u672C\u671F') + '">' + c4 + '</td>'
          + '<td class="time" data-label="\u4E0A\u6B21\u8FD0\u884C">' + (a.lastRun ? esc(a.lastRun.replace('T',' ').slice(5,16)) : '\u2014') + '</td>'
          + '<td class="ops" data-label="\u64CD\u4F5C"><button data-del="wb|' + esc(a.id) + '">\u5220\u9664</button></td>'
          + '</tr>';
      }).join('') + '</tbody></table>'
    + '<div class="thint">\u70B9\u8D26\u53F7\u540D\u6216\u53F3\u8FB9\u7684\u94C5\u7B14\uFF0C\u53EF\u4EE5\u6539\u5907\u6CE8\uFF1B\u56FD\u9645\u7248\u6BCF\u5929\u53D1\u4E00\u53E5\u8BDD\u4FDD\u6D3B\uFF08\u6BCF\u65E5\u6D3B\u8DC3\u5956\u52B1\uFF09</div>';
  bindDel();
}

function labCellHtml(p, id, label, extra){
  var k = 'data-rename="' + p + '|' + esc(id) + '" data-name="' + esc(label) + '"';
  return '<span class="lab-wrap">'
    + '<span class="lab" ' + k + ' title="\u70B9\u51FB\u4FEE\u6539\u5907\u6CE8">' + esc(label) + '</span>'
    + (extra || '')
    + '<button class="pen" type="button" ' + k + ' title="\u4FEE\u6539\u5907\u6CE8" aria-label="\u4FEE\u6539\u5907\u6CE8">'
    + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h3.6L19 8.6a2.2 2.2 0 0 0-3.1-3.1L4.5 16.9V20z"/></svg>'
    + '</button></span>';
}

/* \u5C31\u5730\u6539\u540D\uFF1A\u628A\u5355\u5143\u683C\u6362\u6210\u8F93\u5165\u6846\uFF0C\u56DE\u8F66/\u5931\u7126\u4FDD\u5B58\uFF0CEsc \u653E\u5F03 */
function startRename(el){
  var td = el.closest('td');
  if(!td || td.querySelector('.lab-edit')) return;
  var parts = el.dataset.rename.split('|');
  var p = parts[0], id = parts[1], old = el.dataset.name || '';
  var chip = td.querySelector('.rgn');            // \u53D6\u6D88\u7F16\u8F91\u65F6\u8981\u628A\u7248\u672C\u5C0F\u6807\u8FD8\u539F\u56DE\u53BB
  var extra = chip ? chip.outerHTML : '';
  td.innerHTML = '<input class="lab-edit" maxlength="40" aria-label="\u5907\u6CE8" ' +
                 'title="\u56DE\u8F66\u4FDD\u5B58\uFF0CEsc \u53D6\u6D88" value="' + esc(old) + '">';
  var input = td.querySelector('.lab-edit');
  input.focus();
  input.select();

  var done = false;
  function restore(){ td.innerHTML = labCellHtml(p, id, old, extra); bindDel(); }
  function finish(save){
    if(done) return;
    done = true;
    var v = input.value.trim();
    if(!save || !v || v === old){ restore(); return; }
    input.disabled = true;
    var url = API_URL.rename[p];
    api(url, { method:'POST', body: JSON.stringify({ id:id, label:v }) })
      .then(function(){ return load(p); })
      .catch(function(e){ showErr(p, e); restore(); });
  }
  input.addEventListener('keydown', function(ev){
    if(ev.key === 'Enter'){ ev.preventDefault(); finish(true); }
    else if(ev.key === 'Escape'){ ev.preventDefault(); finish(false); }
  });
  input.addEventListener('blur', function(){ finish(true); });
}

function bindDel(){
  document.querySelectorAll('[data-del]').forEach(function(b){
    b.onclick = function(){
      var parts = b.dataset.del.split('|');
      var p = parts[0], id = parts[1];
      if(!confirm('\u5220\u9664\u8FD9\u4E2A\u8D26\u53F7\uFF1F')) return;
      var url = API_URL.remove[p];
      api(url, { method:'POST', body: JSON.stringify({ id:id }) })
        .then(function(){
          // \u5220\u5B8C\u5FC5\u987B\u8FDE\u5E26\u4F59\u989D\u4E0E\u8D8B\u52BF\u4E00\u8D77\u5237\u65B0\uFF0C\u5426\u5219\u300C\u5373\u5C06\u8FC7\u671F\u300D\u548C\u8D8B\u52BF\u5361\u7247\u4F1A\u7559\u7740\u5DF2\u5220\u8D26\u53F7
          loadBal(true); loadTrend();
          return load(p);
        })
        .catch(function(e){ showErr(p, e); });
    };
  });

  document.querySelectorAll('[data-rename]').forEach(function(el){
    el.onclick = function(ev){ ev.stopPropagation(); startRename(el); };
  });
}

function renderStat(){
  var loaded = ['trae','wb'].filter(function(k){ return state.data[k]; });
  if(!loaded.length){ $('#statAll').textContent = '\u2014'; scheduleTrend(); return; }
  var all = [];
  var bal = { trae:null, wb:null };
  loaded.forEach(function(k){
    (state.data[k].accounts || []).forEach(function(a){
      all.push(a);
      var v = null;
      if(typeof a.credits === 'number') v = a.credits;
      else if(typeof a.total === 'number') v = a.total;
      else if(typeof a.totalCredit === 'number' && a.totalCredit > 0) v = a.totalCredit;
      if(v !== null) bal[k] = (bal[k] || 0) + v;
    });
  });
  state.bal = bal;
  var signed = all.filter(function(a){
    return a.signedToday === true || (state.today && a.lastOkDate === state.today);
  }).length;
  $('#statAll').textContent = signed + ' / ' + all.length;
  // 顶部「已封禁」要把两个平台一起算：renderWb 不再独占这个计数
  var banCntAll = all.filter(function(a){ return a.banState === 'banned'; }).length;
  var banBoxAll = $('#statBan');
  if(banBoxAll){
    banBoxAll.hidden = banCntAll === 0;
    var bcEl = $('#banCnt');
    if(bcEl) bcEl.textContent = banCntAll;
  }
  // \u4ECA\u65E5\u83B7\u5F97\uFF1A\u53EA\u7D2F\u52A0\u300C\u4ECA\u5929\u786E\u5B9E\u7B7E\u5230\u300D\u7684\u8D26\u53F7\uFF0ClastCredit \u662F\u4E0A\u6B21\u7B7E\u5230\u5FEB\u7167\uFF0C
  // \u4E0D\u9501\u65E5\u671F\u4F1A\u628A\u6628\u5929\u7684\u589E\u91CF\u53CD\u590D\u6EDA\u8FDB\u4ECA\u5929\u3002
  var gain = 0, hasGain = false;
  all.forEach(function(a){
    var st = a.signedToday === true || (state.today && a.lastOkDate === state.today);
    if(!st || a.region === 'intl') return;
    if(typeof a.lastCredit !== 'number') return;
    gain += a.lastCredit; hasGain = true;
  });
  var chipG = $('#statGainChip');
  if(chipG){
    chipG.hidden = !hasGain;
    var el = $('#statGain');
    if(el) el.textContent = '+' + (Math.round(gain*100)/100);
  }
  scheduleTrend();
}

/* ---------------- \u52A0\u8F7D\u4E0E\u7B7E\u5230 ---------------- */

var API_URL = {
  list:  { trae:'/trae/api/list', wb:'/wb/api/list' },
  run:   { trae:'/trae/api/run?force=1', wb:'/wb/api/run?force=1' },
  rename:{ trae:'/trae/api/rename', wb:'/wb/api/rename' },
  remove:{ trae:'/trae/api/accounts/remove', wb:'/wb/api/remove' },
  bancheck:{ trae:'/trae/api/bancheck', wb:'/api/bancheck' },
  name:  { trae:'Trae', wb:'WorkBuddy' }
};

function load(p){
  return api(API_URL.list[p])
    .then(function(d){
      if(d && d.today) state.today = d.today;
      if(p === 'trae') renderTrae(d);
      else if(p === 'wb') renderWb(d);
      renderStat();
    })
    .catch(function(e){ showErr(p, e); renderStat(); });
}

function loadAll(){
  return Promise.all([load('trae'), load('wb')]);
}

/* ---------------- GitHub 更新巡查 / 一键更新 ---------------- */

var UPD_HIDE_KEY = 'upd:hide';

// 拉一次远端状态。失败静默：横幅是附加信息，不能因为它让控制台报错。
function checkUpdate(silent){
  return api('/api/update/check')
    .then(function(d){ renderUpdate(d); return d; })
    .catch(function(e){ if(!silent) console.warn('update check failed', e); return null; });
}

function renderUpdate(d){
  var bar = $('#updBar');
  if(!bar) return;
  state.upd = d || null;
  if(!d || !d.hasUpdate){
    bar.hidden = true;
    document.body.classList.remove('has-upd');
    return;
  }
  // 用户点过「本次先不看」就按 blob 记一次，代码再变会重新提示
  var hiddenKey = localStorage.getItem(UPD_HIDE_KEY) || '';
  if(hiddenKey && hiddenKey === String(d.remoteBlob || '')){
    bar.hidden = true;
    document.body.classList.remove('has-upd');
    return;
  }
  var meta = [];
  if(d.remoteDate){
    var t = new Date(d.remoteDate);
    if(!isNaN(t.getTime())){
      var p2 = function(n){ return (n<10?'0':'')+n; };
      meta.push(t.getFullYear() + '-' + p2(t.getMonth()+1) + '-' + p2(t.getDate()) + ' ' + p2(t.getHours()) + ':' + p2(t.getMinutes()));
    }
  }
  if(d.remoteMsg) meta.push(d.remoteMsg);
  $('#updMeta').textContent = meta.join(' \xB7 ');
  if(d.remoteUrl) $('#updLink').href = d.remoteUrl;
  bar.hidden = false;
  document.body.classList.add('has-upd');
}

function bindUpdateUI(){
  var pull = $('#updPull'), close = $('#updClose');
  if(close) close.addEventListener('click', function(){
    var d = state.upd || {};
    localStorage.setItem(UPD_HIDE_KEY, String(d.remoteBlob || '1'));
    renderUpdate(null);
  });
  if(!pull) return;
  pull.addEventListener('click', function(){
    var old = pull.textContent;
    pull.disabled = true;
    pull.textContent = '\u66F4\u65B0\u4E2D\u2026';
    api('/api/update/pull', { method:'POST', body:'{}' })
      .then(function(d){
        if(!d || !d.ok) throw new Error((d && d.error) || '\u66F4\u65B0\u5931\u8D25');
        pull.textContent = '\u5DF2\u66F4\u65B0\uFF0C\u5237\u65B0\u4E2D\u2026';
        setTimeout(function(){ location.reload(); }, 900);
      })
      .catch(function(e){
        pull.disabled = false;
        pull.textContent = old;
        alert('\u4E00\u952E\u66F4\u65B0\u5931\u8D25\uFF1A' + (e && e.message || e) + '\\n\u53EF\u4EE5\u5230 GitHub \u4ED3\u5E93\u624B\u52A8\u62C9\u53D6\u6700\u65B0 worker.js \u540E\u91CD\u65B0\u90E8\u7F72\u3002');
      });
  });
}

function runOne(p){
  var btns = document.querySelectorAll('[data-run="' + p + '"]');
  btns.forEach(function(b){ b.disabled = true; b.textContent = '\u7B7E\u5230\u4E2D\u2026'; });
  showErr(p, '');
  return api(API_URL.run[p], { method:'POST', body:'{}' })
    .then(function(d){
      var bad = (d.results || []).filter(function(r){ return r.state==='error' || r.state==='token_dead'; });
      if(bad.length) showErr(p, bad.map(function(r){ return r.label + ': ' + r.msg; }).join('\\n'));
      return load(p);
    })
    .catch(function(e){ showErr(p, e); })
    .then(function(){
      btns.forEach(function(b){ b.disabled = false; b.textContent = '\u7ACB\u5373\u7B7E\u5230'; });
    });
}

function runAll(){
  var btn = $('#runAll');
  btn.disabled = true; btn.textContent = '\u7B7E\u5230\u4E2D\u2026';
  showErr('trae',''); showErr('wb','');
  api('/api/run-all?force=1', { method:'POST', body:'{}' })
    .then(function(d){
      var lines = [];
      ['trae','wb'].forEach(function(k){
        var r = d[k] || {};
        if(r.error){ lines.push(API_URL.name[k] + ': ' + r.error); return; }
        (r.results || []).forEach(function(x){
          if(x.state==='error' || x.state==='token_dead') lines.push(x.label + ': ' + x.msg);
          // 上游签到成功但本地没存下来：必须告知，否则刷新后记录会「消失」。
          else if(x.saved===false) lines.push(x.label + ': 已签到，但本地记录未保存（KV 写入额度耗尽，明天自动恢复）');
        });
      });
      if(lines.length){
        showErr('trae', lines.join('\\n'));
      }
      return loadAll();
    })
    .catch(function(e){ showErr('trae', e); })
    .then(function(){ btn.disabled = false; btn.textContent = '\u5168\u90E8\u7B7E\u5230'; });
}

/* ---------------- \u5269\u4F59\u79EF\u5206\u8D8B\u52BF ---------------- */

var TREND_LABEL = { trae:'Trae', wb:'WorkBuddy' };
var ACC_COLORS = ['#2fd07e','#5b9cff','#f5a623','#e05c8a','#9a6bff','#21c0d0','#ff7a59','#4ecdc4'];
var trendTimer = null;

function trendSparkBal(vals){
  // \u70B9\u7684\u6A2A\u5750\u6807\u6309\u5B83\u5728\u5386\u53F2\u91CC\u7684\u771F\u5B9E\u4F4D\u7F6E\u7B97\uFF0C\u800C\u4E0D\u662F\u201C\u753B\u7684\u7B2C\u51E0\u4E2A\u70B9\u201D\u3002
  // \u5426\u5219\u65B0\u589E\u8D26\u53F7\uFF08\u524D\u51E0\u5929\u6CA1\u6570\u636E\uFF09\u66F2\u7EBF\u4F1A\u4ECE\u6700\u5DE6\u8FB9\u753B\u8D77\uFF0C
  // \u548C\u6A2A\u8F74\u65E5\u671F\u5BF9\u4E0D\u4E0A\uFF0C\u51E0\u5F20\u5361\u4E5F\u65E0\u6CD5\u6A2A\u5411\u6BD4\u8F83\u3002
  var pts = [], carry = null, n = vals.length;
  for(var i = 0; i < n; i++){
    var v = vals[i];
    v = (v === null || v === undefined) ? null : Number(v);
    if(v !== null && isFinite(v)){ carry = v; }
    else if(carry !== null){ v = carry; }
    else { continue; }   // \u8FD8\u6CA1\u6709\u4EFB\u4F55\u6570\u636E\uFF1A\u8FD9\u4E2A\u65E5\u671F\u5C31\u7559\u7A7A\uFF0C\u4F46\u4E0D\u538B\u7F29\u524D\u9762\u7684\u4F4D\u7F6E
    pts.push({ i: i, v: v });
  }
  if(!pts.length) return '';
  var W = 260, H = 50, PAD = 4;
  // \u6A2A\u5750\u6807\u94FA\u6EE1\u8BE5\u8D26\u53F7\u81EA\u5DF1\u7684\u6570\u636E\u533A\u95F4\uFF08pts[0] \u5230 pts[\u672B] \uFF09\uFF0C
  // \u800C\u4E0D\u662F\u7528\u5168\u5386\u53F2\u957F\u5EA6\u3002\u5426\u5219\u65B0\u8D26\u53F7\uFF0811 \u5929\u91CC\u53EA\u6709 2 \u5929\u6570\u636E\uFF09
  // \u4F1A\u88AB\u538B\u5728\u6700\u53F3\u8FB9 10% \u7684\u5BBD\u5EA6\u91CC\uFF0C\u770B\u8D77\u6765\u5C31\u662F\u4E00\u6761\u7EC6\u7EBF\uFF0C\u8D77\u4E0D\u5230\u4EFB\u4F55\u4F5C\u7528\u3002
  // \u6A2A\u8F74\u6807\u7B7E\u540C\u6B65\u6539\u6210\u8BE5\u8D26\u53F7\u81EA\u5DF1\u7684\u8D77\u6B62\u65E5\u671F\uFF0C\u4E0D\u4F5C\u5047\u3002
  var i0 = pts[0].i, i1 = pts[pts.length - 1].i, span = i1 - i0;
  function xAt(i){ return span <= 0 ? W / 2 : ((i - i0) / span) * W; }
  // \u56FE\u5F62\u7528 preserveAspectRatio="none" \u6A2A\u5411\u62C9\u6EE1\uFF0C\u6240\u4EE5 <circle> \u4F1A\u88AB\u62C9\u6210\u692D\u5706\u3002
  // \u6539\u7528\u96F6\u957F\u5EA6\u7EBF\u6BB5 + round \u7AEF\u5E3D\uFF0C\u5E76\u52A0 vector-effect="non-scaling-stroke"\uFF0C
  // \u5F84\u5411\u5C3A\u5BF8\u6309\u5C4F\u5E55\u50CF\u7D20\u8BA1\u7B97\uFF0C\u56E0\u6B64\u59CB\u7EC8\u662F\u6B63\u5706\u3002
  function dot(cx, cy, r){
    return '<line x1="' + cx + '" y1="' + cy + '" x2="' + (Number(cx) + 0.01).toFixed(2) + '" y2="' + cy + '"'
      + ' stroke="currentColor" stroke-width="' + (r * 2) + '" stroke-linecap="round" vector-effect="non-scaling-stroke"></line>';
  }
  // \u5355\u70B9\uFF1A\u4EC5\u753B\u4E00\u4E2A\u8D77\u59CB\u70B9\uFF0C\u63D0\u793A\u4ECE\u4ECA\u5929\u5F00\u59CB\u8BB0\u5F55
  if(pts.length === 1){
    var cx = xAt(pts[0].i).toFixed(1), cy = (H / 2).toFixed(1);
    return '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">'
      + '<line x1="' + PAD + '" y1="' + (H / 2).toFixed(1) + '" x2="' + (W - PAD) + '" y2="' + (H / 2).toFixed(1) + '" stroke="currentColor" stroke-opacity="0.14" stroke-width="1" stroke-dasharray="3 4"></line>'
      + dot(cx, cy, 3.2)
      + '</svg>';
  }
  var max = -Infinity, min = Infinity;
  pts.forEach(function(p){ if(p.v > max) max = p.v; if(p.v < min) min = p.v; });
  if(max === min){ max += 1; min = Math.max(0, min - 1); }
  var xy = pts.map(function(p){
    var x = xAt(p.i);
    var ratio = (p.v - min) / (max - min);
    var y = H - PAD - ratio * (H - PAD * 2);
    return [x.toFixed(1), y.toFixed(1)];
  });
  var line = xy.map(function(p){ return p[0] + ',' + p[1]; }).join(' ');
  var area = 'M' + xy[0][0] + ',' + (H - PAD) + ' L' + line + ' L' + xy[xy.length - 1][0] + ',' + (H - PAD) + ' Z';
  var last = xy[xy.length - 1];
  return '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">'
    + '<path d="' + area + '" fill="currentColor" fill-opacity="0.10" stroke="none"></path>'
    + '<polyline points="' + line + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"'
    + ' stroke-linecap="round" vector-effect="non-scaling-stroke"></polyline>'
    + dot(last[0], last[1], 2.6)
    + '</svg>';
}

function renderTrend(d){
  var grid = $('#trendGrid');
  if(!grid) return;
  var series = (d && d.series) || {};
  var today = (d && d.today) || '';
  // \u6BCF\u4E2A\u8D26\u53F7\u4E00\u5F20\u5361\uFF1A\u66F2\u7EBF\u753B\u8BE5\u8D26\u53F7\u81EA\u5DF1\u7684\u5269\u4F59\u79EF\u5206\u3002
  // \u8D26\u53F7\u5217\u8868\u4EE5\u5B9E\u65F6\u5217\u8868\u4E3A\u51C6\uFF08\u521A\u6DFB\u52A0\u7684\u8D26\u53F7\u5386\u53F2\u91CC\u8FD8\u6CA1\u6709\uFF09\uFF1B
  // \u5386\u53F2 accs \u4ECE 2026-12-03 \u8D77\u624D\u5199\u5165\uFF0C\u6240\u4EE5\u8001\u8D26\u53F7\u524D\u51E0\u5929\u8FD8\u662F\u7A7A\u7684\u3002
  // \u8FD9\u79CD\u60C5\u51B5\u4E0D\u9020\u5047\u6570\u636E\uFF1A\u6709\u51E0\u4E2A\u70B9\u753B\u51E0\u4E2A\u70B9\uFF0C\u5B57\u5E55\u5982\u5B9E\u8BF4\u660E\u3002
  var html = '';
  var ci = 0;
  var maxDays = 0;
  var dataAcc = state.data || {};
  ['trae','wb'].forEach(function(k){
    var log = series[k] || [];
    if(log.length > maxDays) maxDays = log.length;
    var accs = (dataAcc[k] && dataAcc[k].accounts) || [];
    // \u53EA\u6709"\u5217\u8868\u8FD8\u6CA1\u52A0\u8F7D"\u624D\u56DE\u9000\u5386\u53F2\u3002\u5217\u8868\u5DF2\u52A0\u8F7D\u4F46\u4E3A\u7A7A = \u8D26\u53F7\u5168\u5220\u5149\u4E86\uFF0C
    // \u8FD9\u65F6\u56DE\u9000\u5386\u53F2\u4F1A\u628A\u5DF2\u5220\u8D26\u53F7\u590D\u6D3B\u6210\u8D8B\u52BF\u5361\uFF0C\u5FC5\u987B\u4EC0\u4E48\u90FD\u4E0D\u753B\u3002
    var loaded = !!(dataAcc[k] && Array.isArray(dataAcc[k].accounts));
    if(!loaded){
      // \u5B9E\u65F6\u5217\u8868\u8FD8\u6CA1\u56DE\u6765\u65F6\uFF0C\u9000\u56DE\u7528\u5386\u53F2\u91CC\u51FA\u73B0\u8FC7\u7684\u8D26\u53F7\uFF0C\u514D\u5F97\u5361\u7247\u7A7A\u4E00\u7247
      var seenIds = {};
      for(var i2 = 0; i2 < log.length; i2++){
        var l2 = (log[i2] && log[i2].accs && log[i2].accs.length) ? log[i2].accs : [];
        for(var j2 = 0; j2 < l2.length; j2++){
          var it2 = l2[j2];
          if(!it2 || typeof it2 !== 'object') continue;
          var id2 = String(it2.id || '');
          if(id2 && !seenIds[id2]){ seenIds[id2] = 1; accs = accs.concat([{ id: id2, label: it2.label || id2 }]); }
        }
      }
    }
    if(!accs.length) return;
    accs.forEach(function(a){
      var id = String(a.id || '');
      var cur = (k === 'trae' ? a.credits : a.total);
      if(cur === void 0) cur = null;
      // \u6309\u8D26\u53F7 id \u4ECE\u6BCF\u5929\u7684 accs \u91CC\u53D6\u81EA\u5DF1\u7684\u4F59\u989D
      var own = [];
      var hit = 0;
      // \u8BB0\u4E0B\u4ECA\u5929\u5728 log \u91CC\u7684\u4F4D\u7F6E\uFF08\u4E0D\u5047\u8BBE\u5B83\u5728\u672B\u5C3E\uFF0C\u5386\u53F2\u4E07\u4E00\u4E71\u5E8F\u4E5F\u80FD\u5BF9\u5F97\u4E0A\uFF09
      var todayIdx = -1;
      for(var i = 0; i < log.length; i++){
        var e = log[i];
        if(e && today && String(e.d || '') === String(today)) todayIdx = i;
        var list = (e && e.accs && e.accs.length) ? e.accs : [];
        var m = null;
        for(var j = 0; j < list.length; j++){
          var it = list[j];
          if(it && typeof it === 'object' && String(it.id || '') === id){ m = it; break; }
        }
        if(m && typeof m.bal === 'number'){ own.push(m.bal); hit++; }
        else own.push(null);
      }
      // \u4ECA\u5929\u7684\u5FEB\u7167\u5DF2\u7ECF\u5728\u91CC\u9762\u4E86\uFF0C\u5C31\u7528\u5B9E\u65F6\u4F59\u989D\u66FF\u6362\u90A3\u4E00\u70B9\uFF08\u66F4\u65B0\uFF09\uFF0C
      // \u4E0D\u80FD\u518D push \u4E00\u4E2A \u2014\u2014 \u5426\u5219\u540C\u4E00\u5929\u4F1A\u51FA\u73B0\u4E24\u4E2A\u70B9\uFF0C\u753B\u51FA\u6765\u7684\u201C\u8D77\u4F0F\u201D\u662F\u5047\u7684\u3002
      if(cur !== null){
        if(todayIdx >= 0 && todayIdx < own.length){ own[todayIdx] = cur; }
        else { own.push(cur); }
      }
      // \u6309\u8D26\u53F7\u7684\u5386\u53F2\u4ECE 2026-12-03 \u624D\u5F00\u59CB\u8BB0\u5F55\uFF0C\u524D\u51E0\u5929\u53EA\u6709 1 \u4E2A\u70B9\u3002
      // \u4E0D\u62FF\u5E73\u53F0\u5408\u8BA1\u51D1\u6570\uFF08\u90A3\u6837\u6BCF\u5F20\u5361\u90FD\u957F\u4E00\u6837\uFF0C\u770B\u7740\u50CF\u91CD\u590D\u7684\u5047\u56FE\uFF09\uFF0C
      // \u6709\u51E0\u4E2A\u70B9\u753B\u51E0\u4E2A\u70B9\uFF0C\u5B57\u5E55\u5982\u5B9E\u8BF4\u660E\u3002
      var vals = own;
      var sub;
      if(hit >= 2){
        // \u5B57\u5E55\u91CC\u7684\u5929\u6570\u7528\u8BE5\u8D26\u53F7\u81EA\u5DF1\u7684\u771F\u5B9E\u70B9\u6570\uFF0C\u4E0D\u80FD\u62FF\u5168\u5386\u53F2\u957F\u5EA6\uFF08\u65B0\u8D26\u53F7\u53EA\u6709 2 \u5929\u5374\u5199\u201C\u8FD1 7 \u5929\u201D\u5C31\u662F\u5047\u7684\uFF09
        // \u4F46\u4E5F\u4E0D\u80FD\u4E00\u5F8B\u5199\u201C\u771F\u5B9E\u8D77\u4F0F\u201D\uFF1A\u4F59\u989D\u6CA1\u53D8\u5316\u65F6\u66F2\u7EBF\u662F\u5E73\u7684\uFF0C
        // \u8BF4\u201C\u8D77\u4F0F\u201D\u5C31\u662F\u628A\u5E73\u7EBF\u8BF4\u6210\u6CE2\u52A8\uFF0C\u770B\u56FE\u7684\u4EBA\u4F1A\u4EE5\u4E3A\u6570\u636E\u51FA\u4E86\u95EE\u9898\u3002
        var changed = false;
        for(var i4 = 1; i4 < own.length; i4++){
          var pv = own[i4], qv = own[i4 - 1];
          if(pv === null || pv === void 0 || qv === null || qv === void 0) continue;
          if(Math.abs(Number(pv) - Number(qv)) >= 0.05){ changed = true; break; }
        }
        sub = changed ? ('\u8FD1 ' + hit + ' \u5929\u771F\u5B9E\u8D77\u4F0F') : ('\u8FD1 ' + hit + ' \u5929 \xB7 \u4F59\u989D\u672A\u53D8');
      } else if(hit === 1){
        sub = '\u4ECE\u4ECA\u5929\u8D77\u8BB0\u5F55 \xB7 \u6BCF\u65E5\u7B7E\u5230\u540E\u81EA\u52A8\u7D2F\u79EF';
      } else {
        sub = '\u6570\u636E\u7D2F\u79EF\u4E2D \xB7 \u6BCF\u65E5\u7B7E\u5230\u540E\u81EA\u52A8\u8BB0\u5F55';
      }
      var lastBal = null;
      for(var q = vals.length - 1; q >= 0; q--){ if(vals[q] !== null && vals[q] !== void 0){ lastBal = vals[q]; break; } }
      // \u5927\u6570\u5B57\u59CB\u7EC8\u7528\u8D26\u53F7\u81EA\u5DF1\u7684\u5B9E\u65F6\u4F59\u989D\uFF0C\u4E0D\u8DDF\u7740\u66F2\u7EBF\u8DD1
      var big = (cur !== null) ? cur : lastBal;
      var color = ACC_COLORS[ci++ % ACC_COLORS.length];
      // \u6A2A\u8F74\u6807\u7B7E\u7528\u8BE5\u8D26\u53F7\u81EA\u5DF1\u7684\u8D77\u6B62\u65E5\u671F\uFF08\u4E0E\u66F2\u7EBF\u94FA\u6EE1\u7684\u533A\u95F4\u4E00\u81F4\uFF09\uFF0C
      // \u4E0D\u80FD\u7528 log[0].d\uFF1A\u90A3\u662F\u5E73\u53F0\u6700\u65E9\u7684\u4E00\u5929\uFF0C\u8BE5\u8D26\u53F7\u5148\u524D\u6839\u672C\u6CA1\u6570\u636E\u3002
      var firstD = '', lastD = today ? today.slice(5) : '';
      for(var i3 = 0; i3 < own.length; i3++){
        if(own[i3] !== null && own[i3] !== void 0){
          if(!firstD) firstD = (log[i3] && log[i3].d) ? String(log[i3].d).slice(5) : '';
          lastD = (log[i3] && log[i3].d) ? String(log[i3].d).slice(5) : lastD;
        }
      }
      html += '<div class="tcell acc" style="color:' + color + '">'
        + '<div class="th"><span class="tpf">' + (TREND_LABEL[k] || k) + '</span><span class="tname">' + esc(a.label || a.id || '') + '</span></div>'
        + '<div class="tv">' + (big == null ? '\u2014' : esc(balNum(big))) + '<span class="u">\u5269\u4F59\u79EF\u5206</span></div>'
        + '<div class="tsub">' + sub + '</div>'
        + trendSparkBal(vals)
        + '<div class="taxis"><span>' + firstD + '</span><span>' + lastD + '</span></div>'
        + '</div>';
    });
  });
  if(!html) html = '<div class="tempty">\u6682\u65E0\u8D26\u53F7\uFF1A\u5148\u5728\u4E24\u4E2A\u5E73\u53F0\u6DFB\u52A0\u8D26\u53F7</div>';
  grid.innerHTML = html;
  if($('#trendMeta')){
    var n = maxDays || Math.max.apply(null, ['trae','wb'].map(function(k){ return (series[k] || []).length; }));
    var nt = (d && d.notify) || null;
    var tail = '';
    if(nt && nt.ts){
      var hh = new Date(nt.ts).toTimeString().slice(0,5);
      tail = ' \xB7 \u901A\u77E5 ' + hh + (nt.skipped ? ' \u8DF3\u8FC7' : (nt.ok ? ' \u5DF2\u53D1' : ' \u5931\u8D25'));
    }
    $('#trendMeta').textContent = '\u8FD1 ' + n + ' \u5929 \xB7 ' + (today ? today.slice(5) : '') + tail;
  }
}

var BAL_NAME = { trae:'Trae', wb:'WorkBuddy' };

// \u9875\u9762\u4FA7\u7684\u5269\u4F59\u65F6\u95F4\u683C\u5F0F\u5316\u3002
// worker \u4FA7\u4E5F\u6709\u4E00\u4EFD fmtLeft\uFF08\u901A\u77E5\u6587\u672C\u7528\uFF09\uFF0C\u4F46\u90A3\u4E2A\u5728\u6A21\u5757\u4F5C\u7528\u57DF\uFF0C
// \u8FD9\u91CC\u662F\u6D4F\u89C8\u5668\u91CC\u6267\u884C\u7684\u811A\u672C\uFF0C\u5FC5\u987B\u81EA\u5DF1\u5B9A\u4E49\u4E00\u4EFD\u3002\u4E24\u8FB9\u884C\u4E3A\u5FC5\u987B\u4E00\u81F4\u3002
/* ---------------- 剩余时间：必须从绝对到期时间戳实时算 ----------------
 * 服务端返回的 days 是「算那一刻」的静态快照，还被舍入到 2 位小数（±7 分钟误差）。
 * 页面挂着不动时它永远不会走：03:28 打开看到「剩余 14 天 3 小时」，05:00 还是这句。
 * 所以只要行/包带着到期时间戳（expireAt / exp），就用它和 Date.now() 现算；
 * 只有拿不到时间戳时才退回服务端的 days。 */
function expMs(exp){
  var n = Number(exp);
  if(!n || !isFinite(n)) return 0;
  // 上游有的给秒、有的给毫秒：1e12 是分界（2001-09 之后的毫秒值都大于它）
  return n > 1e12 ? n : n * 1e3;
}

// 剩余毫秒 → 真实可读文案。向下取整到分钟：剩余时间宁少报不多报。
function fmtLeftMs(ms){
  if(typeof ms !== 'number' || !isFinite(ms)) return '';
  if(ms <= 0) return '已过期';
  var totalMin = Math.floor(ms / 60000);
  var d = Math.floor(totalMin / 1440);
  var h = Math.floor((totalMin % 1440) / 60);
  var m = totalMin % 60;
  if(d > 365) return '长期';
  if(d >= 1) return h ? (d + ' 天 ' + h + ' 小时') : (d + ' 天');
  if(h >= 1) return m ? (h + ' 小时 ' + m + ' 分') : (h + ' 小时');
  if(m >= 1) return m + ' 分钟';
  return '即将到期';
}

// 某个到期时刻的实时剩余文案；拿不到时间戳返回空串
function leftOf(exp){
  var t = expMs(exp);
  if(!t) return '';
  return fmtLeftMs(t - Date.now());
}

// 账号行的实时剩余文案；返回 null 表示没有到期时间戳，交给上层兜底
// 两个到期时刻 -> 紧凑区间文案（左=开始掉分，右=彻底归零）。
// 单位统一成「天」，否则「18 天 7 小时->30 天 19 小时」会把余额行撑破。
// 毫秒 -> 单一「N 天」文案。行内只放一个数，详情放展开区。
function shortDays(ms){
  if(typeof ms !== 'number' || !isFinite(ms)) return '';
  var d = Math.floor(ms / 864e5);
  if(d >= 1) return d + ' 天';
  return fmtLeftMs(ms);
}

function compactSpan(earlyMs, lateMs){
  var e = Math.floor(earlyMs / 864e5);
  var l = Math.floor(lateMs / 864e5);
  var eTxt = e >= 1 ? (e + ' 天') : fmtLeftMs(earlyMs);
  var lTxt = l >= 1 ? (l + ' 天') : fmtLeftMs(lateMs);
  if(eTxt === lTxt) return lTxt;
  return eTxt + '→' + lTxt;
}

function liveExpText(r){
  var t = expMs(r && r.expireAt);
  if(!t) return null;
  var ms = t - Date.now();
  var days = ms / 864e5;
  if(days <= 0) return ['已过期', ' bad'];
  if(days > 365) return ['长期', ''];
  var tier = '';
  if(days <= 3) tier = ' bad';
  else if(days <= 15) tier = ' warn';
  var txt = shortDays(ms);
  var lt = expMs(r && r.lastExpireAt);
  if(lt){
    var lms = lt - Date.now(), ldays = lms / 864e5;
    // 一年内还有更晚的一批：写成区间，两头都不骗人
    if(ldays > days + 0.05 && ldays <= 365) return [shortDays(ms), tier];
  }
  return [txt, tier];
}

function fmtLeft(days){
  if(typeof days !== 'number' || !isFinite(days)) return '';
  if(days <= 0) return '\u5DF2\u8FC7\u671F';
  if(days > 365) return '\u957F\u671F';
  var totalMin = Math.floor(days * 1440);
  var d = Math.floor(totalMin / 1440);
  var h = Math.floor((totalMin % 1440) / 60);
  var m = totalMin % 60;
  if(d >= 1) return h ? (d + ' \u5929 ' + h + ' \u5C0F\u65F6') : (d + ' \u5929');
  if(h >= 1) return m ? (h + ' \u5C0F\u65F6 ' + m + ' \u5206') : (h + ' \u5C0F\u65F6');
  if(m >= 1) return m + ' \u5206\u949F';
  return '\u5373\u5C06\u5230\u671F';
}

function balNum(v){
  // \u975E\u6570\u5B57\u4E0D\u80FD\u539F\u6837\u900F\u4F20\uFF1A\u63A5\u53E3\u4E00\u65E6\u8FD4\u56DE\u5B57\u7B26\u4E32\uFF0C
  // \u5C31\u4F1A\u628A HTML \u6CE8\u5165\u5E26\u8FDB\u9875\u9762\uFF08\u8D26\u53F7\u540D\u8D70\u4E86 esc\uFF0C\u4F59\u989D\u6CA1\u8D70\uFF09\u3002
  if(typeof v !== 'number' || !isFinite(v)) return '';
  var r = Math.abs(v - Math.round(v)) < 0.05 ? Math.round(v) : Math.round(v * 10) / 10;
  return (r === 0 ? 0 : r);
}

function balDate(r){
  if(!r.expireAt) return '';
  if(typeof r.expireAt === 'number'){

    // \u5230\u671F\u65F6\u95F4\u8981\u5E26\u65F6\u5206\uFF1A\u53EA\u7ED9\u65E5\u671F\u65F6\uFF0C\u7528\u6237\u5F88\u96BE\u5224\u65AD\u300C\u4ECA\u5929\u5230\u671F\u300D\u5230\u5E95\u662F\u4ECA\u5929\u51E0\u70B9\uFF0C
    // \u800C\u771F\u6B63\u5F71\u54CD\u53EF\u7528\u6027\u7684\u5C31\u662F\u90A3\u4E2A\u65F6\u5206\u3002
    return bjDateTime(r.expireAt);
  }
  return String(r.expireAt).slice(0, 16);
}

// \u4E3B\u663E\u793A\u7684\u300C\u5269\u4F59 N \u5929\u300D= \u6700\u65E9\u4E00\u6279\u8FD8\u6709\u4F59\u989D\u7684\u5305\u5230\u671F\uFF08\u5C31\u662F\u771F\u6B63\u5F00\u59CB\u6389\u79EF\u5206\u7684\u90A3\u5929\uFF09\uFF1B
// \u4E00\u5E74\u5185\u6700\u665A\u4E00\u6279\u5355\u72EC\u5B58\u5728 lastExpireAt\uFF0C\u60AC\u6D6E\u91CC\u7ED9\u51FA\uFF0C\u5426\u5219\u7528\u6237\u4F1A\u4EE5\u4E3A\u4E00\u4E2A\u6708\u540E\u5230\u671F\u7684\u4F59\u989D\u4E0B\u5468\u5C31\u6CA1\u4E86\u3002
function balLastDate(r){
  var v = r && r.lastExpireAt;
  if(!v) return '';
  if(typeof v === 'number'){
    return bjDateTime(v);
  }
  return String(v).slice(0, 16);
}

// \u4E00\u4E2A\u8D26\u53F7\u7684\u79EF\u5206\u5F80\u5F80\u5206\u51E0\u6279\u5230\u671F\uFF0C\u5355\u5199\u300C\u5269 7 \u5929\u300D\u4F1A\u8BA9\u4EBA\u4EE5\u4E3A\u5168\u90E8\u4F59\u989D 7 \u5929\u540E\u6CA1\uFF0C
// \u5355\u5199\u300C\u5269 31 \u5929\u300D\u53C8\u4F1A\u8BA9\u4EBA\u4EE5\u4E3A\u4E0B\u5468\u4E0D\u4F1A\u6389\u79EF\u5206\u3002\u6709\u4E24\u6279\u4EE5\u4E0A\u5C31\u5199\u6210\u533A\u95F4\uFF0C\u4E24\u5934\u90FD\u4E0D\u9A97\u4EBA\u3002
// \u65F6\u95F4\u5FC5\u987B\u662F\u771F\u5B9E\u5269\u4F59\uFF08\u5929+\u5C0F\u65F6\uFF09\uFF0C\u4E0D\u80FD\u518D\u53D6\u6574\u6210\u6574\u5929\uFF1A
// \u539F\u6765 Math.ceil \u628A 14.37 \u5929\u8BF4\u6210\u300C\u5269 15 \u5929\u300D\uFF0C\u7528\u6237\u6309 15 \u5929\u6392\u8BA1\u5212\uFF0C\u7B2C 15 \u5929\u4E00\u65E9\u79EF\u5206\u5C31\u6CA1\u4E86\u3002
function balExpText(r){
  // 有绝对到期时刻就以「现在」为准，服务端的 days 只做兜底
  var live = liveExpText(r);
  if(live) return live;
  var d = (typeof r.days === 'number' && isFinite(r.days)) ? r.days : null;
  var ld = (typeof r.lastDays === 'number' && isFinite(r.lastDays)) ? r.lastDays : null;
  if(d !== null && d <= 0) return ['\u5DF2\u8FC7\u671F', ' bad'];
  if(d !== null && d > 365) return ['\u957F\u671F', ''];
  var txt = fmtLeft(d !== null ? d : null);
  var tier = '';
  if(d !== null && d <= 3) tier = ' bad';
  else if(d !== null && d <= 15) tier = ' warn';
  if(d !== null && ld !== null && ld > d + 0.05 && ld <= 365){
    return [txt + '\u2192' + fmtLeft(ld), tier];
  }
  if(txt) return [txt, tier];
  if(r.expireAt) return [String(r.expireAt).slice(5,10) + ' \u5230\u671F', ''];
  return ['\u2014', ''];
}

// \u5F53\u524D\u5B9E\u65F6\u8D26\u53F7 id \u96C6\u5408\uFF1A\u7528\u4E8E\u8FC7\u6EE4\u300C\u4F59\u989D\u7F13\u5B58 / \u5386\u53F2\u5FEB\u7167\u300D\u91CC\u5DF2\u5220\u8D26\u53F7\u7684\u6B8B\u7559\u6570\u636E\u3002
// \u8FD4\u56DE null \u8868\u793A\u5B9E\u65F6\u5217\u8868\u8FD8\u6CA1\u56DE\u6765\uFF0C\u6B64\u65F6\u4E0D\u8FC7\u6EE4\uFF0C\u907F\u514D\u628A\u771F\u5B9E\u8D26\u53F7\u4E5F\u8BEF\u5220\u3002
function aliveIds(k){
  var d = state.data && state.data[k];
  if(!d || !Array.isArray(d.accounts)) return null;
  var m = {};
  d.accounts.forEach(function(a){ if(a && a.id) m[String(a.id)] = 1; });
  return m;
}

function balToggle(el){
  var det = el && el.nextElementSibling;
  if(det && det.className === 'bal-det'){
    det.hidden = !det.hidden;
    // 记下展开状态：定时重算剩余时间会重建 innerHTML，不能把用户展开的明细收起来
    var k = (el && el.dataset && el.dataset.k) || '';
    if(k){
      state.balOpen = state.balOpen || {};
      if(det.hidden) delete state.balOpen[k]; else state.balOpen[k] = 1;
    }
  }
}


/* ---------------- 绉垎鍒版湡鎻愰啋锛堟寜鍖呭垪鍑猴級 ---------------- */
var EXPIRY_DAYS_UI = 15;
var EXPIRY_URGENT_DAYS = 3;
var EXPIRY_SOON_DAYS = 15;

// 到期时刻是绝对值，展示必须固定按 UTC+8，不能跟着客户端时区漂。
// 原来用 getHours()/getDate()：浏览器在 UTC 时所有到期时间都会早 8 小时。
function bjParts(ms){
  var d = new Date(Number(ms) + 8 * 36e5);
  var p2 = function(n){ return (n < 10 ? '0' : '') + n; };
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(),
    hh: d.getUTCHours(), mm: d.getUTCMinutes(), p2: p2 };
}
function bjDateTime(ms){
  var t = bjParts(ms);
  return t.y + '-' + t.p2(t.m) + '-' + t.p2(t.d) + ' ' + t.p2(t.hh) + ':' + t.p2(t.mm);
}
function bjTime(ms){
  var t = bjParts(ms);
  return t.p2(t.hh) + ':' + t.p2(t.mm);
}

function fmtMdLocal(ts){
  if(!ts) return "";
  var ms = expMs(ts);
  if(!ms) return "";
  var t = bjParts(ms);
  return t.m + "\u6708" + t.d + "\u65E5";
}

function renderExpiry(d){
  var box = $('#expSummary');
  if(!box) return;
  var pf = (d && d.platforms) || {};
  var packs = [];
  ['trae','wb'].forEach(function(k){
    var p = pf[k] || {};
    var alive = aliveIds(k);
    (p.rows || []).forEach(function(r){
      if(!r || r.err) return;
      // \u5DF2\u5220\u8D26\u53F7\u7684\u6B8B\u7559\u884C\u4E0D\u80FD\u8FDB\u300C\u5373\u5C06\u8FC7\u671F\u300D
      if(alive && r.id && !alive[String(r.id)]) return;
      var list = Array.isArray(r.packs) ? r.packs : [];
      if(!list.length && typeof r.remain === 'number' && r.remain > 0
         && typeof r.days === 'number'){
        list = [{ name: String(r.note || 'credits'), left: r.remain, days: r.days, exp: r.expireAt }];
      }
      // 拿不到 packs 但有绝对到期时刻的账号：同样按实时值判断
      if(!list.length && expMs(r.expireAt) && typeof r.remain === 'number' && r.remain > 0){
        list = [{ name: String(r.note || 'credits'), left: r.remain, days: null, exp: r.expireAt }];
      }
      list.forEach(function(pk){
        if(!pk) return;
        var left = Number(pk.left);
        // 有绝对到期时刻就以「现在」为准：快照里的 days 会过期，也会因 2 位小数舍入而失真
        var e = pk.exp || r.expireAt;
        var ems = expMs(e);
        var days = ems ? (ems - Date.now()) / 864e5 : (typeof pk.days === 'number' ? pk.days : null);
        if(!(left > 0)) return;
        if(days === null || days > EXPIRY_DAYS_UI) return;
        packs.push({
          pf: k,
          acct: String(r.label || '?'),
          name: String(pk.name || '\u79EF\u5206\u5305'),
          left: Math.round(left*100)/100,
          days: days,
          exp: pk.exp || r.expireAt
        });
      });
    });
  });

  if(!packs.length){ box.className = 'exp-strip'; box.innerHTML = ''; return; }

  packs.sort(function(a,b){
    if(a.days !== b.days) return a.days - b.days;
    return b.left - a.left;
  });

  var grand = packs.reduce(function(s,x){ return s + x.left; }, 0);
  var lostAll = packs.filter(function(x){ return x.days < 0; })
                     .reduce(function(s,x){ return s + x.left; }, 0);
  var riskN = packs.filter(function(x){ return x.days <= EXPIRY_SOON_DAYS; }).length;
  var acctN = {};
  packs.forEach(function(x){ acctN[x.pf + '|' + x.acct] = 1; });
  var acctCount = Object.keys(acctN).length;

  var h = '<div class="exp-head">';
  h += '<span class="eh-t">\u23F0 \u5373\u5C06\u8FC7\u671F</span>';
  h += '<span class="eh-v' + (riskN ? ' risk' : '') + '">' + balNum(Math.round(grand*100)/100) + '</span>';
  h += '<span class="eh-s">\u79EF\u5206 \xB7 ' + packs.length + ' \u4E2A\u5305 \xB7 ' + acctCount + ' \u4E2A\u8D26\u53F7 \xB7 ' + EXPIRY_DAYS_UI + ' \u5929\u5185</span>';
  if(lostAll > 0){
    h += '<span class="eh-r">\u5DF2\u8FC7\u671F ' + balNum(Math.round(lostAll*100)/100) + ' \u79EF\u5206</span>';
  }
  h += '</div>';

  h += '<div class="exp-lines">';
  packs.slice(0, 14).forEach(function(x){
    var tier = "t-gray", whenTxt = "";
    // 有绝对到期时刻就按毫秒现算：绕回「天数」再格式化会因浮点往返差一分钟。
    var xms = expMs(x.exp);
    if(xms) x.days = (xms - Date.now()) / 864e5;
    var leftTxt = xms ? shortDays(xms - Date.now()) : fmtLeft(x.days);
    // days \u73B0\u5728\u662F\u5E26\u5C0F\u6570\u7684\u771F\u5B9E\u5929\u6570\uFF0C\u5206\u6863\u5FC5\u987B\u7528\u9608\u503C\u5224\u65AD\uFF0C
    // \u4E0D\u80FD\u518D\u7528 x.days === 0\uFF08\u5C0F\u6570\u5929\u6C38\u8FDC\u78B0\u4E0D\u5230 0\uFF09\uFF0C\u5426\u5219\u300C\u4ECA\u5929\u5230\u671F\u300D\u6C38\u8FDC\u4E0D\u4F1A\u51FA\u73B0\u3002
    if(x.days <= 0){
      tier = "t-red";
      whenTxt = "\u5DF2\u8FC7\u671F";
    } else if(x.days < 1){
      tier = "t-red";
      whenTxt = leftTxt + "\u540E\u5230\u671F";
    } else if(x.days <= EXPIRY_URGENT_DAYS){
      tier = "t-red";
      whenTxt = leftTxt + "\u540E\u5230\u671F";
    } else if(x.days <= EXPIRY_SOON_DAYS){
      tier = "t-orange";
      whenTxt = leftTxt + "\u540E\u5230\u671F";
    } else {
      whenTxt = leftTxt + "\u540E\u5230\u671F";
    }
    var ds = fmtMdLocal(x.exp);
    h += '<div class="exp-pk ' + tier + '">';
    h += '<span class="pk-pf">' + esc(BAL_NAME[x.pf] || x.pf) + '</span>';
    h += '<span class="pk-nm" title="' + esc(x.name + ' \xB7 ' + x.acct) + '">' + esc(x.name) + '<small>' + esc(x.acct) + '</small></span>';
    h += '<span class="pk-amt">' + balNum(x.left) + '</span>';
    h += '<span class="pk-when">' + esc(whenTxt) + (ds ? ' \xB7 ' + ds : '') + '</span>';
    h += '</div>';
  });
  if(packs.length > 14){
    h += '<div class="exp-more">\u2026\u8FD8\u6709 ' + (packs.length - 14) + ' \u4E2A\u5305</div>';
  }
  h += '</div>';

  box.className = 'exp-strip on' + ((lostAll > 0 || riskN) ? ' has-risk' : '');
  box.innerHTML = h;
}

function renderBal(d){
  var top = $('#balTop'), list = $('#balList');
  if(!top || !list) return;
  var pf = (d && d.platforms) || {};
  // \u8BB0\u5F55\u5B9E\u65F6\u4F59\u989D\u4F9B\u8D8B\u52BF\u5361\u4F7F\u7528\uFF08\u6309 \u5E73\u53F0 + \u8D26\u53F7 id \u7D22\u5F15\uFF09
  var balRows = { trae:{}, wb:{} };
  ['trae','wb'].forEach(function(k){
    (pf[k] && pf[k].rows || []).forEach(function(r){
      if(r && r.id) balRows[k][String(r.id)] = r;
    });
  });
  state.balRows = balRows;
  state.balTotal = {
    trae: (pf.trae && typeof pf.trae.total === 'number') ? pf.trae.total : null,
    wb: (pf.wb && typeof pf.wb.total === 'number') ? pf.wb.total : null
  };
  var topHtml = '', rows = [];
  ['trae','wb'].forEach(function(k){
    var p = pf[k] || {};
    var tot = (p.rows && p.rows.length && typeof p.total === 'number') ? p.total : null;
    var sub = p.error ? '\u63A5\u53E3\u62A5\u9519' : '\u5408\u8BA1\u5269\u4F59';

    topHtml += '<div class="bal-chip"><div class="bk">' + BAL_NAME[k] + '</div>'
      + '<div class="bv">' + (tot === null ? '\u2014' : esc(balNum(tot))) + '</div>'
      + '<div class="bs">' + sub + '</div></div>';
    var alive = aliveIds(k);
    var kept = (p.rows || []).filter(function(r){
      return !(alive && r && r.id && !alive[String(r.id)]);
    });
    // \u8FC7\u6EE4\u6389\u5DF2\u5220\u8D26\u53F7\u540E\uFF0C\u5408\u8BA1\u8981\u8DDF\u7740\u91CD\u7B97\uFF0C\u5426\u5219\u5927\u6570\u5B57\u4F1A\u865A\u9AD8
    if(kept.length !== (p.rows || []).length){
      var sum = 0, hasNum = false;
      kept.forEach(function(r){ if(r && typeof r.remain === 'number'){ sum += r.remain; hasNum = true; } });
      tot = hasNum ? Math.round(sum * 100) / 100 : null;
    }
    kept.forEach(function(r){ rows.push({ pf:k, r:r }); });
  });
  top.innerHTML = topHtml;
  // \u65F6\u95F4\u6233\u5148\u5199\uFF0C\u4E0D\u80FD\u8DDF\u7740\u4E0B\u9762\u7684\u63D0\u524D return \u4E00\u8D77\u88AB\u8DF3\u8FC7
  if($('#balMeta')) $('#balMeta').textContent = (d && d.at) ? ('\u66F4\u65B0 ' + bjTime(d.at)) : '\u2014';
  if(!rows.length){ list.innerHTML = '<div class="tempty">\u6CA1\u6709\u8D26\u53F7</div>'; return; }
  var html = '';
  rows.forEach(function(x){
    var r = x.r || {};
    var isRemain = (typeof r.remain === 'number' && r.remain !== null);
    var val = isRemain ? r.remain : (typeof r.total === 'number' ? r.total : null);
    var ex = balExpText(r);
    // \u884C\u5185\u5C31\u8981\u80FD\u770B\u51FA\u300C\u6709\u4E00\u90E8\u5206\u662F\u957F\u671F\u7684\u300D\uFF0C\u5426\u5219\u5269 31 \u5929\u4E00\u62B9\u771F\u7684\u5C31\u50CF\u5168\u90E8\u79EF\u5206 31 \u5929\u540E\u4F5C\u5E9F\u3002
    if(r.longTerm > 0){
      ex = [ex[0] + ' \xB7 \u957F\u671F ' + balNum(r.longTerm), ex[1]];
    }
    var expTip = (r.note ? r.note + ' \xB7 ' : '')
      + (balDate(r) ? '\u6700\u65E9\u4E00\u6279 ' + balDate(r) + ' \u5230\u671F' : '\u65E0\u5230\u671F\u4FE1\u606F')
      + (balLastDate(r) && balLastDate(r) !== balDate(r) ? '\uFF1B\u4E00\u5E74\u5185\u6700\u665A ' + balLastDate(r) : '')
      + (r.longTerm > 0 ? '\uFF1B\u957F\u671F\u4E0D\u5230\u671F ' + balNum(r.longTerm) : '');
    // 展开区先给一行摘要：行内只显示天数，精确时间和日期放这里
    var detSum = '';
    if(balDate(r)){
      var sumTxt = '最早 ' + balDate(r);
      if(balLastDate(r) && balLastDate(r) !== balDate(r)) sumTxt += ' · 最晚 ' + balLastDate(r);
      detSum = '<div class="bal-sum">' + esc(sumTxt) + '</div>';
    }
    var packHtml = '';
    (r.packs || []).forEach(function(p){
      if(!p || typeof p !== 'object') return;
      var pd = leftOf(p.exp) || ((typeof p.days === 'number' && isFinite(p.days)) ? fmtLeft(p.days) : '');
      packHtml += '<div class="bal-pack"><span>' + esc(p.name || '\u79EF\u5206\u5305') + '</span><b>' + esc(balNum(p.left)) + '</b><span>' + pd + '</span></div>';
    });
    var openKey = x.pf + '|' + (r.id || r.label || '');
    var isOpen = !!(state.balOpen && state.balOpen[openKey]);
    var detBody = detSum + packHtml;
    var det = detBody ? ('<div class="bal-det"' + (isOpen ? '' : ' hidden') + '>' + detBody + '</div>') : '';
    html += '<div class="bal-item">'
      + '<div class="bal-row" data-k="' + esc(x.pf + '|' + (r.id || r.label || '')) + '" onclick="balToggle(this)">'
      + '<span class="bal-pf">' + BAL_NAME[x.pf] + '</span>'
      + '<span class="bal-nm" title="' + esc(r.label || '') + '">' + esc(r.label || '') + '</span>'
      + '<span class="bal-rt">' + (val === null ? '\u2014' : esc(balNum(val)))
      + (val === null ? '' : '<small>\u5269\u4F59</small>') + '</span>'
      + '<span class="bal-ex' + ex[1] + '" title="' + esc(expTip) + '">' + ex[0] + '</span>'
      + '</div>' + det + '</div>';
  });
  list.innerHTML = html;
}

/* 剩余时间必须自己往下走：页面挂着不动时，「剩余 14 天 3 小时」不能停在打开那一刻。
 * 这里只按绝对到期时间戳重算文案，不发网络请求，也不改余额数字。 */
setInterval(function(){
  if(!state.tok || !state.balLast) return;
  renderBal(state.balLast);
  renderExpiry(state.balLast);
}, 15000);

/* 光让文案自己走还不够：余额本身也会变（签到到账、自己用了积分）。
 * 每分钟静默拉一次，服务端 30 秒缓存兜住上游压力。
 * 只在页面可见时拉——后台标签页没必要打接口。 */
setInterval(function(){
  if(!state.tok) return;
  if(document.visibilityState && document.visibilityState !== 'visible') return;
  loadBal();
}, 60000);

/* 从后台切回来立刻对齐一次，别让用户看到回来那一刻的旧数字 */
document.addEventListener('visibilitychange', function(){
  if(document.visibilityState === 'visible' && state.tok) loadBal();
});

function loadBal(force){
  if(!state.tok) return;
  return api('/api/balance' + (force ? '?force=1' : ''))
    .then(function(d){ state.balLast = d; renderBal(d); renderExpiry(d); })
    .catch(function(){});
}

function loadTrend(){
  if(!state.tok) return;
  return api('/api/history?days=7')
    .then(function(d){ renderTrend(d); })
    .catch(function(){});
}

// \u5148\u62C9\u5B9E\u65F6\u4F59\u989D\u518D\u753B\u8D8B\u52BF\uFF0C\u786E\u4FDD\u5927\u6570\u5B57\u7528\u5B9E\u65F6\u503C
function scheduleTrend(){
  if(trendTimer) clearTimeout(trendTimer);
  trendTimer = setTimeout(function(){
    trendTimer = null;
    loadBal().then(function(){ return loadTrend(); });
  }, 350);
}

/* ---------------- \u6807\u7B7E\u9875 ---------------- */

document.querySelectorAll('.tab').forEach(function(t){
  t.onclick = function(){
    var p = t.dataset.tab;
    state.tab = p;
    document.querySelectorAll('.tab').forEach(function(x){ x.classList.toggle('on', x === t); });
    ['trae','wb'].forEach(function(k){ $('#panel-' + k).hidden = p !== k; });
  };
});

/* ---------------- Trae \u626B\u7801\u767B\u5F55 ---------------- */

function startTraeQr(){
  var btn = $('#traeQr');
  var old = btn.textContent;
  btn.disabled = true; btn.textContent = '\u51C6\u5907\u4E2D\u2026';
  $('#traeQrErr').textContent = '';
  return api('/trae/api/login/start', { method:'POST', body: '{}' })
    .then(function(d){
      var w = window.open(d.authUrl, 'trae-login', 'width=520,height=820');
      if(!w){
        $('#traeQrStatus').innerHTML = '\u65B0\u7A97\u53E3\u88AB\u62E6\u622A\u4E86\uFF1A<a href="' + esc(d.authUrl) + '" target="_blank" rel="noopener">\u70B9\u8FD9\u91CC\u6253\u5F00\u767B\u5F55\u9875</a>';
      }else{
        $('#traeQrStatus').textContent = '\u5DF2\u6253\u5F00\u767B\u5F55\u9875\uFF1A\u626B\u7801\u767B\u5F55\uFF0C\u9875\u9762\u8DF3\u5230\u4E00\u4E2A\u6253\u4E0D\u5F00\u7684 127.0.0.1 \u5730\u5740\u540E\uFF0C\u590D\u5236\u5730\u5740\u680F\u7684\u6574\u6BB5\u94FE\u63A5\u7C98\u5230\u4E0B\u9762\u3002';
        /* \u767B\u5F55\u5B8C\u6210\u540E\u5F39\u7A97\u5C31\u4F1A\u88AB\u5173\u6389\uFF0C\u8FD9\u65F6\u628A\u5149\u6807\u9001\u5230\u8F93\u5165\u6846 */
        var watch = setInterval(function(){
          if(!w || w.closed){ clearInterval(watch); $('#traeQrUrl').focus(); }
        }, 1200);
      }
    })
    .catch(function(e){ $('#traeQrStatus').textContent = String(e.message || e); })
    .then(function(){ btn.disabled = false; btn.textContent = old; });
}

/** \u628A\u7C98\u8D34\u8FDB\u6765\u7684\u6388\u6743\u94FE\u63A5\u4EA4\u7ED9\u540E\u7AEF\u6362\u53D6\u4EE4\u724C\u5E76\u7ED1\u5B9A\u8D26\u53F7 */
function claimTrae(){
  var btn = $('#traeQrClaim');
  var url = $('#traeQrUrl').value.trim();
  if(!url || btn.disabled) return;
  $('#traeQrErr').textContent = '';
  btn.disabled = true; btn.textContent = '\u7ED1\u5B9A\u4E2D\u2026';
  api('/trae/api/login/claim', { method:'POST', body: JSON.stringify({ url: url }) })
    .then(function(d){
      $('#traeQrStatus').textContent = '\u767B\u5F55\u6210\u529F\uFF0C\u5DF2\u4FDD\u5B58\u4E3A\u300C' + d.label + '\u300D';
      $('#traeQrUrl').value = '';
      return load('trae');
    })
    .catch(function(e){ $('#traeQrErr').textContent = String(e.message || e); })
    .then(function(){ btn.disabled = false; btn.textContent = '\u7ED1\u5B9A\u8D26\u53F7'; });
}

$('#traeQr').onclick = startTraeQr;

$('#traeQrClaim').onclick = claimTrae;

/** 导入只有 refreshToken 的账号（DSH 的 .trae-auth.cn.json 等） */
function importTraeToken(){
  var btn = $('#traeTokImport');
  var txt = ($('#traeTokText') || {}).value || '';
  txt = txt.trim();
  if(!txt || btn.disabled) return;
  $('#traeTokErr').textContent = '';
  btn.disabled = true; btn.textContent = '\u5BFC\u5165\u4E2D\u2026';
  api('/trae/api/import-token', { method:'POST', body: JSON.stringify({ text: txt }) })
    .then(function(d){
      var rows = (d && d.results) || [];
      var okRows = rows.filter(function(r){ return r && r.ok; });
      var badRows = rows.filter(function(r){ return r && !r.ok; });
      if(!okRows.length){
        $('#traeTokErr').textContent = (badRows[0] && badRows[0].error) || '\u6CA1\u5BFC\u5165\u4EFB\u4F55\u8D26\u53F7';
      }else{
        $('#traeTokStatus').textContent = '\u5DF2\u5BFC\u5165 ' + okRows.length + ' \u4E2A\u8D26\u53F7\uFF1A' + okRows.map(function(r){ return r.label; }).join('\u3001');
        if(badRows.length) $('#traeTokErr').textContent = badRows.length + ' \u6761\u672A\u5BFC\u5165\uFF1A' + (badRows[0].error || '');
        $('#traeTokText').value = '';
        return load('trae');
      }
    })
    .catch(function(e){ $('#traeTokErr').textContent = String(e.message || e); })
    .then(function(){ btn.disabled = false; btn.textContent = '\u5BFC\u5165\u8D26\u53F7'; });
}

if($('#traeTokImport')) $('#traeTokImport').onclick = importTraeToken;

/* \u7C98\u4E0A\u5C31\u76F4\u63A5\u7ED1\u5B9A\uFF0C\u7701\u6389\u518D\u70B9\u4E00\u6B21\u6309\u94AE */
$('#traeQrUrl').addEventListener('paste', function(){
  setTimeout(function(){ if($('#traeQrUrl').value.trim()) claimTrae(); }, 0);
});

/* \u56DE\u8C03\u9875\u82E5\u4E0E\u672C\u63A7\u5236\u53F0\u540C\u6E90\uFF0C\u5B50\u7A97\u53E3\u4F1A\u76F4\u63A5\u901A\u77E5\u8FD9\u91CC */
window.addEventListener('message', function(e){
  if(e.origin !== location.origin) return;
  var d = e.data || {};
  if(d.type !== 'trae-login') return;
  if(d.ok){
    $('#traeQrStatus').textContent = '\u767B\u5F55\u6210\u529F\uFF0C\u5DF2\u4FDD\u5B58\u4E3A\u300C' + (d.label || '') + '\u300D';
    load('trae');
  }else{
    $('#traeQrStatus').textContent = '\u767B\u5F55\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u8BD5';
  }
});

/* ---------------- WorkBuddy \u626B\u7801\u767B\u5F55\uFF08\u56FD\u5185\u7248 / \u56FD\u9645\u7248\uFF09 ---------------- */

var wbState = '', wbTimer = null;
function stopWbQr(){ if(wbTimer){ clearInterval(wbTimer); wbTimer = null; } }

function bindWbAdd(sel, region, regionName, winName){
  var btn = $(sel);
  if(!btn) return;
  btn.onclick = function(){
    stopWbQr();
    btn.disabled = true;
    var old = btn.textContent;
    btn.textContent = '\u83B7\u53D6\u4E2D\u2026';
    showErr('wb', '');

    /* \u5148\u540C\u6B65\u5F00\u4E00\u4E2A\u7A7A\u7A97\u53E3\uFF1A\u5B98\u65B9\u767B\u5F55\u9875\u7981\u6B62\u88AB\u5185\u5D4C\uFF0C\u53EA\u80FD\u6574\u9875\u6253\u5F00\uFF1B
       \u53C8\u56E0\u4E3A\u540E\u9762\u8981\u7B49\u63A5\u53E3\u8FD4\u56DE\uFF0C\u5F02\u6B65\u91CC\u518D\u5F00\u7A97\u4F1A\u88AB\u5F39\u7A97\u62E6\u622A */
    var win = window.open('about:blank', winName, 'width=640,height=880');

    api('/wb/api/login/start', { method:'POST', body: JSON.stringify({ region: region }) })
      .then(function(d){
        wbState = d.state;
        var opened = false;
        if(win && !win.closed){
          try { win.location.href = d.authUrl; opened = true; } catch(e) { opened = false; }
        }
        if(opened){
          $('#wbQrStatus').textContent = '\u5DF2\u5728\u65B0\u7A97\u53E3\u6253\u5F00' + regionName + '\u767B\u5F55\u9875\uFF0C\u5B8C\u6210\u767B\u5F55\u540E\u672C\u9875\u4F1A\u81EA\u52A8\u4FDD\u5B58\u8D26\u53F7\u3002';
        }else{
          $('#wbQrStatus').innerHTML = '\u65B0\u7A97\u53E3\u88AB\u62E6\u622A\u4E86\uFF1A'
            + '<a href="' + esc(d.authUrl) + '" target="_blank" rel="noopener">\u70B9\u8FD9\u91CC\u6253\u5F00' + regionName + '\u767B\u5F55\u9875</a>';
        }
        btn.textContent = old;
        btn.disabled = false;

        var n = 0;
        wbTimer = setInterval(function(){
          if(n++ > 150){
            stopWbQr();
            $('#wbQrStatus').textContent = '\u767B\u5F55\u4F1A\u8BDD\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u70B9\u300C' + old + '\u300D';
            return;
          }
          api('/wb/api/login/poll?state=' + encodeURIComponent(wbState)).then(function(r){
            if(r.status === 'ok'){
              stopWbQr();
              if(win && !win.closed){ try { win.close(); } catch(e){} }
              $('#wbQrStatus').textContent = regionName + '\u767B\u5F55\u6210\u529F\uFF0C\u5DF2\u4FDD\u5B58\u4E3A\u300C' + r.label + '\u300D';
              load('wb');
            }
          }).catch(function(e){
            stopWbQr();
            $('#wbQrStatus').textContent = String(e.message || e);
          });
        }, 2500);
      })
      .catch(function(e){
        if(win && !win.closed){ try { win.close(); } catch(err){} }
        showErr('wb', e);
        btn.textContent = old;
        btn.disabled = false;
      });
  };
}

bindWbAdd('#wbQr', 'cn', '\u56FD\u5185\u7248', 'wb-login-cn');
bindWbAdd('#wbQrIntl', 'intl', '\u56FD\u9645\u7248', 'wb-login-intl');

/* ---------------- WorkBuddy \u4EE4\u724C\u767B\u5F55\uFF08\u7C98\u8D34 token\uFF09 ---------------- */
function wbTokStatus(msg, isErr){
  var el = $('#wbTokStatus');
  el.textContent = msg || '';
  el.style.color = isErr ? 'var(--bad)' : '';
}
$('#wbTokSave').onclick = function(){
  var txt = $('#wbTokText').value.trim();
  if(!txt){ wbTokStatus('\u5185\u5BB9\u4E3A\u7A7A\uFF0C\u5148\u628A token JSON \u7C98\u8FDB\u53BB', true); return; }
  var btn = this;
  var old = btn.textContent;
  btn.disabled = true; btn.textContent = '\u5BFC\u5165\u4E2D\u2026';
  wbTokStatus('\u6B63\u5728\u9A8C\u8BC1\u4EE4\u724C\u2026');
  api('/wb/api/login/token', { method:'POST', body: JSON.stringify({ text: txt }) })
    .then(function(d){
      var lines = [];
      (d.results || []).forEach(function(r){
        var nm = r.label || r.nickname || (r.uid ? r.uid.slice(0,8) : '\u672A\u547D\u540D');
        if(r.ok) lines.push('\u2705 ' + nm + (r.dup ? '\uFF08\u5DF2\u66F4\u65B0\uFF09' : '\uFF08\u65B0\u589E\uFF09'));
        else lines.push('\u274C ' + nm + '\uFF1A' + (r.msg || '\u4E0D\u53EF\u7528'));
      });
      var head = '\u5BFC\u5165 ' + (d.imported || 0) + ' \u4E2A\uFF0C\u5931\u8D25 ' + ((d.total || 0) - (d.imported || 0)) + ' \u4E2A';
      wbTokStatus(head + '\\n' + lines.join('\\n'), !d.imported);
      if(d.imported){
        $('#wbTokText').value = '';
        load('wb'); scheduleTrend();
      }
    })
    .catch(function(e){ wbTokStatus(String(e.message || e), true); })
    .then(function(){ btn.disabled = false; btn.textContent = old; });
};

$('#loginbtn').onclick = function(){ login($('#pwd').value); };
$('#pwd').onkeydown = function(e){ if(e.key === 'Enter') login($('#pwd').value); };
$('#exportBtn').onclick = function(){ exOpen(); };

/* ---------------- 导出账号 ---------------- */
var exRows = [];        // [{pf, id, label, sub}]
var exLoaded = false;   // 是否已从服务端拉到账号清单

function exOpen(){
  exBind();
  $('#exModal').hidden = false;
  exMsg('');
  if(!exLoaded) exReload(); else exRender();
}

function exClose(){
  $('#exModal').hidden = true;
}

function exMsg(t, isErr){
  var el = $('#exMsg');
  if(!el) return;
  el.textContent = t || '';
  el.style.color = isErr ? 'var(--bad)' : 'var(--dim)';
}

function exReload(){
  $('#exList').innerHTML = '<div class="ex-empty">加载中…</div>';
  // 只拉列表（/api/list 很轻），真正导出时才去解密，避免一开弹窗就把全部令牌拉出来
  Promise.all([
    api('/trae/api/list').catch(function(){ return null; }),
    api('/wb/api/list').catch(function(){ return null; })
  ]).then(function(res){
    var rows = [];
    var t = res[0], w = res[1];
    if(t && t.accounts) t.accounts.forEach(function(a){
      rows.push({ pf:'trae', id:String(a.id), label:a.label || a.id, sub: a.signedToday ? '今日已签' : '' });
    });
    if(w && w.accounts) w.accounts.forEach(function(a){
      var sub = '';
      if(a.banState === 'banned') sub = '已封禁';
      else if(banRateActive(a)) sub = '限流';
      else if(a.banState === 'exhausted') sub = '额度耗尽';
      else if(a.signedToday) sub = '今日已签';
      rows.push({ pf:'wb', id:String(a.id), label:a.label || a.id, sub: sub });
    });
    exRows = rows;
    exLoaded = true;
    exRender();
  }).catch(function(e){
    $('#exList').innerHTML = '<div class="ex-empty">加载失败：' + esc(String(e.message || e)) + '</div>';
  });
}

function exRender(){
  var box = $('#exList');
  if(!exRows.length){
    box.innerHTML = '<div class="ex-empty">还没有任何账号</div>';
    exCnt();
    return;
  }
  var html = '';
  exRows.forEach(function(r, i){
    html += '<label class="ex-row">'
      + '<input type="checkbox" data-ex="' + i + '" checked>'
      + '<span class="ex-pf">' + esc(r.pf) + '</span>'
      + '<span class="ex-lab">' + esc(r.label) + '</span>'
      + (r.sub ? '<span class="ex-sub">' + esc(r.sub) + '</span>' : '')
      + '</label>';
  });
  box.innerHTML = html;
  box.querySelectorAll('input[data-ex]').forEach(function(el){
    el.onchange = exCnt;
  });
  exCnt();
}

function exCnt(){
  var n = exPick().length;
  $('#exCnt').textContent = '已选 ' + n + ' 个';
  return n;
}

function exPick(){
  var out = [];
  document.querySelectorAll('#exList input[data-ex]').forEach(function(el){
    if(el.checked){
      var r = exRows[Number(el.dataset.ex)];
      if(r) out.push(r);
    }
  });
  return out;
}

function exSetAll(on){
  document.querySelectorAll('#exList input[data-ex]').forEach(function(el){ el.checked = on; });
  exCnt();
}

// 弹窗 DOM 在 <script> 之后，脚本执行到这里时元素还不存在，
// 直接赋值 onclick 会抛 TypeError 把后续绑定全打断，所以改成惰性安全绑定。
function exBind(){
  var b;
  b = $('#exClose'); if(b) b.onclick = exClose;
  b = $('#exCancel'); if(b) b.onclick = exClose;
  b = $('#exAll'); if(b) b.onclick = function(){ exSetAll(true); };
  b = $('#exNone'); if(b) b.onclick = function(){ exSetAll(false); };
  b = $('#exInv'); if(b) b.onclick = function(){
    document.querySelectorAll('#exList input[data-ex]').forEach(function(el){ el.checked = !el.checked; });
    exCnt();
  };
  b = $('#exGo'); if(b) b.onclick = function(){ exRun(this); };
}

function exRun(btn){
  var picked = exPick();
  if(!picked.length){ exMsg('请至少勾选一个账号', true); return; }
  var mode = (document.querySelector('input[name="exMode"]:checked') || {}).value || 'single';
  var old = btn.textContent;
  btn.disabled = true; btn.textContent = '导出中…';
  exMsg('正在解密账号信息…');

  // 按平台分组：导出接口每平台一次调用，避免撞上 subrequest 上限
  var byPf = { trae:[], wb:[] };
  picked.forEach(function(r){ if(byPf[r.pf]) byPf[r.pf].push(r); });
  var tasks = Object.keys(byPf).filter(function(k){ return byPf[k].length; }).map(function(k){
    return api('/' + k + '/api/export', { method:'POST' })
      .then(function(d){ return { pf:k, accounts:(d && d.accounts) || [], meta:(d && d.meta) || [] }; })
      .catch(function(e){ return { pf:k, accounts:[], meta:[], error:String(e.message || e) }; });
  });

  Promise.all(tasks).then(function(groups){
    var errs = [];
    var byId = {};
    groups.forEach(function(g){
      if(g.error) errs.push(g.pf + '：' + g.error);
      // WorkBuddy 侧是插件 transfer 记录，本身不带 id，靠后端 meta[] 按下标对回去
      g.accounts.forEach(function(a, i){
        var mid = (g.meta[i] && g.meta[i].id) || a.id;
        if(mid) byId[g.pf + '|' + String(mid)] = a;
      });
    });

    // 按勾选顺序取回，保持用户看到的顺序
    var sel = [];
    picked.forEach(function(r){
      var a = byId[r.pf + '|' + r.id];
      if(a) sel.push({ pf:r.pf, acc:a });
    });
    if(!sel.length){
      exMsg(errs.length ? ('导出失败：' + errs.join('；')) : '没有取到任何账号', true);
      return;
    }

    var stamp = new Date(Date.now() + 8*36e5).toISOString().replace(/[-:]/g,'').slice(0,13);
    var wbSel = sel.filter(function(x){ return x.pf === 'wb'; });
    var traeSel = sel.filter(function(x){ return x.pf === 'trae'; });
    // WorkBuddy 侧：后端已经按 dsh-connect-workbuddy 插件的 transfer 契约
    // 输出裸记录数组（access_token / refresh_token / uid / nickname / domain /
    // expiresAt(ms) / refreshExpiresAt / auth_raw），文件本身就是插件能直接吃的格式。
    var wbRecords = wbSel.map(function(x){ return x.acc; });
    var traeRecords = traeSel.map(function(x){ return x.acc; });

    function wbFileText(records){
      // 插件 parseTransferFile 接受裸数组；单条也用数组，保证一份格式
      return JSON.stringify(records, null, 2);
    }
    function traeFileText(records){
      return JSON.stringify({ platform:'trae', count:records.length,
        exportedAtText:new Date(Date.now()+8*36e5).toISOString().replace('T',' ').slice(0,19),
        accounts:records }, null, 2);
    }

    if(mode === 'single'){
      var files = [];
      if(wbRecords.length === 1){
        // 只选一个 WorkBuddy 账号：直接下插件格式的数组文件
        exDownload('workbuddy-account-' + safeName(wbRecords[0].nickname || wbRecords[0].uid || 'account') + '-' + stamp + '.json',
          wbFileText(wbRecords));
        exMsg('已导出 1 个账号（WorkBuddy 插件格式）' + (errs.length ? '；部分失败：' + errs.join('；') : ''));
      } else {
        wbRecords.forEach(function(r){
          files.push({ name: 'workbuddy-account-' + safeName(r.nickname || r.uid || 'account') + '-' + stamp + '.json',
                       text: wbFileText([r]) });
        });
      }
      traeRecords.forEach(function(r){
        files.push({ name: 'trae-account-' + safeName(r.label || r.id) + '-' + stamp + '.json',
                     text: traeFileText([r]) });
      });
      if(files.length){
        if(files.length === 1){
          exDownload(files[0].name, files[0].text);
          exMsg('已导出 1 个文件' + (errs.length ? '；部分失败：' + errs.join('；') : ''));
        } else {
          // 多个文件浏览器只放行一个，打成 zip，解压后仍是每个账号一个 json
          exDownloadBlob('accounts-single-' + stamp + '.zip', exZip(files));
          exMsg('已打包 ' + files.length + ' 个账号（解压后每个账号一个 json）' + (errs.length ? '；部分失败：' + errs.join('；') : ''));
        }
      }
    } else {
      // 多账号一个文件：WorkBuddy 侧就是插件格式的裸数组，可直接在插件里导入。
      if(wbRecords.length && !traeRecords.length){
        exDownload('workbuddy-accounts-' + stamp + '.json', wbFileText(wbRecords));
        exMsg('已导出 ' + wbRecords.length + ' 个账号（WorkBuddy 插件格式，可直接导入）' + (errs.length ? '；部分失败：' + errs.join('；') : ''));
      } else if(traeRecords.length && !wbRecords.length){
        exDownload('trae-accounts-' + stamp + '.json', traeFileText(traeRecords));
        exMsg('已导出 ' + traeRecords.length + ' 个账号' + (errs.length ? '；部分失败：' + errs.join('；') : ''));
      } else if(wbRecords.length && traeRecords.length){
        // 两个平台格式不同，合并会互相污染，改成一个 zip 里两份文件
        exDownloadBlob('accounts-' + stamp + '.zip', exZip([
          { name:'workbuddy-accounts-' + stamp + '.json', text: wbFileText(wbRecords) },
          { name:'trae-accounts-' + stamp + '.json', text: traeFileText(traeRecords) }
        ]));
        exMsg('已导出 WorkBuddy ' + wbRecords.length + ' 个 + Trae ' + traeRecords.length + ' 个（zip 内按平台分文件）' + (errs.length ? '；部分失败：' + errs.join('；') : ''));
      }
    }
  }).catch(function(e){
    exMsg('导出失败：' + String(e.message || e), true);
  }).then(function(){
    btn.disabled = false; btn.textContent = old;
  });
}

function safeName(s){
  return String(s).replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40) || 'account';
}

function exDownload(name, text){
  exDownloadBlob(name, new Blob([text], { type:'application/json;charset=utf-8' }));
}

function exDownloadBlob(name, blob){
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(function(){ URL.revokeObjectURL(url); a.remove(); }, 1500);
}

/* 极简 ZIP（store 模式，不压缩）：只用浏览器自带的 TextEncoder，不引外部库 */
function exZip(files){
  var enc = new TextEncoder();
  var crcTable = (function(){
    var t = new Uint32Array(256);
    for(var i = 0; i < 256; i++){
      var c = i;
      for(var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes){
    var c = 0xFFFFFFFF;
    for(var i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function u16(n){ return [n & 255, (n >>> 8) & 255]; }
  function u32(n){ return [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]; }

  var d = new Date();
  var dosTime = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF;
  var dosDate = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;

  var chunks = [];
  var central = [];
  var offset = 0;

  files.forEach(function(f){
    var nameBytes = enc.encode(f.name);
    var dataBytes = enc.encode(f.text);
    var crc = crc32(dataBytes);

    var local = [];
    local = local.concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(dosTime), u16(dosDate));
    local = local.concat(u32(crc), u32(dataBytes.length), u32(dataBytes.length), u16(nameBytes.length), u16(0));
    var localHead = new Uint8Array(local);
    chunks.push(localHead, nameBytes, dataBytes);

    var cen = [];
    cen = cen.concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(dosTime), u16(dosDate));
    cen = cen.concat(u32(crc), u32(dataBytes.length), u32(dataBytes.length), u16(nameBytes.length), u16(0), u16(0));
    cen = cen.concat(u16(0), u16(0), u32(0), u32(offset));
    central.push(new Uint8Array(cen), nameBytes);

    offset += localHead.length + nameBytes.length + dataBytes.length;
  });

  var cenSize = 0;
  central.forEach(function(c){ cenSize += c.length; });

  var end = [];
  end = end.concat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(cenSize), u32(offset), u16(0));

  return new Blob(chunks.concat(central, [new Uint8Array(end)]), { type:'application/zip' });
}

$('#logout').onclick = function(){ if(confirm('退出登录？')) logout(''); };
/* ---------------- \u901A\u77E5\u8BBE\u7F6E ---------------- */
function nvOpen(){
  $('#nvModal').hidden = false;
  $('#nvMsg').textContent = '';
  api('/api/notify').then(function(c){
    var tg = c.telegram || {}, qq = c.qq || {};
    $('#tgOn').checked = tg.enabled !== false;
    $('#tgChat').value = tg.chatId || '';
    $('#tgToken').value = tg.token || '';
    $('#tgToken').placeholder = '123456:ABC-DEF...';

    $('#qqOn').checked = qq.enabled !== false;
    $('#qqAppId').value = qq.appId || '';
    $('#qqOpenid').value = qq.openid || '';
    if(window.renderHelperCmds) window.renderHelperCmds();
    $('#qqSecret').value = qq.secret || '';
    $('#qqSecret').placeholder = 'AppSecret';

    if(c.fromEnv){ $('#nvMsg').textContent = '\u5F53\u524D\u8BFB\u7684\u662F\u73AF\u5883\u53D8\u91CF\uFF0C\u4FDD\u5B58\u540E\u4F1A\u6539\u5B58\u5230 KV\u3002'; }
  }).catch(function(e){
    $('#nvMsg').textContent = String(e.message || e);
  });
}

function nvPayload(){
  var M = '\u5DF2\u914D\u7F6E';
  var unmask = function(v){ v = String(v||'').trim(); return v.indexOf(M) === 0 ? '' : v; };
  return {
    telegram: {
      enabled: $('#tgOn').checked,
      token: unmask($('#tgToken').value),
      chatId: $('#tgChat').value.trim(),
    },
    qq: {
      enabled: $('#qqOn').checked,
      appId: $('#qqAppId').value.trim(),
      secret: unmask($('#qqSecret').value),
      openid: $('#qqOpenid').value.trim(),
    },
  };
}

function nvSave(){
  return api('/api/notify', { method:'POST', body: JSON.stringify(nvPayload()) });
}

$('#runAll').onclick = runAll;

document.querySelectorAll('[data-run]').forEach(function(b){
  b.onclick = function(){ runOne(b.dataset.run); };
});
document.querySelectorAll('[data-refresh]').forEach(function(b){
  b.onclick = function(){ load(b.dataset.refresh); };
});
function banCheck(p){
  var btn = document.querySelector('[data-bancheck="' + p + '"]');
  var err = $('#err-' + p);
  if(err) err.textContent = '';
  if(btn){ btn.dataset.txt = btn.textContent; btn.disabled = true; btn.textContent = '\u68C0\u6D4B\u4E2D\u2026'; }
  function done(){ if(btn){ btn.disabled = false; btn.textContent = btn.dataset.txt || '\u68C0\u6D4B\u5C01\u7981'; } }
  api((API_URL.bancheck && API_URL.bancheck[p]) || '/api/bancheck', { method:'POST' }).then(function(){
    done();
    return loadAll();
  }).catch(function(e){
    done();
    if(err) err.textContent = e.message;
  });
}
document.querySelectorAll('[data-bancheck]').forEach(function(b){
  b.onclick = function(){ banCheck(b.dataset.bancheck); };
});

/* \u9875\u9762\u6302\u7740\u8FC7\u591C\u4E5F\u80FD\u81EA\u52A8\u7FFB\u7BC7\uFF1A\u53EA\u5728\u65E5\u671F\u771F\u7684\u53D8\u4E86\u624D\u91CD\u65B0\u62C9\u5217\u8868 */
var dayMark = bjToday();
setInterval(function(){
  if(!state.tok) return;
  var d = bjToday();
  if(d !== dayMark){ dayMark = d; loadAll(); return; }
  /* \u9650\u6D41\u5230\u70B9\u4E86\u4E5F\u8981\u81EA\u5DF1\u6458\u6389\u7EA2\u7AE0\uFF1A\u8BA9\u670D\u52A1\u7AEF\u91CD\u65B0\u7B97\u4E00\u904D\u751F\u6548\u72B6\u6001 */
  var wb = state.data && state.data.wb;
  var due = !!(wb && (wb.accounts || []).some(function(a){
    return a.banState === 'rate' && Number(a.banResetAt || 0) > 0 && Number(a.banResetAt) <= Date.now();
  }));
  if(due) load('wb');
}, 60000);

var saved = localStorage.getItem(PWD_KEY);
if(saved) login(saved);
bindUpdateUI();
<\/script>

  <!-- \u5BFC\u51FA\u8D26\u53F7 -->
  <div class="nv-mask" id="exModal" hidden>
    <div class="nv-card">
      <div class="nv-head">
        <h3>\u5BFC\u51FA\u8D26\u53F7</h3>
        <button type="button" class="nv-x" id="exClose">\u00D7</button>
      </div>
      <div class="nv-body">
        <div class="ex-tools">
          <button type="button" id="exAll">\u5168\u9009</button>
          <button type="button" id="exNone">\u5168\u4E0D\u9009</button>
          <button type="button" id="exInv">\u53CD\u9009</button>
          <span class="ex-cnt" id="exCnt">\u5DF2\u9009 0 \u4E2A</span>
        </div>
        <div class="ex-list" id="exList"><div class="ex-empty">\u52A0\u8F7D\u4E2D\u2026</div></div>
        <div class="ex-mode">
          <label><input type="radio" name="exMode" value="single" checked> \u5355\u8D26\u53F7\u4E00\u4E2A\u6587\u4EF6\uFF08\u6BCF\u4E2A\u8D26\u53F7\u5355\u72EC\u4E0B\u8F7D\uFF09</label>
          <label><input type="radio" name="exMode" value="multi"> \u591A\u8D26\u53F7\u4E00\u4E2A\u6587\u4EF6\uFF08\u5408\u5E76\u6210\u4E00\u4E2A\uFF09</label>
        </div>
        <p class="nv-tip" id="exTip">\u5BFC\u51FA\u7684\u6587\u4EF6\u53EF\u76F4\u63A5\u7C98\u56DE\u300C\u4EE4\u724C\u767B\u5F55\u300D\u8F93\u5165\u6846\u91CD\u65B0\u5BFC\u5165\u3002Trae \u8D26\u53F7\u5E26\u8BBE\u5907\u5BC6\u94A5\uFF0C\u8BF7\u59A5\u5584\u4FDD\u7BA1\u3002</p>
      </div>
      <div class="nv-foot">
        <span class="nv-msg" id="exMsg"></span>
        <button type="button" id="exCancel">\u53D6\u6D88</button>
        <button type="button" class="pri" id="exGo">\u5BFC\u51FA</button>
      </div>
    </div>
  </div>

  <!-- \u901A\u77E5\u8BBE\u7F6E -->
  <div class="nv-mask" id="nvModal" hidden>
    <div class="nv-card">
      <div class="nv-head">
        <h3>\u7B7E\u5230\u7ED3\u679C\u901A\u77E5</h3>
        <button type="button" class="nv-x" id="nvClose">\xD7</button>
      </div>
      <div class="nv-body">
        <section class="nv-sec">
          <label class="nv-h"><input type="checkbox" id="tgOn"> Telegram</label>
          <div class="nv-row"><span>Bot Token</span><input id="tgToken" placeholder="123456:ABC-DEF..." autocomplete="off"></div>
          <div class="nv-row"><span>Chat ID</span><input id="tgChat" placeholder="123456789" autocomplete="off"></div>
          <p class="nv-tip">\u627E <b>@BotFather</b> \u53D1 <code>/newbot</code> \u62FF Token\uFF1B\u5148\u7ED9 bot \u53D1\u6761\u6D88\u606F\uFF0C\u518D\u8BBF\u95EE <code>api.telegram.org/bot&lt;token&gt;/getUpdates</code> \u53D6 chat id\u3002</p>
        </section>

        <section class="nv-sec">
          <label class="nv-h"><input type="checkbox" id="qqOn"> QQ \u673A\u5668\u4EBA</label>
          <div class="nv-row"><span>AppID</span><input id="qqAppId" placeholder="q.qq.com \u521B\u5EFA\u673A\u5668\u4EBA\u540E\u83B7\u5F97" autocomplete="off"></div>
          <div class="nv-row"><span>AppSecret</span><input id="qqSecret" type="text" placeholder="\u540C\u4E00\u9875\u9762\u7684 AppSecret" autocomplete="off"></div>
          <div class="nv-row"><span>OpenID</span><input id="qqOpenid" placeholder="user_openid\uFF0C\u4E0D\u662F QQ \u53F7" autocomplete="off"></div>
          <p class="nv-tip"><b>\u600E\u4E48\u62FF</b>\uFF1A\u672C\u673A\u7EC8\u7AEF\u8DD1\u4E0B\u9762\u8FD9\u6761\uFF0C\u7136\u540E\u7ED9\u673A\u5668\u4EBA\u53D1\u6761\u79C1\u804A\u6D88\u606F\uFF0C\u5B83\u4F1A\u76F4\u63A5\u6253\u5370 OpenID\u3002</p>
          <div class="nv-os" id="qqHelperOs">
            <button type="button" data-os="win" class="on">Windows</button>
            <button type="button" data-os="mac">macOS / Linux</button>
          </div>
          <div class="nv-cmd">
            <code id="qqHelperCmd">curl.exe -O {origin}/qq/openid-helper.mjs</code>
            <button type="button" class="nv-copy" data-copy="qqHelperCmd">\u590D\u5236</button>
          </div>
          <div class="nv-cmd">
            <code id="qqHelperRun">node openid-helper.mjs AppID AppSecret</code>
            <button type="button" class="nv-copy" data-copy="qqHelperRun">\u590D\u5236</button>
          </div>
          <p class="nv-tip" id="qqHelperNote">\u4E24\u6761<b>\u5206\u5F00\u6267\u884C</b>\uFF08PowerShell 5 \u4E0D\u8BA4 &amp;&amp;\uFF09\u3002\u7B2C\u4E8C\u6761\u91CC\u7684 AppID / AppSecret \u6362\u6210\u4E0A\u9762\u586B\u7684\u503C\uFF1B\u8DD1\u8D77\u6765\u540E 60 \u79D2\u5185\u7ED9\u673A\u5668\u4EBA\u53D1\u6761\u79C1\u804A\uFF0C\u7EC8\u7AEF\u4F1A\u6253\u5370 <code>user_openid</code>\u3002</p>

          <p class="nv-tip nv-warn">\u5B98\u65B9\u5BF9\u300C\u4E3B\u52A8\u6D88\u606F\u300D\u6709\u9891\u6B21\u9650\u5236\uFF0C\u8D85\u4E86\u4F1A\u8FD4\u56DE\u9519\u8BEF\u7801\u3002QQ \u7528\u6237\u9700\u8981\u5728 QQ \u5BA2\u6237\u7AEF\u673A\u5668\u4EBA\u8BBE\u7F6E\u91CC\u6253\u5F00\u300C\u5141\u8BB8\u4E3B\u52A8\u53D1\u9001\u6D88\u606F\u300D\u3002</p>
        </section>

      </div>
      <div class="nv-foot">
        <span class="nv-msg" id="nvMsg"></span>
        <button type="button" id="nvTest">\u53D1\u6D4B\u8BD5</button>
        <button type="button" class="pri" id="nvSave">\u4FDD\u5B58</button>
      </div>
    </div>
  </div>
<script>
/* \u901A\u77E5\u5F39\u7A97\u7684\u7ED1\u5B9A\u653E\u8FD9\u91CC\uFF1A\u5B83\u5FC5\u987B\u7B49\u4E0A\u9762\u7684\u5F39\u7A97 DOM \u89E3\u6790\u5B8C */
(function(){
  var helperOs = (function(){
    var p = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
    return /mac|linux/i.test(p) ? 'mac' : 'win';
  })();

  window.renderHelperCmds = function(){
    var el = document.getElementById('qqHelperCmd');
    var run = document.getElementById('qqHelperRun');
    if(el) el.textContent = (helperOs === 'mac' ? 'curl' : 'curl.exe') + ' -O ' + location.origin + '/qq/openid-helper.mjs';
    if(run) run.textContent = 'node openid-helper.mjs AppID AppSecret';
    var box = document.getElementById('qqHelperOs');
    if(box) box.querySelectorAll('button').forEach(function(b){
      b.classList.toggle('on', b.dataset.os === helperOs);
    });
    var note = document.getElementById('qqHelperNote');
    if(note){
      note.innerHTML = helperOs === 'mac'
        ? '\u4E24\u6761<b>\u4F9D\u6B21\u6267\u884C</b>\u5373\u53EF\uFF08macOS / Linux \u4E0A\u4E5F\u53EF\u4EE5\u76F4\u63A5\u7528 <code>&amp;&amp;</code> \u8FDE\u8D77\u6765\uFF09\u3002\u7B2C\u4E8C\u6761\u91CC\u7684 AppID / AppSecret \u6362\u6210\u4E0A\u9762\u586B\u7684\u503C\uFF0C\u8DD1\u8D77\u6765\u540E 60 \u79D2\u5185\u7ED9\u673A\u5668\u4EBA\u53D1\u6761\u79C1\u804A\u3002'
        : '\u4E24\u6761<b>\u5206\u5F00\u6267\u884C</b>\uFF08PowerShell 5 \u4E0D\u8BA4 <code>&amp;&amp;</code>\uFF09\u3002\u7B2C\u4E8C\u6761\u91CC\u7684 AppID / AppSecret \u6362\u6210\u4E0A\u9762\u586B\u7684\u503C\uFF0C\u8DD1\u8D77\u6765\u540E 60 \u79D2\u5185\u7ED9\u673A\u5668\u4EBA\u53D1\u6761\u79C1\u804A\u3002';
    }
  };

  var osBox = document.getElementById('qqHelperOs');
  if(osBox) osBox.querySelectorAll('button').forEach(function(b){
    b.onclick = function(){ helperOs = b.dataset.os; window.renderHelperCmds(); };
  });

  var open = document.getElementById('notifyOpen');
  if(open) open.onclick = nvOpen;

  var close = document.getElementById('nvClose');
  if(close) close.onclick = function(){ document.getElementById('nvModal').hidden = true; };

  var mask = document.getElementById('nvModal');
  if(mask) mask.addEventListener('click', function(ev){ if(ev.target === this) this.hidden = true; });

  document.querySelectorAll('.nv-copy[data-copy]').forEach(function(b){
    b.onclick = function(){
      var el = document.getElementById(b.dataset.copy);
      if(!el) return;
      var txt = el.value || el.textContent || '';
      var done = function(){ b.textContent = '\u5DF2\u590D\u5236'; setTimeout(function(){ b.textContent = '\u590D\u5236'; }, 1400); };
      if(navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(txt).then(done, function(){ b.textContent = '\u590D\u5236\u5931\u8D25'; });
      } else {
        if(el.select) el.select();
        try { document.execCommand('copy'); done(); } catch(e){ b.textContent = '\u590D\u5236\u5931\u8D25'; }
      }
    };
  });

  var saveBtn = document.getElementById('nvSave');
  if(saveBtn) saveBtn.onclick = function(){
    saveBtn.disabled = true;
    document.getElementById('nvMsg').textContent = '\u4FDD\u5B58\u4E2D\u2026';
    nvSave().then(function(d){
      document.getElementById('nvMsg').textContent = d.channels && d.channels.length
        ? '\u5DF2\u4FDD\u5B58\uFF0C\u542F\u7528\uFF1A' + d.channels.join(' / ')
        : '\u5DF2\u4FDD\u5B58\uFF0C\u4F46\u8FD8\u6CA1\u6709\u586B\u5B8C\u6574\u542F\u7528\u7684\u6E20\u9053';
    }).catch(function(e){
      document.getElementById('nvMsg').textContent = '\u4FDD\u5B58\u5931\u8D25\uFF1A' + String(e.message || e);
    }).then(function(){ saveBtn.disabled = false; });
  };

  var testBtn = document.getElementById('nvTest');
  if(testBtn) testBtn.onclick = function(){
    testBtn.disabled = true;
    document.getElementById('nvMsg').textContent = '\u53D1\u9001\u4E2D\u2026';
    nvSave()
      .then(function(){ return api('/api/notify/test', { method:'POST', body:'{}' }); })
      .then(function(d){
        document.getElementById('nvMsg').textContent = d.errors && d.errors.length
          ? '\u90E8\u5206\u5931\u8D25\uFF1A' + d.errors.join('\uFF1B')
          : '\u5DF2\u53D1\u9001\u5230 ' + (d.channels || []).join(' / ');
      })
      .catch(function(e){
        document.getElementById('nvMsg').textContent = '\u53D1\u9001\u5931\u8D25\uFF1A' + String(e.message || e);
      })
      .then(function(){ testBtn.disabled = false; });
  };
})();
<\/script>

</body>
</html>`;
var worker_default = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const method = request.method.toUpperCase();
    try {
      if (path === "/" || path === "/index.html") return htmlResponse(PAGE);
      if (path === "/cron") {
        const c = requireCron(request, env);
        if (!c.ok) return c.res;
        // 幂等短路：今天已完成就跳过签到，但快照照写，保证曲线不断档
        if (env.KV) {
          const done = await env.KV.get("daydone:" + bjDateKey(Date.now())).catch(() => null);
          if (done) {
            ctx.waitUntil(snapshotHistory(env).catch(() => null));
            return json({ at: new Date(Date.now() + 8 * 36e5).toISOString().replace("Z", " +08:00"), daydone: true, skipped: true });
          }
        }
        const cronRun = await runAll(env, url.origin, false);
        ctx.waitUntil(snapshotHistory(env).catch(() => null));
        return json(cronRun);
      }
      if (path === "/oauth/callback" && method === "GET") return await Trae.fetch(request, traeEnv(env), ctx);
      if (path === "/oauth/probe") {
        return new Response("ok", { headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
      }
      if (path === "/api/ping" && method === "GET") {
        const a = requireAdmin(request, env);
        return a.ok ? json({ ok: true }) : a.res;
      }
      if (path === "/api/run-all" && method === "POST") {
        const a = requireAdmin(request, env);
        if (!a.ok) return a.res;
        const force = url.searchParams.get("force") === "1";
        const allRun = await runAll(env, url.origin, force);
        ctx.waitUntil(selfCall(env, url.origin, "/api/snapshot", {}).catch(() => null));
        // 封禁检测不再随签到自动触发：它会对每个账号打一次上游试探，
        // 既慢又会拉高风控概率。改为只在用户点「检测封禁」时才跑。
        return json(allRun);
      }
      if (path === "/api/bancheck" && method === "POST") {
        const auth = requireAdmin(request, env);
        if (!auth.ok) return auth.res;
        const onlyId = url.searchParams.get("id") || "";
        const list = (await platformAccounts(WorkBuddy, wbEnv(env), env, "/wb")) || [];
        const targets = onlyId ? list.filter((x) => String((x && x.id) || "") === String(onlyId)) : list;
        const rows = await Promise.all(
          targets.map(async (m) => {
            const id = String((m && m.id) || "");
            if (!id) return null;
            try {
              const d = await selfCall(env, "", "/wb/api/bancheck?id=" + encodeURIComponent(id), {});
              const r = Array.isArray(d.results) && d.results.length ? d.results[0] : null;
              return r || { id, label: (m && m.label) || id, banState: "unknown", banMsg: "\u65E0\u7ED3\u679C" };
            } catch (err) {
              return { id, label: (m && m.label) || id, banState: "unknown", banMsg: String((err && err.message) || err).slice(0, 160) };
            }
          })
        );
        const out = rows.filter(Boolean);
        return json({
          at: new Date(Date.now() + 8 * 36e5).toISOString().replace("Z", " +08:00"),
          accounts: out.length,
          banned: out.filter((r) => r.banState === "banned").length,
          results: out
        });
      }
      if (path === "/api/export" && method === "POST") {
        const auth = requireAdmin(request, env);
        if (!auth.ok) return auth.res;
        // 每个平台一次独立调用：导出要解密全部账号记录，放在同一 invocation 里
        // 会和签到一样撞上 50 次 subrequest 上限。
        const onlyId = url.searchParams.get("id") || "";
        const q = onlyId ? "?id=" + encodeURIComponent(onlyId) : "";
        const pick = async (prefix) => {
          try {
            const d = await selfCall(env, url.origin, prefix + "/api/export" + q, {});
            return d && Array.isArray(d.accounts) ? d : { platform: prefix.replace("/", ""), count: 0, accounts: [], error: d && d.error ? String(d.error) : "" };
          } catch (e) {
            return { platform: prefix.replace("/", ""), count: 0, accounts: [], error: String(e && e.message || e) };
          }
        };
        const [trae, wb] = await Promise.all([pick("/trae"), pick("/wb")]);
        const total = (trae.accounts || []).length + (wb.accounts || []).length;
        return json({
          ok: true,
          version: BUILD,
          exportedAt: Date.now(),
          exportedAtText: new Date(Date.now() + 8 * 36e5).toISOString().replace("T", " ").slice(0, 19),
          total,
          trae,
          wb
        });
      }
      if (path === "/api/balance" && method === "GET") {
        const auth = requireAdmin(request, env);
        if (!auth.ok) return auth.res;
        // 余额快照放 Cache API，不放 KV：
        // KV 免费版每天只有 1000 次写 + 1000 次 list，而余额每变一次
        // 就要写一次，前端还在轮询——写到后面就把额度烧完，
        // 连签到结果都写不进库。Cache API 不计入 KV 额度。
        var cachedObj = null;
        var cacheKey = null;
        try {
          cacheKey = new Request(new URL("/__bal-cache", url.origin).toString());
          const hit = await caches.default.match(cacheKey);
          if (hit) cachedObj = await hit.json();
        } catch {
          cachedObj = null;
        }
        if (cachedObj && url.searchParams.get("force") !== "1") {
          if (cachedObj.at && Date.now() - cachedObj.at < BAL_CACHE_TTL_MS) return json(cachedObj);
        }
        const bal = await balancesOf(env);
        if (cacheKey) {
          try {
            ctx.waitUntil(caches.default.put(cacheKey, new Response(JSON.stringify(bal), {
              headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "max-age=" + Math.floor(BAL_CACHE_TTL_MS / 1e3) }
            })));
          } catch {
          }
        }
        return json(bal);
      }
      if (path === "/api/update/check" && method === "GET") {
        const auth = requireAdmin(request, env);
        if (!auth.ok) return auth.res;
        const force = url.searchParams.get("force") === "1";
        const r = await checkUpdate(env, force);
        return json(r);
      }
      if (path === "/api/update/pull" && method === "POST") {
        const auth = requireAdmin(request, env);
        if (!auth.ok) return auth.res;
        const r = await pullUpdate(env);
        return json(r, r.ok ? 200 : 500);
      }
      if (path === "/api/history" && method === "GET") {
        const auth = requireAdmin(request, env);
        if (!auth.ok) return auth.res;
        const want = Math.max(1, Math.min(HIST_KEEP_DAYS, Number(url.searchParams.get("days")) || 30));
        const series = {};
        for (const key of ["trae", "wb"]) {
          let log = [];
          const raw = env.KV ? await env.KV.get(HIST_LOG_PREFIX + key) : null;
          if (raw) {
            try {
              log = JSON.parse(raw) || [];
            } catch {
              log = [];
            }
          }
          if (!Array.isArray(log)) log = [];
          series[key] = log.slice(-want);
        }
        let notifyLast = null;
        const nRaw = env.KV ? await env.KV.get("notify:last") : null;
        if (nRaw) {
          try {
            notifyLast = JSON.parse(nRaw);
          } catch {
            notifyLast = null;
          }
        }
        return json({ today: bjDateKey(Date.now()), days: want, series, notify: notifyLast });
      }
      if (path === "/api/snapshot" && method === "POST") {
        const c = requireCron(request, env);
        if (!c.ok) return c.res;
        return json(await snapshotHistory(env));
      }
      if (path === "/qq/openid-helper.mjs" && method === "GET") {
        return new Response(QQ_OPENID_HELPER, {
          headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store" }
        });
      }
      if (path === "/api/notify" && method === "GET") {
        const a = requireAdmin(request, env);
        if (!a.ok) return a.res;
        return json(await notifyConfigForUi(env));
      }
      if (path === "/api/notify" && method === "POST") {
        const a = requireAdmin(request, env);
        if (!a.ok) return a.res;
        const body = await request.json().catch(() => ({}));
        const prev = await loadNotifyConfig(env);
        const pick = /* @__PURE__ */ __name2((next, key, fallback) => {
          const v = String(next?.[key] ?? "").trim();
          return v || String(fallback?.[key] ?? "");
        }, "pick");
        const tIn = body.telegram || {};
        const qIn = body.qq || {};
        const cfg = {
          telegram: {
            enabled: tIn.enabled !== false,
            token: pick(tIn, "token", prev.telegram),
            chatId: String(tIn.chatId ?? "").trim()
          },
          qq: {
            enabled: qIn.enabled !== false,
            appId: String(qIn.appId ?? "").trim(),
            secret: pick(qIn, "secret", prev.qq),
            openid: String(qIn.openid ?? "").trim(),
            sandbox: !!qIn.sandbox
          }
        };
        await saveNotifyConfig(env, cfg);
        const ch = await notifyChannels(env);
        return json({ ok: true, channels: Object.keys(ch) });
      }
      if (path === "/api/notify/test" && method === "POST") {
        const a = requireAdmin(request, env);
        if (!a.ok) return a.res;
        const ch = await notifyChannels(env);
        if (!Object.keys(ch).length) {
          return json({ error: "\u8FD8\u6CA1\u6709\u914D\u7F6E\u901A\u77E5\u6E20\u9053\uFF1A\u5148\u5728\u9875\u9762\u91CC\u628A Telegram \u6216 QQ \u673A\u5668\u4EBA\u586B\u597D" }, 400);
        }
        const demo = {
          at: new Date(Date.now() + 8 * 36e5).toISOString().replace("Z", " +08:00"),
          trae: { results: [{ label: "\u793A\u4F8B\u8D26\u53F7", state: "checked", msg: "+50 \u79EF\u5206" }] },
          wb: { results: [{ label: "\u793A\u4F8B\u4E3B\u53F7", state: "skipped", msg: "\u4ECA\u65E5\u5DF2\u5B8C\u6210" }] }
        };
        const r = await notifyRun(env, demo);
        return json({ ...r, channels: Object.keys(ch) });
      }
      if (path === "/trae" || path === "/wb") return Response.redirect(url.origin + "/", 302);
      if (path.startsWith("/trae/")) {
        const r_trae = await Trae.fetch(repath(request, path.slice(5) || "/"), traeEnv(env), ctx);
        if (path.endsWith("/api/run") && method === "POST" && !url.searchParams.get("id")) ctx.waitUntil(snapshotHistory(env).catch(() => null));
        return r_trae;
      }
      if (path.startsWith("/wb/")) {
        const r_wb = await WorkBuddy.fetch(repath(request, path.slice(3) || "/"), wbEnv(env), ctx);
        if (path.endsWith("/api/run") && method === "POST" && !url.searchParams.get("id")) ctx.waitUntil(snapshotHistory(env).catch(() => null));
        return r_wb;
      }
      return json({ error: "not found" }, 404);
    } catch (e) {
      return json({ error: e.message || String(e) }, 500);
    }
  },
  /**
   * Cloudflare Cron Trigger。
   *
   * 只保留一条触发器："10 0 * * *"（每天 08:10 北京）→ 签到 + 快照。
   *
   * 封禁检测已从 cron 彻底移出：它会对每个账号打一次上游试探，
   * 每小时一轮既慢又拉高风控概率，改为只在用户点「检测封禁」时才跑。
   */
  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      (async () => {
        try {
          // 幂等短路：今天已完成就不再跑签到（避免无谓的上游请求），
          // 但快照必须照写 —— 否则曲线会断档，历史积累不起来。
          let alreadyDone = false;
          if (env.KV) {
            const done = await env.KV.get("daydone:" + bjDateKey(Date.now())).catch(() => null);
            alreadyDone = !!done;
          }
          if (alreadyDone) {
            console.log("cron: today already done, snapshot only");
          } else {
            const cronResult = await runAll(env, "https://cron.internal", false);
            console.log("cron done:", JSON.stringify({ at: cronResult && cronResult.at, notifyError: cronResult && cronResult.notifyError || null }));
          }
          await selfCall(env, "https://cron.internal", "/api/snapshot", {});
        } catch (err) {
          console.log("cron failed:", String(err && err.message || err));
        }
      })()
    );
  }
};
async function dispatchGithub(env) {
  const repo = env.GH_REPO;
  const workflow = env.GH_WORKFLOW;
  if (!repo || !workflow || !env.GH_PAT) return "github-config-missing";
  const res = await fetch(
    `https://api.github.com/repos/${repo}/actions/workflows/${workflow}/dispatches`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.GH_PAT}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "User-Agent": "workbuddy-checkin-worker"
      },
      body: JSON.stringify({ ref: env.GH_REF || "main" })
    }
  );
  if (res.status === 204) return "github-dispatched";
  const body = await res.text();
  return `github-failed ${res.status}: ${body.slice(0, 160)}`;
}
__name(dispatchGithub, "dispatchGithub");
__name2(dispatchGithub, "dispatchGithub");

/* ==================== GitHub 版本巡查 / 一键更新 ====================
 * 更新源是项目自己的代码仓库（worker.js 在根目录），不是签到 Actions 仓库。
 * 判断「有没有更新」不能只比 BUILD 字符串——版本号常常忘了改。
 * 用 worker.js 的 git blob sha 比：GitHub contents API 返回的 sha 就是 blob sha，
 * 本地部署时算出同一个值写进 KV。只有 worker.js 这个文件真的变了才提示，
 * 仓库里改 README 或别的文件不会误报。
 */
var UPDATE_REPO_FALLBACK = "king78big/workbuddy-checkin-live";
var UPDATE_BRANCH_FALLBACK = "main";
var UPDATE_CACHE_MS = 6e5;
var UPD_DEPLOYED_KEY = "upd:deployed";

function updRepo(env) {
  return String((env && env.UPDATE_REPO) || UPDATE_REPO_FALLBACK).trim();
}
function updBranch(env) {
  return String((env && env.UPDATE_BRANCH) || UPDATE_BRANCH_FALLBACK).trim();
}
__name(updRepo, "updRepo");
__name(updBranch, "updBranch");

// git 的 blob 哈希 = sha1("blob <字节数>\0" + 内容)。GitHub contents API 的 sha 正是它。
async function gitBlobSha(text) {
  const enc = new TextEncoder();
  const body = enc.encode(text);
  const head = enc.encode("blob " + body.length + "\0");
  const buf = new Uint8Array(head.length + body.length);
  buf.set(head, 0);
  buf.set(body, head.length);
  const d = await crypto.subtle.digest("SHA-1", buf);
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(gitBlobSha, "gitBlobSha");
__name2(gitBlobSha, "gitBlobSha");

async function ghJson(url, env, timeout = 12e3) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const headers = {
      Accept: "application/vnd.github+json",
      "User-Agent": "workbuddy-checkin-worker"
    };
    // 公开仓库不强制要 token；带上 token 只是把限额从 60/小时 提到 5000/小时
    if (env && env.GH_PAT) headers.Authorization = `Bearer ${env.GH_PAT}`;
    const res = await fetch(url, { headers, signal: ctrl.signal });
    const text = await res.text();
    let json3 = null;
    try {
      json3 = JSON.parse(text);
    } catch {
    }
    return { status: res.status, json: json3, text };
  } finally {
    clearTimeout(timer);
  }
}
__name(ghJson, "ghJson");
__name2(ghJson, "ghJson");

// 远端 worker.js 的 blob sha + 最近一次提交信息（提交信息只用来给横幅配一句说明）
async function remoteFile(env) {
  const repo = updRepo(env);
  const branch = updBranch(env);
  const f = await ghJson(`https://api.github.com/repos/${repo}/contents/worker.js?ref=${encodeURIComponent(branch)}`, env);
  if (f.status !== 200 || !f.json || !f.json.sha) {
    return { err: "contents HTTP " + f.status + " " + String(f.text || "").slice(0, 120) };
  }
  const out = {
    blob: String(f.json.sha),
    size: Number(f.json.size) || 0,
    date: "",
    msg: "",
    url: String(f.json.html_url || "")
  };
  const cm = await ghJson(`https://api.github.com/repos/${repo}/commits?sha=${encodeURIComponent(branch)}&path=worker.js&per_page=1`, env);
  if (cm.status === 200 && Array.isArray(cm.json) && cm.json.length) {
    const head = cm.json[0];
    out.date = String(head.commit?.author?.date || "");
    out.msg = String((head.commit?.message || "").split("\n")[0]).slice(0, 140);
    if (head.html_url) out.url = String(head.html_url);
  }
  return out;
}
__name(remoteFile, "remoteFile");
__name2(remoteFile, "remoteFile");

async function deployedBlob(env) {
  if (env.KV) {
    try {
      const raw = await env.KV.get(UPD_DEPLOYED_KEY);
      if (raw) {
        const j = JSON.parse(raw);
        if (j && j.blob) return String(j.blob);
      }
    } catch {
    }
  }
  return "";
}
__name(deployedBlob, "deployedBlob");
__name2(deployedBlob, "deployedBlob");

// 查远端 worker.js 的 blob sha，和「线上这份代码的 blob sha」比。
// 结果写 KV 缓存，避免每次打开页面都打 GitHub。
async function checkUpdate(env, force) {
  const repo = updRepo(env);
  const branch = updBranch(env);
  const cacheKey = "upd:check:" + repo + "@" + branch;
  if (env.KV && !force) {
    try {
      const raw = await env.KV.get(cacheKey);
      if (raw) {
        const c = JSON.parse(raw);
        if (c && c.at && Date.now() - c.at < UPDATE_CACHE_MS) return c;
      }
    } catch {
    }
  }
  const out = {
    at: Date.now(),
    repo,
    branch,
    localVersion: BUILD,
    localBlob: await deployedBlob(env),
    remoteBlob: "",
    remoteSize: 0,
    remoteDate: "",
    remoteMsg: "",
    remoteUrl: "",
    hasUpdate: false,
    reason: "",
    err: null
  };
  try {
    const rf = await remoteFile(env);
    if (rf.err) {
      out.err = rf.err;
      return out;
    }
    out.remoteBlob = rf.blob;
    out.remoteSize = rf.size;
    out.remoteDate = rf.date;
    out.remoteMsg = rf.msg;
    out.remoteUrl = rf.url;
    if (out.localBlob) {
      out.hasUpdate = out.localBlob !== rf.blob;
      out.reason = out.hasUpdate ? "GitHub 上的 worker.js 与线上不同" : "已是最新";
    } else {
      // 没有部署记录：退化成「远端 BUILD 与本地不同就算有更新」
      const rawUrl = `https://raw.githubusercontent.com/${repo}/${encodeURIComponent(branch)}/worker.js`;
      const r = await fetch(rawUrl, { headers: { "User-Agent": "workbuddy-checkin-worker" } });
      const txt = await r.text();
      const m = txt.match(/var BUILD = "([^"]+)"/);
      out.remoteVersion = m ? m[1] : "";
      out.hasUpdate = !!out.remoteVersion && out.remoteVersion !== BUILD;
      out.reason = out.hasUpdate ? `BUILD ${BUILD} → ${out.remoteVersion}` : "已是最新";
    }
  } catch (e) {
    out.err = String((e && e.message) || e).slice(0, 200);
  }
  if (env.KV) env.KV.put(cacheKey, JSON.stringify(out)).catch(() => null);
  return out;
}
__name(checkUpdate, "checkUpdate");
__name2(checkUpdate, "checkUpdate");

// 一键更新：Worker 运行时不能改自己的代码，唯一可靠的自更新路径是
// 「从 GitHub 拉最新 worker.js → 用 Cloudflare API 覆盖自己」。
// 走 /content 端点：只换代码，线上全部绑定原样保留（实测 18 个绑定一个不少）。
// 需要 CF_API_TOKEN（Workers 脚本:编辑）+ CF_ACCOUNT_ID。
async function pullUpdate(env) {
  const repo = updRepo(env);
  const branch = updBranch(env);
  const token = String(env.CF_API_TOKEN || "");
  const account = String(env.CF_ACCOUNT_ID || "");
  const script = String(env.CF_SCRIPT_NAME || "workbuddy-checkin");
  if (!token || !account) {
    return { ok: false, error: "缺少 CF_API_TOKEN / CF_ACCOUNT_ID 绑定，无法自更新" };
  }
  const rf = await remoteFile(env);
  if (rf.err) return { ok: false, error: "查 GitHub 失败：" + rf.err };
  const rawUrl = `https://raw.githubusercontent.com/${repo}/${encodeURIComponent(branch)}/worker.js`;
  const r = await fetch(rawUrl, { headers: { "User-Agent": "workbuddy-checkin-worker" } });
  if (r.status !== 200) {
    return { ok: false, error: "拉取 worker.js 失败 HTTP " + r.status };
  }
  const code = await r.text();
  if (!code || code.length < 10000 || !/var BUILD = "/.test(code)) {
    return { ok: false, error: "拉到的内容不像 worker.js（" + code.length + " 字节）" };
  }
  const blob = await gitBlobSha(code);
  const api = "https://api.cloudflare.com/client/v4";
  const fd = new FormData();
  fd.set("metadata", new Blob([JSON.stringify({ main_module: "worker.js" })], { type: "application/json" }), "metadata.json");
  fd.set("worker.js", new Blob([code], { type: "application/javascript+module" }), "worker.js");
  const put = await fetch(`${api}/accounts/${account}/workers/scripts/${script}/content`, {
    method: "PUT",
    headers: { Authorization: "Bearer " + token },
    body: fd
  });
  const pt = await put.text();
  if (put.status !== 200) {
    return { ok: false, error: "部署失败 HTTP " + put.status + " " + pt.slice(0, 200) };
  }
  const nb = /var BUILD = "([^"]+)"/.exec(code);
  if (env.KV) {
    await env.KV.put(UPD_DEPLOYED_KEY, JSON.stringify({ blob, at: Date.now(), by: "one-click" })).catch(() => null);
    await env.KV.delete("upd:check:" + repo + "@" + branch).catch(() => null);
  }
  return { ok: true, version: nb ? nb[1] : "", blob, bytes: code.length, at: Date.now() };
}
__name(pullUpdate, "pullUpdate");
__name2(pullUpdate, "pullUpdate");
var index_default = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/trigger-github") {
      const token = request.headers.get("x-admin-token") || "";
      if (!safeEqual(token, env.ADMIN_TOKEN)) {
        return new Response(JSON.stringify({ error: "unauthorized" }), {
          status: 401,
          headers: { "Content-Type": "application/json" }
        });
      }
      const result = await dispatchGithub(env);
      return new Response(JSON.stringify({ at: (/* @__PURE__ */ new Date()).toISOString(), result }), {
        headers: { "Content-Type": "application/json" }
      });
    }
    return worker_default.fetch(request, env, ctx);
  },
  async scheduled(event, env, ctx) {
    if (typeof worker_default.scheduled === "function") {
      await worker_default.scheduled(event, env, ctx);
    }
    ctx.waitUntil(dispatchGithub(env).then((r) => console.log("github:", r)));
  }
};
export {
  index_default as default
};
//# sourceMappingURL=worker.js.map
