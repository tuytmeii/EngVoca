const admin = require("firebase-admin");
const path = require("path");
const serviceAccount = require(path.join(__dirname, "serviceAccountKey.json"));

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

const db = admin.firestore();

async function verifyData() {
  const wordsSnap = await db.collection("words").get();
  console.log(`📊 Tổng số words trong Firestore: ${wordsSnap.size}`);

  const topicsSnap = await db.collection("topics").get();
  console.log(`📊 Tổng số topics trong Firestore: ${topicsSnap.size}`);

  const versionCounts = {};
  wordsSnap.docs.forEach(doc => {
    const cv = doc.data().contentVersion;
    const key = cv === undefined ? "UNDEFINED" : String(cv);
    versionCounts[key] = (versionCounts[key] || 0) + 1;
  });
  console.log("\n📦 Phân bố contentVersion (words):", versionCounts);

  console.log("\n📝 10 từ mới nhất:");
  const recent = wordsSnap.docs
    .filter(d => d.data().created_at)
    .sort((a, b) => (b.data().created_at || "").localeCompare(a.data().created_at || ""))
    .slice(0, 10);
  recent.forEach(doc => {
    const d = doc.data();
    console.log(`  - ${d.word} (cv=${d.contentVersion}, created=${d.created_at})`);
  });

  const usersSnap = await db.collection("users").get();
  console.log(`\n👥 Tổng số users: ${usersSnap.size}`);
  usersSnap.docs.forEach(u => {
    const d = u.data();
    if (d.role) console.log(`   - User: ${d.email || d.displayName} -> Role: ${d.role}`);
  });

  // Check system docs
  console.log("\n⚙️ System documents:");
  const systemDocs = ["contentVersion", "config", "featureFlags", "pendingRelease"];
  for (const docName of systemDocs) {
    const snap = await db.doc(`system/${docName}`).get();
    console.log(`   - system/${docName}: ${snap.exists ? "✅ EXISTS" : "❌ MISSING"}`);
  }

  // Check announcements
  const annSnap = await db.collection("announcements").get();
  console.log(`\n📢 Tổng số announcements: ${annSnap.size}`);
}

verifyData().catch(console.error).finally(() => process.exit(0));
