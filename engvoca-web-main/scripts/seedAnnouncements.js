const admin = require("firebase-admin");
const path = require("path");
const serviceAccount = require(path.join(__dirname, "serviceAccountKey.json"));

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

const db = admin.firestore();

async function seedAnnouncements() {
  console.log("Clearing old announcements...");
  const snapshot = await db.collection("announcements").get();
  const batch = db.batch();
  snapshot.docs.forEach((doc) => batch.delete(doc.ref));
  await batch.commit();

  console.log("Adding new announcements...");
  const today = new Date();
  const nextWeek = new Date();
  nextWeek.setDate(today.getDate() + 7);

  const announcements = [
    {
      title: "🔥 Luyện từ vựng ngay!",
      subtitle: "Bộ từ vựng IELTS đang chờ bạn",
      message: "Hàng trăm từ vựng chủ đề giáo dục vừa được cập nhật. Hãy vào học ngay!",
      type: "streak",
      template: "streak",
      displayMode: "banner",
      isActive: true,
      badge: "HOT",
      ctaText: "Học từ vựng",
      ctaStyle: "primary",
      deepLink: "tab:vocabulary",
      targetScreens: ["home", "vocabulary"],
      isDismissible: true,
      showOnlyOnce: false,
      cooldownHours: 24,
      targetMinLevel: 0,
      targetPlatform: "all",
      priority: 10,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      createdBy: "admin",
      startDate: today.toISOString().split("T")[0],
      endDate: nextWeek.toISOString().split("T")[0]
    },
    {
      title: "🎁 Quà tặng bất ngờ!",
      subtitle: "Phần thưởng đặc biệt",
      message: "Bạn đã được tặng 500 XP. Hãy kiểm tra tiến độ ngay nhé!",
      type: "reward",
      template: "reward",
      displayMode: "popup",
      isActive: true,
      badge: "NEW",
      ctaText: "Xem tiến độ",
      ctaStyle: "primary",
      deepLink: "tab:progress",
      isDismissible: true,
      showOnlyOnce: true,
      cooldownHours: 0,
      targetMinLevel: 0,
      targetPlatform: "all",
      priority: 20,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      createdBy: "admin",
      startDate: today.toISOString().split("T")[0],
      endDate: nextWeek.toISOString().split("T")[0]
    }
  ];

  for (const a of announcements) {
    await db.collection("announcements").add(a);
  }
  console.log("✅ Seeded announcements successfully!");
}

seedAnnouncements().catch(console.error).finally(() => process.exit(0));
