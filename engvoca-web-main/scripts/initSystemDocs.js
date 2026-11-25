const admin = require("firebase-admin");
const path = require("path");
const serviceAccount = require(path.join(__dirname, "serviceAccountKey.json"));

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

const db = admin.firestore();

async function initSystemDocs() {
  console.log("🔧 Initializing system documents...\n");
  try {
    // 1. system/contentVersion
    await db.doc("system/contentVersion").set({
      wordsVersion: 1,
      topicsVersion: 1,
      schemaVersion: 1,
      lastUpdatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });
    console.log("✅ system/contentVersion initialized");

    // 2. system/pendingRelease
    await db.doc("system/pendingRelease").set({
      pendingWordsCount: 0,
      pendingTopicsCount: 0,
      changesSummary: [],
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });
    console.log("✅ system/pendingRelease initialized");

    // 3. system/config
    await db.doc("system/config").set({
      maintenanceMode: false,
      defaultDailyGoal: 15,
    }, { merge: true });
    console.log("✅ system/config initialized");

    // 4. system/featureFlags
    await db.doc("system/featureFlags").set({
      betaAIDictionary: true,
      premiumContent: false,
    }, { merge: true });
    console.log("✅ system/featureFlags initialized");

    console.log("\n🎉 All system documents initialized successfully!");
  } catch (error) {
    console.error("❌ Error:", error.message);
  }
  process.exit(0);
}

initSystemDocs();
