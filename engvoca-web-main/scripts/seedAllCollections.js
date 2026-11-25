const admin = require("firebase-admin");
const path = require("path");
const serviceAccount = require(path.join(__dirname, "serviceAccountKey.json"));

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

const db = admin.firestore();

async function seedAllCollections() {
  console.log("🔧 Seeding all missing collections...\n");

  // 1. adminLogs - seed with an initial log entry
  try {
    const adminLogsSnap = await db.collection("adminLogs").limit(1).get();
    if (adminLogsSnap.empty) {
      await db.collection("adminLogs").add({
        adminUid: "Mo1nARkPnOPr8cHH4A0SV4j6H2F3",
        action: "system_init",
        targetId: null,
        details: { message: "System initialized - Admin logs collection created" },
        timestamp: admin.firestore.FieldValue.serverTimestamp(),
      });
      console.log("✅ adminLogs collection created with initial entry");
    } else {
      console.log("⏭️  adminLogs already exists, skipping");
    }
  } catch (e) {
    console.error("❌ adminLogs error:", e.message);
  }

  // 2. config collection (separate from system/config)
  try {
    const configSnap = await db.collection("config").doc("general").get();
    if (!configSnap.exists) {
      await db.collection("config").doc("general").set({
        appName: "EngVoca",
        appVersion: "1.0.0",
        maintenanceMode: false,
        defaultDailyGoal: 15,
        maxWordsPerDay: 50,
        supportEmail: "tuyetmei24@gmail.com",
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      console.log("✅ config/general created");
    } else {
      console.log("⏭️  config/general already exists, skipping");
    }
  } catch (e) {
    console.error("❌ config error:", e.message);
  }

  // 3. releases collection
  try {
    const releasesSnap = await db.collection("releases").doc("v1").get();
    if (!releasesSnap.exists) {
      await db.collection("releases").doc("v1").set({
        version: "1.0.0",
        wordsVersion: 1,
        topicsVersion: 1,
        schemaVersion: 1,
        releaseNotes: "Initial release - 272 topics, 6701 words",
        releasedBy: "Mo1nARkPnOPr8cHH4A0SV4j6H2F3",
        releasedAt: admin.firestore.FieldValue.serverTimestamp(),
        status: "published",
      });
      console.log("✅ releases/v1 created");
    } else {
      console.log("⏭️  releases/v1 already exists, skipping");
    }
  } catch (e) {
    console.error("❌ releases error:", e.message);
  }

  // 4. dictionary_entries - seed with a sample entry for "apple"
  try {
    const dictSnap = await db.collection("dictionary_entries").doc("apple").get();
    if (!dictSnap.exists) {
      await db.collection("dictionary_entries").doc("apple").set({
        word: "apple",
        phonetics: [
          { text: "/ˈæp.əl/", audio: "https://api.dictionaryapi.dev/media/pronunciations/en/apple-us.mp3" }
        ],
        meanings: [
          {
            partOfSpeech: "noun",
            definitions: [
              {
                definition: "The round fruit of a tree of the rose family, which typically has thin red or green skin and crisp flesh.",
                example: "I ate an apple for lunch.",
                synonyms: [],
                antonyms: []
              }
            ]
          }
        ],
        sourceUrls: ["https://api.dictionaryapi.dev/api/v2/entries/en/apple"],
        cachedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      console.log("✅ dictionary_entries/apple created (sample entry)");
    } else {
      console.log("⏭️  dictionary_entries/apple already exists, skipping");
    }
  } catch (e) {
    console.error("❌ dictionary_entries error:", e.message);
  }

  // 5. system_announcements collection
  try {
    const sysAnnSnap = await db.collection("system_announcements").limit(1).get();
    if (sysAnnSnap.empty) {
      await db.collection("system_announcements").add({
        title: "Chào mừng đến với EngVoca!",
        message: "Hệ thống học từ vựng tiếng Anh EngVoca đã sẵn sàng. Hãy bắt đầu học ngay!",
        type: "info",
        isActive: true,
        priority: 1,
        targetAudience: "all",
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        createdBy: "Mo1nARkPnOPr8cHH4A0SV4j6H2F3",
      });
      console.log("✅ system_announcements created with welcome message");
    } else {
      console.log("⏭️  system_announcements already exists, skipping");
    }
  } catch (e) {
    console.error("❌ system_announcements error:", e.message);
  }

  // 6. Verify system docs exist (from initSystemDocs)
  try {
    const contentVer = await db.doc("system/contentVersion").get();
    const pendingRel = await db.doc("system/pendingRelease").get();
    const sysConfig = await db.doc("system/config").get();
    const featureFlags = await db.doc("system/featureFlags").get();
    
    console.log("\n📋 System docs status:");
    console.log(`   system/contentVersion: ${contentVer.exists ? "✅" : "❌ MISSING"}`);
    console.log(`   system/pendingRelease: ${pendingRel.exists ? "✅" : "❌ MISSING"}`);
    console.log(`   system/config:         ${sysConfig.exists ? "✅" : "❌ MISSING"}`);
    console.log(`   system/featureFlags:   ${featureFlags.exists ? "✅" : "❌ MISSING"}`);

    // Re-create any missing system docs
    if (!contentVer.exists) {
      await db.doc("system/contentVersion").set({
        wordsVersion: 1, topicsVersion: 1, schemaVersion: 1,
        lastUpdatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      console.log("   → Re-created system/contentVersion");
    }
    if (!pendingRel.exists) {
      await db.doc("system/pendingRelease").set({
        pendingWordsCount: 0, pendingTopicsCount: 0, changesSummary: [],
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      console.log("   → Re-created system/pendingRelease");
    }
    if (!sysConfig.exists) {
      await db.doc("system/config").set({
        maintenanceMode: false, defaultDailyGoal: 15,
      });
      console.log("   → Re-created system/config");
    }
    if (!featureFlags.exists) {
      await db.doc("system/featureFlags").set({
        betaAIDictionary: true, premiumContent: false,
      });
      console.log("   → Re-created system/featureFlags");
    }
  } catch (e) {
    console.error("❌ system docs error:", e.message);
  }

  // 7. Final summary - count all collections
  console.log("\n═══════════════════════════════════");
  console.log("📊 FINAL COLLECTION CHECK:");
  console.log("═══════════════════════════════════");
  
  const collections = [
    "adminLogs", "analytics", "announcements", "config", 
    "dictionary_entries", "feedback", "releases", "system",
    "system_announcements", "topics", "users", "words"
  ];
  
  for (const col of collections) {
    try {
      const snap = await db.collection(col).limit(1).get();
      const countSnap = await db.collection(col).count().get();
      const count = countSnap.data().count;
      console.log(`   ${snap.empty ? "⚠️ " : "✅"} ${col.padEnd(25)} → ${count} docs`);
    } catch (e) {
      console.log(`   ❌ ${col.padEnd(25)} → Error: ${e.message}`);
    }
  }

  console.log("\n🎉 Done! All collections should now be visible in Firebase Console.");
  process.exit(0);
}

seedAllCollections();

