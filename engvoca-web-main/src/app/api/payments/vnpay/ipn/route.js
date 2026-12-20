/**
 * API Route: GET /api/payments/vnpay/ipn
 * NGUON SU THAT DUY NHAT de cap VIP. VNPay goi server-to-server.
 *
 * Tra ve dung dinh dang VNPay yeu cau: { RspCode, Message }
 *  00  Confirm Success
 *  01  Order not found
 *  02  Order already confirmed (idempotency)
 *  04  invalid amount
 *  97  Invalid Signature
 *  99  Unknown error
 */
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebaseAdmin";
import { verifyVnpaySignature } from "@/lib/vnpay";
import { endOfDayVn, extendExpiry, vnpayEnv } from "@/lib/paymentConfig";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function rsp(code, message) {
  return Response.json({ RspCode: code, Message: message }, { status: 200 });
}

export async function GET(request) {
  const { hashSecret } = vnpayEnv();
  if (!hashSecret) return rsp("99", "Unknown error");

  const query = {};
  for (const [k, v] of new URL(request.url).searchParams.entries()) query[k] = v;

  // 1) Chu ky
  if (!verifyVnpaySignature(query, hashSecret)) {
    return rsp("97", "Invalid Signature");
  }

  const orderId = String(query.vnp_TxnRef || "");
  if (!orderId) return rsp("01", "Order not found");

  const db = adminDb();
  const paymentRef = db.doc(`payments/${orderId}`);
  const paidAmount = Math.round(Number(query.vnp_Amount) / 100);
  const now = new Date();

  if (!Number.isFinite(paidAmount)) {
    return rsp("04", "invalid amount");
  }

  try {
    const outcome = await db.runTransaction(async (tx) => {
      // Read both documents inside the transaction. This makes the pending check
      // and the user entitlement update atomic against duplicate concurrent IPNs.
      const [paymentSnap] = await tx.getAll(paymentRef);
      if (!paymentSnap.exists) return { code: "01", message: "Order not found" };

      const payment = paymentSnap.data();
      if (paidAmount !== Number(payment.amount)) {
        return { code: "04", message: "invalid amount" };
      }
      if (payment.status !== "pending") {
        return { code: "02", message: "Order already confirmed" };
      }

      const success = query.vnp_ResponseCode === "00";
      if (!success) {
        tx.set(paymentRef, {
          status: "failed",
          responseCode: query.vnp_ResponseCode || null,
          transactionNo: query.vnp_TransactionNo || null,
          bankCode: query.vnp_BankCode || null,
          updatedAt: now,
        }, { merge: true });
        return { code: "00", message: "Confirm Success" };
      }

      const userRef = db.doc(`users/${payment.userId}`);
      const userSnap = await tx.get(userRef);
      const userData = userSnap.exists ? userSnap.data() : {};
      const current = userData?.planExpiresAt?.toDate
        ? userData.planExpiresAt.toDate()
        : userData?.planExpiresAt
        ? new Date(userData.planExpiresAt)
        : null;
      const months = Number(payment.months) || 1;
      const expiresAt = endOfDayVn(extendExpiry(current, months, now));

      const rank = { free: 0, plus: 1, premium: 2 };
      const currentPlan = String(userData?.plan || "free");
      const newPlan =
        (rank[payment.planId] ?? 0) >= (rank[currentPlan] ?? 0) ? payment.planId : currentPlan;

      tx.set(userRef, {
        plan: newPlan,
        planStartedAt: now,
        planExpiresAt: expiresAt,
        totalSpent: FieldValue.increment(Number(payment.amount) || 0),
        lastChangeSource: "vnpay",
        lastPaymentId: orderId,
      }, { merge: true });

      tx.set(paymentRef, {
        status: "completed",
        method: payment.method || "vnpay",
        provider: payment.provider || "VNPAY",
        plan: payment.plan || payment.planId,
        paidAt: now,
        updatedAt: now,
        expiresAt,
        transactionNo: query.vnp_TransactionNo || null,
        bankCode: query.vnp_BankCode || null,
        responseCode: "00",
      }, { merge: true });
      return { code: "00", message: "Confirm Success" };
    });

    return rsp(outcome.code, outcome.message);
  } catch (err) {
    console.error("ipn process failed:", err?.message);
    return rsp("99", "Unknown error");
  }
}
