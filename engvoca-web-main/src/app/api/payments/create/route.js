/**
 * API Route: POST /api/payments/create
 * Tao don thanh toan VNPay. Gia LUON doc tu Firestore, KHONG nhan tu client.
 *
 * Body: { planId: "plus"|"premium", months: 1|12 }
 * Auth: Bearer <Firebase ID token>
 * -> { ok: true, orderId, payUrl, amount, months }
 */
import { adminAuth, adminDb } from "@/lib/firebaseAdmin";
import { buildPaymentUrl } from "@/lib/vnpay";
import {
  PAYMENT_PROVIDER_VNPAY,
  PURCHASABLE_MONTHS,
  PURCHASABLE_PLANS,
  computeAmount,
  generateOrderId,
  publicBaseUrl,
  vnpayEnv,
} from "@/lib/paymentConfig";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(body, status = 200) {
  return Response.json(body, { status });
}

function clientIp(request) {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "127.0.0.1";
}

export async function POST(request) {
  // 1) Xac thuc
  const authHeader = request.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return json({ ok: false, reason: "unauthorized" }, 401);

  let uid;
  try {
    const decoded = await adminAuth().verifyIdToken(match[1]);
    uid = decoded.uid;
  } catch {
    return json({ ok: false, reason: "unauthorized" }, 401);
  }

  // 2) Body
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, reason: "bad_request" }, 400);
  }
  const planId = String(body?.planId || "");
  const months = Number(body?.months);
  const platform = body?.platform === "web" ? "web" : "mobile";

  if (!PURCHASABLE_PLANS.has(planId) || !PURCHASABLE_MONTHS.has(months)) {
    return json({ ok: false, reason: "bad_request" }, 400);
  }

  // 3) Cau hinh VNPay
  const { tmnCode, hashSecret, paymentUrl } = vnpayEnv();
  if (!tmnCode || !hashSecret) {
    console.error("VNPAY env missing");
    return json({ ok: false, reason: "payment_not_configured" }, 503);
  }

  // 4) Gia tu Firestore
  let planSnap;
  try {
    planSnap = await adminDb().doc(`plans/${planId}`).get();
  } catch (err) {
    console.error("plans read failed:", err?.message);
    return json({ ok: false, reason: "server_error" }, 500);
  }
  if (!planSnap.exists) return json({ ok: false, reason: "plan_not_found" }, 400);

  const planData = planSnap.data();
  if (planData.isActive === false) return json({ ok: false, reason: "plan_inactive" }, 400);

  const amount = computeAmount(planData, months);
  if (!Number.isFinite(amount) || amount <= 0) {
    return json({ ok: false, reason: "invalid_price" }, 400);
  }

  // 5) Tao ban ghi payment (status pending)
  const orderId = generateOrderId();
  const now = new Date();
  const base = publicBaseUrl();

  // Read basic user identity for admin payment history; payment authorization
  // still relies on the verified Firebase UID above.
  let userData = {};
  try {
    const userSnap = await adminDb().doc(`users/${uid}`).get();
    if (userSnap.exists) userData = userSnap.data() || {};
  } catch (err) {
    console.warn("user profile read skipped:", err?.message);
  }

  try {
    await adminDb().doc(`payments/${orderId}`).set({
      userId: uid,
      userName: userData.displayName || userData.name || null,
      userEmail: userData.email || null,
      orderId,
      planId,
      plan: planId,
      planName: planData.name || planId,
      amount,
      months,
      currency: "VND",
      provider: PAYMENT_PROVIDER_VNPAY,
      status: "pending",
      method: "vnpay",
      createdAt: now,
      updatedAt: now,
      paidAt: null,
      expiresAt: null,
      transactionNo: null,
      responseCode: null,
      metadata: { platform, months },
    });
  } catch (err) {
    console.error("payment create failed:", err?.message);
    return json({ ok: false, reason: "server_error" }, 500);
  }

  // 6) Tao URL thanh toan
  let payUrl;
  try {
    payUrl = buildPaymentUrl({
      tmnCode,
      hashSecret,
      paymentUrl,
      amount,
      txnRef: orderId,
      // KHONG dung dau tieng Viet co dau o day de tranh lech encode
      orderInfo: `EngVoca ${planData.name || planId} ${months} thang ${orderId}`,
      returnUrl: platform === "web"
        ? `${base}/payment-result?orderId=${encodeURIComponent(orderId)}`
        : `${base}/api/payments/vnpay/return`,
      ipAddr: clientIp(request),
      locale: "vn",
      expireMinutes: 15,
    });
  } catch (err) {
    console.error("build payUrl failed:", err?.message);
    await adminDb().doc(`payments/${orderId}`).set(
      { status: "failed", failReason: "build_url_failed", updatedAt: new Date() },
      { merge: true }
    );
    return json({ ok: false, reason: "server_error" }, 500);
  }

  return json({ ok: true, orderId, payUrl, amount, months, planId });
}
