/**
 * VNPay helper (server-side only).
 * KHONG import file nay tu client component - no chua HASH_SECRET.
 *
 * Tai lieu: https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html
 *
 * Quy tac ky cua VNPay:
 *  - Sap xep tham so theo ten (alphabet)
 *  - Bo cac tham so rong
 *  - encodeURIComponent ca key va value
 *  - Noi bang "&" -> chuoi hashData
 *  - HMAC-SHA512(hashData, hashSecret) -> hex lowercase
 */
import crypto from "crypto";

export const VNPAY_VERSION = "2.1.0";
export const VNPAY_COMMAND = "pay";
export const VNPAY_CURRENCY = "VND";
export const VNPAY_ORDER_TYPE = "other";

/** Sap xep key theo alphabet (giong Comparator cua VNPay sample). */
function sortedKeys(obj) {
  return Object.keys(obj)
    .filter((k) => obj[k] !== undefined && obj[k] !== null && String(obj[k]) !== "")
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * Tao chuoi hashData: key=value&key=value (da encode, da sort).
 * VNPay Java sample dung URLEncoder (space -> "+"), nen ta tranh dua
 * ky tu co khoang trang vao gia tri. Ham nay encodeURIComponent va
 * thay "%20" bang "+" de khop voi URLEncoder cua VNPay.
 */
export function buildHashData(params) {
  return sortedKeys(params)
    .map((key) => {
      const value = encodeURIComponent(String(params[key])).replace(/%20/g, "+");
      return `${encodeURIComponent(key)}=${value}`;
    })
    .join("&");
}

/** HMAC-SHA512 hex lowercase. */
export function hmacSha512(data, secret) {
  return crypto.createHmac("sha512", secret).update(Buffer.from(data, "utf-8")).digest("hex");
}

/** So sanh 2 chuoi hash theo kieu constant-time. */
export function safeCompare(a, b) {
  const bufA = Buffer.from(String(a || ""), "utf-8");
  const bufB = Buffer.from(String(b || ""), "utf-8");
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/** Dinh dang ngay theo gio Viet Nam (UTC+7), khong phu thuoc TZ cua server. */
export function formatVnpayDate(date = new Date()) {
  const vn = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return (
    `${vn.getUTCFullYear()}` +
    `${p(vn.getUTCMonth() + 1)}` +
    `${p(vn.getUTCDate())}` +
    `${p(vn.getUTCHours())}` +
    `${p(vn.getUTCMinutes())}` +
    `${p(vn.getUTCSeconds())}`
  );
}

/**
 * Loai bo ky tu co the lam lech chuoi ky: khoang trang va cac ky tu
 * ma URLEncoder cua Java escape khac encodeURIComponent ('!()*).
 */
export function sanitizeOrderInfo(text) {
  return String(text || "")
    .replace(/[^\p{L}\p{N}\-_ ]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
}

/**
 * Tao URL thanh toan VNPay.
 * @param {object} o
 * @param {string} o.tmnCode
 * @param {string} o.hashSecret
 * @param {string} o.paymentUrl  vd: https://sandbox.vnpayment.vn/paymentv2/vpcpay.html
 * @param {number} o.amount       so tien VND (CHUA nhan 100)
 * @param {string} o.txnRef       ma don hang duy nhat
 * @param {string} o.orderInfo
 * @param {string} o.returnUrl
 * @param {string} [o.ipAddr]
 * @param {string} [o.locale]     "vn" | "en"
 * @param {number} [o.expireMinutes]
 */
export function buildPaymentUrl({
  tmnCode,
  hashSecret,
  paymentUrl,
  amount,
  txnRef,
  orderInfo,
  returnUrl,
  ipAddr = "127.0.0.1",
  locale = "vn",
  expireMinutes = 15,
}) {
  if (!tmnCode || !hashSecret || !paymentUrl) {
    throw new Error("Missing VNPAY_TMN_CODE / VNPAY_HASH_SECRET / VNPAY_URL");
  }
  const amountInt = Math.round(Number(amount));
  if (!Number.isFinite(amountInt) || amountInt <= 0) {
    throw new Error("Invalid amount");
  }

  const now = new Date();
  const expire = new Date(now.getTime() + expireMinutes * 60 * 1000);

  const params = {
    vnp_Version: VNPAY_VERSION,
    vnp_Command: VNPAY_COMMAND,
    vnp_TmnCode: tmnCode,
    vnp_Locale: locale === "en" ? "en" : "vn",
    vnp_CurrCode: VNPAY_CURRENCY,
    vnp_TxnRef: txnRef,
    vnp_OrderInfo: sanitizeOrderInfo(orderInfo),
    vnp_OrderType: VNPAY_ORDER_TYPE,
    // VNPay yeu cau nhan 100
    vnp_Amount: amountInt * 100,
    vnp_ReturnUrl: returnUrl,
    vnp_IpAddr: ipAddr,
    vnp_CreateDate: formatVnpayDate(now),
    vnp_ExpireDate: formatVnpayDate(expire),
  };

  const hashData = buildHashData(params);
  const secureHash = hmacSha512(hashData, hashSecret);

  return `${paymentUrl}?${hashData}&vnp_SecureHash=${secureHash}`;
}

/**
 * Xac minh chu ky cua query VNPay tra ve (Return URL hoac IPN).
 * @param {object} query  object cac tham so (da parse)
 * @param {string} hashSecret
 * @returns {boolean}
 */
export function verifyVnpaySignature(query, hashSecret) {
  if (!query || !hashSecret) return false;
  const received = String(query.vnp_SecureHash || "").toLowerCase();
  if (!received) return false;

  const { vnp_SecureHash, vnp_SecureHashType, ...rest } = query;
  const hashData = buildHashData(rest);
  const expected = hmacSha512(hashData, hashSecret);
  return safeCompare(expected, received);
}

/** Doi URLSearchParams / plain object -> plain object de ky. */
export function queryToObject(searchParams) {
  const out = {};
  for (const [key, value] of searchParams.entries()) out[key] = value;
  return out;
}
