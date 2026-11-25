const admin = require("firebase-admin");
const path = require("path");
const serviceAccount = require(path.join(__dirname, "serviceAccountKey.json"));

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

const db = admin.firestore();

async function seedPlansAndPayments() {
  console.log("🔧 Seeding VIP Plans & Payment system...\n");

  // ═══════════════════════════════════════════
  // 1. Plans Collection
  // ═══════════════════════════════════════════
  const plans = [
    {
      id: "free",
      name: "Free",
      nameVi: "Miễn phí",
      price: 0,
      currency: "VND",
      duration: 0, // unlimited
      features: [
        "5 chủ đề cơ bản",
        "50 từ vựng/ngày",
        "AI hỗ trợ 5 lần/ngày",
        "Flashcard cơ bản",
        "Quiz cơ bản",
      ],
      limitations: {
        maxTopics: 5,
        maxWordsPerDay: 50,
        maxAiCallsPerDay: 5,
        hasAds: true,
        hasRoleplayChat: false,
        hasStoryGenerator: false,
        hasOfflineMode: false,
      },
      isActive: true,
      order: 0,
      badge: null,
      color: "#6b7280",
      icon: "🆓",
    },
    {
      id: "plus",
      name: "Plus",
      nameVi: "Plus",
      price: 49000,
      currency: "VND",
      duration: 30, // days
      features: [
        "Tất cả chủ đề (272+)",
        "Không giới hạn từ vựng/ngày",
        "AI hỗ trợ 30 lần/ngày",
        "Flashcard nâng cao",
        "Quiz nâng cao",
        "Không quảng cáo",
        "Phân tích tiến độ chi tiết",
      ],
      limitations: {
        maxTopics: -1, // unlimited
        maxWordsPerDay: -1,
        maxAiCallsPerDay: 30,
        hasAds: false,
        hasRoleplayChat: false,
        hasStoryGenerator: false,
        hasOfflineMode: false,
      },
      isActive: true,
      order: 1,
      badge: "PHỔ BIẾN",
      color: "#3b82f6",
      icon: "⭐",
    },
    {
      id: "premium",
      name: "Premium",
      nameVi: "Premium",
      price: 99000,
      currency: "VND",
      duration: 30, // days
      features: [
        "Mọi thứ của Plus",
        "AI không giới hạn",
        "Roleplay Chat (7 kịch bản)",
        "Story Generator",
        "Chế độ Offline",
        "Hỗ trợ ưu tiên",
        "Badge VIP độc quyền",
      ],
      limitations: {
        maxTopics: -1,
        maxWordsPerDay: -1,
        maxAiCallsPerDay: -1, // unlimited
        hasAds: false,
        hasRoleplayChat: true,
        hasStoryGenerator: true,
        hasOfflineMode: true,
      },
      isActive: true,
      order: 2,
      badge: "TỐT NHẤT",
      color: "#a855f7",
      icon: "👑",
    },
  ];

  for (const plan of plans) {
    const { id, ...data } = plan;
    await db.collection("plans").doc(id).set({
      ...data,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    console.log(`✅ Plan "${id}" created (${data.price.toLocaleString()}đ)`);
  }

  // ═══════════════════════════════════════════
  // 2. Sample Payments (demo data)
  // ═══════════════════════════════════════════
  const samplePayments = [
    {
      userId: "Mo1nARkPnOPr8cHH4A0SV4j6H2F3",
      userEmail: "tuyetmei24@gmail.com",
      userName: "Tuyết Mei",
      plan: "premium",
      amount: 99000,
      method: "momo",
      status: "completed",
      transactionId: "MOMO_DEMO_001",
      createdAt: admin.firestore.Timestamp.fromDate(new Date(Date.now() - 2 * 86400000)),
      completedAt: admin.firestore.Timestamp.fromDate(new Date(Date.now() - 2 * 86400000)),
      expiresAt: admin.firestore.Timestamp.fromDate(new Date(Date.now() + 28 * 86400000)),
    },
    {
      userId: "demo_user_001",
      userEmail: "demo1@test.com",
      userName: "Nguyễn Văn A",
      plan: "plus",
      amount: 49000,
      method: "vnpay",
      status: "completed",
      transactionId: "VNPAY_DEMO_001",
      createdAt: admin.firestore.Timestamp.fromDate(new Date(Date.now() - 5 * 86400000)),
      completedAt: admin.firestore.Timestamp.fromDate(new Date(Date.now() - 5 * 86400000)),
      expiresAt: admin.firestore.Timestamp.fromDate(new Date(Date.now() + 25 * 86400000)),
    },
    {
      userId: "demo_user_002",
      userEmail: "demo2@test.com",
      userName: "Trần Thị B",
      plan: "premium",
      amount: 99000,
      method: "bank_transfer",
      status: "completed",
      transactionId: "BANK_DEMO_001",
      createdAt: admin.firestore.Timestamp.fromDate(new Date(Date.now() - 10 * 86400000)),
      completedAt: admin.firestore.Timestamp.fromDate(new Date(Date.now() - 10 * 86400000)),
      expiresAt: admin.firestore.Timestamp.fromDate(new Date(Date.now() + 20 * 86400000)),
    },
    {
      userId: "demo_user_003",
      userEmail: "demo3@test.com",
      userName: "Lê Văn C",
      plan: "plus",
      amount: 49000,
      method: "momo",
      status: "failed",
      transactionId: "MOMO_DEMO_002",
      createdAt: admin.firestore.Timestamp.fromDate(new Date(Date.now() - 1 * 86400000)),
      completedAt: null,
      expiresAt: null,
    },
  ];

  for (const payment of samplePayments) {
    await db.collection("payments").add(payment);
  }
  console.log(`✅ ${samplePayments.length} sample payments created`);

  // ═══════════════════════════════════════════
  // 3. Update superadmin user with Premium plan
  // ═══════════════════════════════════════════
  const superAdminUid = "Mo1nARkPnOPr8cHH4A0SV4j6H2F3";
  await db.collection("users").doc(superAdminUid).set({
    plan: "premium",
    planStartedAt: admin.firestore.Timestamp.fromDate(new Date(Date.now() - 2 * 86400000)),
    planExpiresAt: admin.firestore.Timestamp.fromDate(new Date(Date.now() + 28 * 86400000)),
    totalSpent: 99000,
  }, { merge: true });
  console.log(`✅ User ${superAdminUid} upgraded to Premium`);

  // ═══════════════════════════════════════════
  // 4. Add payment-related permissions
  // ═══════════════════════════════════════════
  console.log("\n📋 Summary:");
  console.log("   plans/free     — 0đ");
  console.log("   plans/plus     — 49,000đ/tháng");
  console.log("   plans/premium  — 99,000đ/tháng");
  console.log(`   payments       — ${samplePayments.length} sample transactions`);
  console.log("   User Mo1n...   — Premium plan assigned");

  console.log("\n🎉 VIP Plans & Payment system seeded successfully!");
  process.exit(0);
}

seedPlansAndPayments();

