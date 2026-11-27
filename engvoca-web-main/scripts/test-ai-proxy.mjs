// Test tich hop /api/ai voi ID token that (uid test: ai-proxy-test)
// Chay: node scripts/test-ai-proxy.mjs [baseUrl]
import fs from "node:fs";
import path from "node:path";
import { initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const envPath = path.resolve(process.cwd(), ".env.local");
for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (!m) continue;
  let v = m[2];
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
  if (!(m[1] in process.env)) process.env[m[1]] = v;
}

const BASE = process.argv[2] || "http://localhost:3000";
const app = initializeApp({
  credential: cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n"),
  }),
});

const custom = await getAuth(app).createCustomToken("ai-proxy-test");
const res = await fetch(
  `https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${process.env.NEXT_PUBLIC_FIREBASE_API_KEY}`,
  { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: custom, returnSecureToken: true }) }
);
const j = await res.json();
if (!j.idToken) { console.log("Khong lay duoc idToken:", j.error?.message || "unknown"); process.exit(1); }
const idToken = j.idToken;

async function call(label, body) {
  const t0 = Date.now();
  const r = await fetch(`${BASE}/api/ai`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
    body: JSON.stringify(body),
  });
  let data = {};
  try { data = await r.json(); } catch {}
  const preview = data.content ? String(data.content).replace(/\s+/g, " ").slice(0, 90) : "";
  console.log(`[${label}] http=${r.status} ok=${data.ok} source=${data.source || "-"} reason=${data.reason || "-"} model=${data.model || "-"} latency=${data.latencyMs ?? "-"}ms total=${Date.now() - t0}ms`);
  if (preview) console.log(`   -> ${preview}`);
  return { status: r.status, data };
}

const w = "resilient" + (process.argv[3] || "");
const exMsgs = [{ role: "user", content: `Viet 2 cau vi du tieng Anh voi tu "${w}" (nghia: kien cuong), moi cau kem ban dich tieng Viet theo dang: English — Tieng Viet` }];
await call("1 examples (lan 1)", { feature: "examples", messages: exMsgs, cacheKey: w, requiredWord: w });
await call("2 examples (lan 2 -> cache)", { feature: "examples", messages: exMsgs, cacheKey: w, requiredWord: w });
await call("3 synonyms", { feature: "synonyms", messages: [{ role: "user", content: "Neu 3 tu dong nghia cua 'important' va giai thich ngan bang tieng Viet" }], cacheKey: "important" + w, requiredWord: "important" });
await call("4 evaluate", { feature: "evaluate", messages: [{ role: "user", content: "Danh gia cau: 'I improve my english every day'. Chi ra loi va sua bang tieng Viet." }] });
await call("5 chat", { feature: "chat", messages: [{ role: "system", content: "Ban la gia su tieng Anh, tra loi bang tieng Viet ngan gon." }, { role: "user", content: "Khac nhau giua make va do?" }] });
await call("6 bad feature", { feature: "zzz", messages: exMsgs });
await call("7 missing messages", { feature: "examples" });

console.log("--- rate limit: ban 12 request lien tiep (cache) ---");
let limited = 0;
for (let i = 0; i < 12; i++) {
  const r = await call(`rl${i + 1}`, { feature: "examples", messages: exMsgs, cacheKey: w, requiredWord: w });
  if (r.status === 429 || r.data?.reason === "rate_limited") limited++;
}
console.log("So request bi rate-limit:", limited);
