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
const BASE = "http://localhost:3000";
const app = initializeApp({ credential: cert({ projectId: process.env.FIREBASE_PROJECT_ID, clientEmail: process.env.FIREBASE_CLIENT_EMAIL, privateKey: (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n") }) });
const custom = await getAuth(app).createCustomToken("ai-latency-test");
const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${process.env.NEXT_PUBLIC_FIREBASE_API_KEY}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: custom, returnSecureToken: true }) });
const j = await res.json();
if (!j.idToken) { console.log("no idToken", j.error?.message); process.exit(1); }
const sys = "Bạn là trợ lý học tiếng Anh cho người Việt. Trả lời bằng tiếng Việt trừ phần ví dụ tiếng Anh.";
const tests = [
  ["examples", 'Từ "improve" (v), nghĩa: cải thiện. Viết 3 câu ví dụ tiếng Anh ngắn, in đậm từ improve bằng **...**, kèm bản dịch tiếng Việt.', "improve"],
  ["synonyms", 'Từ "begin" (v), nghĩa: bắt đầu. Nêu 2 từ đồng nghĩa phổ biến và so sánh với "begin" bằng tiếng Việt, tối đa 120 từ.', "begin"],
  ["usage", 'Từ "present" (v), nghĩa: trình bày. Giải thích cách dùng CHÍNH từ "present" bằng tiếng Việt, tối đa 120 từ.', "present"],
  ["evaluate", 'Người học đặt câu với từ "book" (đặt chỗ): "I book a table for dinner yesterday." Nhận xét đúng/sai ngữ pháp bằng tiếng Việt và sửa lại.', null],
  ["story", 'Viết một truyện ngắn tiếng Anh 5 câu dùng các từ: improve (cải thiện), begin (bắt đầu), present (trình bày). Kèm dịch tiếng Việt.', null],
  ["chat", "Làm sao để nhớ từ vựng lâu hơn? Trả lời ngắn gọn.", null],
];
const out = [];
for (const [feature, prompt, requiredWord] of tests) {
  const s = Date.now();
  const r = await fetch(`${BASE}/api/ai`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${j.idToken}` }, body: JSON.stringify({ feature, messages: [{ role: "system", content: sys }, { role: "user", content: prompt }], maxTokens: 400, cacheKey: `lat-${Date.now()}-${feature}`, requiredWord }) });
  const d = await r.json().catch(() => ({}));
  const ms = Date.now() - s;
  out.push(ms);
  console.log(JSON.stringify({ feature, http: r.status, ok: d.ok, source: d.source, reason: d.reason, ms }));
  await new Promise((x) => setTimeout(x, 7000));
}
console.log("avg_ms", Math.round(out.reduce((a, b) => a + b, 0) / out.length));
process.exit(0);