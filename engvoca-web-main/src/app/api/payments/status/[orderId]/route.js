/**
 * API Route: GET /api/payments/status/[orderId]
 * App goi sau khi dong WebView de biet ket qua that (tu IPN).
 *
 * Auth: Bearer <Firebase ID token>
 * -> { ok, status, plan, planExpiresAt, amount, months, planId, paidAt }
 */
import { adminAuth, adminDb } from "@/lib/firebaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(body, status = 200) {
  return Response.json(body, { status });
}

function toISO(value) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value?.toDate === "function") return value.toDate().toISOString();
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export async function GET(request, { params }) {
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

  const { orderId } = await params;
  if (!orderId) return json({ ok: false, reason: "bad_request" }, 400);

  const db = adminDb();

  let payment;
  try {
    const snap = await db.doc(`payments/${orderId}`).get();
    if (!snap.exists) return json({ ok: false, reason: "not_found" }, 404);
    payment = snap.data();
  } catch (err) {
    console.error("status read failed:", err?.message);
    return json({ ok: false, reason: "server_error" }, 500);
  }

  if (payment.userId !== uid) return json({ ok: false, reason: "forbidden" }, 403);

  let userPlan = null;
  let planExpiresAt = null;
  try {
    const userSnap = await db.doc(`users/${uid}`).get();
    if (userSnap.exists) {
      const u = userSnap.data();
      userPlan = u.plan || "free";
      planExpiresAt = toISO(u.planExpiresAt);
    }
  } catch (err) {
    console.error("status user read failed:", err?.message);
  }

  return json({
    ok: true,
    orderId,
    status: payment.status || "pending",
    planId: payment.planId || null,
    amount: payment.amount || 0,
    months: payment.months || 1,
    paidAt: toISO(payment.paidAt),
    responseCode: payment.responseCode || null,
    plan: userPlan,
    planExpiresAt,
  });
}
