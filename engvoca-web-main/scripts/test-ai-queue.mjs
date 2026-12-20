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
const N = Number(process.argv[3] || 5);
const app = initializeApp({ credential: cert({ projectId: process.env.FIREBASE_PROJECT_ID, clientEmail: process.env.FIREBASE_CLIENT_EMAIL, privateKey: (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n") }) });
const custom = await getAuth(app).createCustomToken("ai-proxy-queue-test");
const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${process.env.NEXT_PUBLIC_FIREBASE_API_KEY}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: custom, returnSecureToken: true }) });
const j = await res.json();
if (!j.idToken) { console.log("no idToken", j.error?.message); process.exit(1); }
const words = ["apple","river","bridge","garden","window","candle","mirror","pencil"];
const t0 = Date.now();
const jobs = Array.from({ length: N }, (_, i) => (async () => {
  const s = Date.now();
  const r = await fetch(`${BASE}/api/ai`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${j.idToken}` }, body: JSON.stringify({ feature: "examples", messages: [{ role: "user", content: `Write 2 short English example sentences using the word "${words[i % words.length]}", each with a Vietnamese translation.` }], maxTokens: 200, cacheKey: `queue-test-${Date.now()}-${i}` }) });
  const d = await r.json().catch(() => ({}));
  return { i, word: words[i % words.length], http: r.status, ok: d.ok, source: d.source, reason: d.reason, client_ms: Date.now() - s, finished_at_ms: Date.now() - t0 };
})());
const out = await Promise.all(jobs);
out.sort((a, b) => a.finished_at_ms - b.finished_at_ms);
for (const o of out) console.log(JSON.stringify(o));
console.log("total_ms", Date.now() - t0);
process.exit(0);