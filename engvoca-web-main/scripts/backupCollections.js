/**
 * Backup Firestore collections trước migration lớn.
 *
 * Usage:
 *   node scripts/backupCollections.js                     # dry-run: chỉ đếm records
 *   node scripts/backupCollections.js --write             # ghi file JSON ra backups/
 *   node scripts/backupCollections.js --write --collections topics,words
 *
 * Mỗi collection được export thành backups/<name>-<timestamp>.json với:
 *   { collection, exportedAt, count, docs: [{ id, data }] }
 *
 * Idempotent, an toàn chạy lại; không bao giờ ghi lên Firestore.
 */
const admin = require("firebase-admin");
const fs = require("fs");
const path = require("path");

const serviceAccountPath = path.join(__dirname, "serviceAccountKey.json");
if (!fs.existsSync(serviceAccountPath)) {
  console.error("❌ Missing scripts/serviceAccountKey.json — cannot access Firestore.");
  process.exit(1);
}

admin.initializeApp({
  credential: admin.credential.cert(require(serviceAccountPath)),
});
const db = admin.firestore();

const DEFAULT_COLLECTIONS = [
  "topics",
  "words",
  "users",
  "announcements",
  "plans",
  "payments",
  "ai_logs",
  "adminLogs",
  "feedback",
  "system",
  "config",
  "releases",
];

const args = process.argv.slice(2);
const writeMode = args.includes("--write");
const collectionsArgIdx = args.indexOf("--collections");
const requested = collectionsArgIdx !== -1
  ? args[collectionsArgIdx + 1]?.split(",").map((s) => s.trim()).filter(Boolean)
  : null;
const collections = requested && requested.length ? requested : DEFAULT_COLLECTIONS;

// users/{uid}/wordProgress là subcollection quan trọng nhất — backup riêng cho từng user.
const BACKUP_USERS_SUBCOLLECTIONS = ["wordProgress", "badges", "studyTimeHistory", "practiceHistory", "quizResults"];

async function exportCollection(name) {
  const snap = await db.collection(name).get();
  return snap.docs.map((d) => ({ id: d.id, data: d.data() }));
}

async function exportUserSubcollection(userId, sub) {
  const snap = await db.collection("users").doc(userId).collection(sub).get();
  return snap.docs.map((d) => ({ id: d.id, data: d.data() }));
}

async function main() {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const outDir = path.join(__dirname, "..", "backups");
  if (writeMode && !fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  const summary = [];
  for (const name of collections) {
    try {
      const docs = await exportCollection(name);
      summary.push({ collection: name, count: docs.length, ok: true });
      console.log(`📦 ${name}: ${docs.length} docs${writeMode ? " → saved" : " (dry-run, dùng --write để lưu)"}`);

      if (writeMode) {
        const file = path.join(outDir, `${name}-${stamp}.json`);
        fs.writeFileSync(file, JSON.stringify({ collection: name, exportedAt: new Date().toISOString(), count: docs.length, docs }, null, 2));
      }

      // Backup subcollections của users (wordProgress v.v.)
      if (name === "users") {
        let subTotal = 0;
        for (const userDoc of docs) {
          for (const sub of BACKUP_USERS_SUBCOLLECTIONS) {
            const subDocs = await exportUserSubcollection(userDoc.id, sub);
            if (subDocs.length === 0) continue;
            subTotal += subDocs.length;
            if (writeMode) {
              const file = path.join(outDir, `users_${userDoc.id}_${sub}-${stamp}.json`);
              fs.writeFileSync(file, JSON.stringify({ collection: `users/${userDoc.id}/${sub}`, exportedAt: new Date().toISOString(), count: subDocs.length, docs: subDocs }, null, 2));
            }
          }
        }
        console.log(`   ↳ users subcollections (${BACKUP_USERS_SUBCOLLECTIONS.join(", ")}): ${subTotal} docs`);
      }
    } catch (err) {
      summary.push({ collection: name, ok: false, error: err.message });
      console.error(`❌ ${name}: ${err.message}`);
    }
  }

  console.log("\n===== BACKUP SUMMARY =====");
  for (const s of summary) {
    console.log(s.ok ? `✅ ${s.collection}: ${s.count}` : `❌ ${s.collection}: ${s.error}`);
  }
  const total = summary.reduce((sum, s) => sum + (s.count || 0), 0);
  console.log(`Total: ${total} docs across ${summary.length} collections. Mode: ${writeMode ? "WRITE" : "DRY-RUN"}`);
  process.exit(0);
}

main().catch((err) => {
  console.error("Backup failed:", err);
  process.exit(1);
});
