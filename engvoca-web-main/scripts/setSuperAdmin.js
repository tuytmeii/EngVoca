const admin = require("firebase-admin");
const path = require("path");
const serviceAccount = require(path.join(__dirname, "serviceAccountKey.json"));

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

const db = admin.firestore();
const targetUid = process.argv[2] || "Mo1nARkPnOPr8cHH4A0SV4j6H2F3";

async function setSuperAdmin() {
  console.log(`👑 Setting user ${targetUid} as superadmin...\n`);
  try {
    const userRef = db.doc(`users/${targetUid}`);
    const userDoc = await userRef.get();

    if (!userDoc.exists) {
      console.log("⚠️ User document does not exist. Creating new...");
      await userRef.set({
        id: targetUid,
        role: "superadmin",
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        displayName: "Tuyet Mei",
        email: "tuyetmei24@gmail.com"
      }, { merge: true });
    } else {
      await userRef.update({
        role: "superadmin",
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    }
    console.log(`✅ Success! User ${targetUid} is now superadmin.`);
  } catch (error) {
    console.error("❌ Error setting superadmin:", error.message);
  }
  process.exit(0);
}

setSuperAdmin();
