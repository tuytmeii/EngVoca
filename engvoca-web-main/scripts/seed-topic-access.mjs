import fs from "node:fs";
import path from "node:path";
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

function loadEnv() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) throw new Error(`Missing ${envPath}`);
  const env = {};
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    env[match[1]] = value;
  }
  return env;
}

function normalizePlan(value) {
  const plan = String(value || "").trim().toLowerCase();
  return ["free", "plus", "premium"].includes(plan) ? plan : null;
}

function topicParent(topic) {
  return topic.parent_id ?? topic.parentId ?? null;
}

function orderOf(topic) {
  return Number(topic.order_index ?? topic.order ?? 0) || 0;
}

const args = new Set(process.argv.slice(2));
const apply = args.has("--apply");
const env = loadEnv();

initializeApp({
  credential: cert({
    projectId: env.FIREBASE_PROJECT_ID,
    clientEmail: env.FIREBASE_CLIENT_EMAIL,
    privateKey: (env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n"),
  }),
});

const db = getFirestore();
const snapshot = await db.collection("topics").get();
const topics = snapshot.docs
  .map((doc) => ({ id: doc.id, ...doc.data() }))
  .filter((topic) => !topic.deleted && (!topic.status || topic.status === "published"))
  .sort((a, b) => orderOf(a) - orderOf(b) || String(a.name || "").localeCompare(String(b.name || "")));

const parents = topics.filter((topic) => !topicParent(topic));
const freeParentIds = new Set(parents.slice(0, 5).map((topic) => topic.id));
const byId = new Map(topics.map((topic) => [topic.id, topic]));
const proposed = new Map();

function infer(topic) {
  const existing = normalizePlan(topic.requiredPlan);
  if (existing) return existing;
  const parentId = topicParent(topic);
  if (parentId && byId.has(parentId)) return infer(byId.get(parentId));
  return freeParentIds.has(topic.id) ? "free" : "plus";
}

for (const topic of topics) proposed.set(topic.id, infer(topic));

const counts = { free: 0, plus: 0, premium: 0 };
for (const plan of proposed.values()) counts[plan] += 1;

console.log(`Mode: ${apply ? "APPLY" : "DRY-RUN"}`);
console.log(`Published topics: ${topics.length}; parent topics: ${parents.length}`);
console.log(`Free parent seed IDs: ${[...freeParentIds].join(", ") || "none"}`);
console.log(`Proposed totals: free=${counts.free}, plus=${counts.plus}, premium=${counts.premium}`);
console.log("\nID | Parent | Order | Name | Existing | Proposed");
console.log("-".repeat(120));
for (const topic of topics) {
  const existing = normalizePlan(topic.requiredPlan) || "(missing)";
  console.log([
    topic.id,
    topicParent(topic) || "(parent)",
    orderOf(topic),
    String(topic.name || "").replace(/\|/g, "/"),
    existing,
    proposed.get(topic.id),
  ].join(" | "));
}

if (!apply) {
  console.log("\nNo data was changed. Run with --apply to write requiredPlan fields.");
  process.exit(0);
}

let batch = db.batch();
let writes = 0;
for (const topic of topics) {
  const nextPlan = proposed.get(topic.id);
  if (normalizePlan(topic.requiredPlan) === nextPlan) continue;
  batch.update(db.collection("topics").doc(topic.id), {
    requiredPlan: nextPlan,
    updatedAt: new Date(),
  });
  writes += 1;
  if (writes % 400 === 0) {
    await batch.commit();
    batch = db.batch();
  }
}
if (writes % 400 !== 0) await batch.commit();
console.log(`\nApplied requiredPlan to ${writes} topic documents.`);
