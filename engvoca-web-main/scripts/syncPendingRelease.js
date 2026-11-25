/**
 * Recalculate and fix pendingRelease counters based on actual draft documents
 * Usage: node scripts/syncPendingRelease.js
 */

const admin = require("firebase-admin");
const path = require("path");

const serviceAccount = require(path.join(__dirname, "serviceAccountKey.json"));

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

const db = admin.firestore();

async function syncPendingRelease() {
  console.log("🔧 Syncing pendingRelease counters with actual drafts...\n");

  try {
    // Count draft topics
    const topicsSnap = await db.collection("topics")
      .where("contentVersion", "==", 0)
      .get();
    const pendingTopicsCount = topicsSnap.size;

    // Count draft words
    const wordsSnap = await db.collection("words")
      .where("contentVersion", "==", 0)
      .get();
    const pendingWordsCount = wordsSnap.size;

    console.log(`Found ${pendingTopicsCount} draft topics.`);
    console.log(`Found ${pendingWordsCount} draft words.`);

    // Update pendingRelease
    const pendingRef = db.doc("system/pendingRelease");
    const docSnap = await pendingRef.get();
    
    let changesSummary = [];
    if (docSnap.exists) {
      changesSummary = docSnap.data().changesSummary || [];
    }

    if (changesSummary.length === 0 && (pendingTopicsCount > 0 || pendingWordsCount > 0)) {
       changesSummary.push("[System] Đã khôi phục dữ liệu chờ xuất bản từ hệ thống");
    }

    await pendingRef.set({
      pendingTopicsCount,
      pendingWordsCount,
      changesSummary,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });

    console.log("\n✅ system/pendingRelease updated successfully!");
  } catch (error) {
    console.error("❌ Error:", error.message);
  }
  process.exit(0);
}

syncPendingRelease();
