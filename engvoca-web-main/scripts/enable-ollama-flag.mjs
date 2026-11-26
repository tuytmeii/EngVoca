// Bat/tat feature flag `ollama_enabled` trong Firestore (config/featureFlags)
// Chay: node scripts/enable-ollama-flag.mjs [on|off]   (mac dinh: on)
import fs from "node:fs";
import path from "node:path";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

const envPath = path.resolve(process.cwd(), ".env.local");
for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (!m) continue;
  let v = m[2];
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
  if (!(m[1] in process.env)) process.env[m[1]] = v;
}

const enabled = (process.argv[2] || "on") !== "off";

initializeApp({
  credential: cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n"),
  }),
});

const db = getFirestore();
const ref = db.doc("config/featureFlags");
const snap = await ref.get();
const existing = snap.exists ? snap.data()?.flags?.ollama_enabled : null;

await ref.set(
  {
    flags: {
      ollama_enabled: {
        enabled,
        label: existing?.label || "Ollama AI (local LLM)",
        description: existing?.description || "Dung Ollama qua proxy /api/ai truoc, loi thi fallback Gemini/OpenAI",
        createdAt: existing?.createdAt || new Date().toISOString(),
      },
    },
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: "script:enable-ollama-flag",
  },
  { merge: true }
);

const after = (await ref.get()).data()?.flags?.ollama_enabled;
console.log("ollama_enabled.enabled =", after?.enabled);
