/**
 * Cau hinh thanh toan phia server. KHONG import tu client.
 */

export const PAYMENT_PROVIDER_VNPAY = "VNPAY";

/** Goi hop le cho thanh toan (free khong ban). */
export const PURCHASABLE_PLANS = new Set(["plus", "premium"]);

/** Ky han hop le (thang). */
export const PURCHASABLE_MONTHS = new Set([1, 12]);

/** Giam gia khi mua 12 thang: tra 10 thang -> tang 2 thang. */
export const YEARLY_MONTHS_PAID = 10;

export function vnpayEnv() {
  const tmnCode = process.env.VNPAY_TMN_CODE;
  const hashSecret = process.env.VNPAY_HASH_SECRET;
  const paymentUrl =
    process.env.VNPAY_URL || "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html";
  return { tmnCode, hashSecret, paymentUrl };
}

/** URL cong khai cua backend, vd https://engvoca-api.onrender.com */
export function publicBaseUrl() {
  const raw = process.env.PUBLIC_BASE_URL || "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

/**
 * Tinh gia thuc te phai tra.
 * @param {object} plan  du lieu plans/{id} tren Firestore
 * @param {number} months 1 | 12
 */
export function computeAmount(plan, months) {
  const monthly = Number(plan?.price) || 0;
  if (months === 12) {
    // uu tien field priceYearly neu admin da cau hinh, neu khong thi 10 thang
    const yearly = Number(plan?.priceYearly);
    if (Number.isFinite(yearly) && yearly > 0) return Math.round(yearly);
    return monthly * YEARLY_MONTHS_PAID;
  }
  return monthly;
}

/** Ma don hang duy nhat, chi gom chu + so (VNPay gioi han 34 ky tu). */
export function generateOrderId() {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `EV${ts}${rand}`;
}

/** Cong thoi han vao ngay het han hien tai (cong don neu con han). */
export function extendExpiry(currentExpiresAt, months, now = new Date()) {
  const base =
    currentExpiresAt instanceof Date && currentExpiresAt.getTime() > now.getTime()
      ? currentExpiresAt
      : now;
  const next = new Date(base.getTime());
  next.setMonth(next.getMonth() + months);
  return next;
}

/** Ngay het han cua ky muc ke toan: luon la cuoi ngay (23:59:59) gio VN. */
export function endOfDayVn(date) {
  const vn = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  vn.setUTCHours(23, 59, 59, 999);
  return new Date(vn.getTime() - 7 * 60 * 60 * 1000);
}
