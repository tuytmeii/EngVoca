/**
 * API Route: GET /api/payments/vnpay/return
 * Trinh duyet (WebView) duoc VNPay redirect ve day.
 * KHONG cap VIP o day. Chi kiem tra chu ky de hien thi thong diep,
 * roi dieu huong app ve man hinh ket qua de app goi /api/payments/status.
 */
import { verifyVnpaySignature } from "@/lib/vnpay";
import { vnpayEnv } from "@/lib/paymentConfig";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEEP_LINK = "engvoca://payment/vnpay/result";

function page({ title, color, detail, orderId, code, deepLink }) {
  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title}</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;
       font-family:-apple-system,"Segoe UI",Roboto,sans-serif;background:#f6f7fb;padding:24px}
  .card{width:100%;max-width:420px;background:#fff;border-radius:20px;padding:32px 24px;
        text-align:center;box-shadow:0 8px 32px rgba(0,0,0,.08)}
  .icon{width:72px;height:72px;border-radius:50%;margin:0 auto 20px;display:flex;
        align-items:center;justify-content:center;font-size:36px;background:${color}1a;color:${color}}
  h1{font-size:20px;margin:0 0 8px;color:#111827}
  p{font-size:14px;color:#6b7280;margin:0 0 20px;line-height:1.6}
  .box{background:#f9fafb;border-radius:12px;padding:12px 16px;font-size:13px;color:#374151;
       text-align:left;margin-bottom:20px}
  .box b{color:#111827}
  .btn{display:block;width:100%;padding:14px;border-radius:12px;background:#4f46e5;color:#fff;
       text-decoration:none;font-weight:600;font-size:15px}
  .hint{margin-top:14px;font-size:12px;color:#9ca3af}
</style>
</head>
<body>
  <div class="card">
    <div class="icon">${color === "#10b981" ? "✓" : color === "#ef4444" ? "✕" : "…"}</div>
    <h1>${title}</h1>
    <p>${detail}</p>
    <div class="box"><b>Mã đơn:</b> ${orderId || "—"}<br/><b>Mã phản hồi:</b> ${code || "—"}</div>
    <a class="btn" href="${deepLink}">Quay lại ứng dụng</a>
    <div class="hint">Nếu ứng dụng không tự mở, hãy bấm nút trên.</div>
  </div>
  <script>
    // Thu mo app ngay lap tuc; neu that bai nguoi dung van co nut bam
    setTimeout(function(){ window.location.href = ${JSON.stringify(deepLink)}; }, 800);
  </script>
</body>
</html>`;
}

export async function GET(request) {
  const { hashSecret } = vnpayEnv();
  const query = {};
  for (const [k, v] of new URL(request.url).searchParams.entries()) query[k] = v;

  const orderId = String(query.vnp_TxnRef || "");
  const code = String(query.vnp_ResponseCode || "");

  let valid = false;
  try {
    valid = hashSecret ? verifyVnpaySignature(query, hashSecret) : false;
  } catch {
    valid = false;
  }

  const deepLink = `${DEEP_LINK}?orderId=${encodeURIComponent(orderId)}&code=${encodeURIComponent(code)}`;

  let opts;
  if (!valid) {
    opts = {
      title: "Không xác thực được giao dịch",
      color: "#f59e0b",
      detail: "Chữ ký không hợp lệ. Vui lòng mở ứng dụng để kiểm tra lại trạng thái đơn hàng.",
    };
  } else if (code === "00") {
    opts = {
      title: "Đang xác nhận thanh toán",
      color: "#10b981",
      detail: "Hệ thống đang chờ xác nhận từ VNPay. Vui lòng quay lại ứng dụng và đợi vài giây.",
    };
  } else {
    opts = {
      title: "Thanh toán không thành công",
      color: "#ef4444",
      detail: "Giao dịch chưa hoàn tất hoặc đã bị huỷ. Bạn có thể thử lại trong ứng dụng.",
    };
  }

  return new Response(page({ ...opts, orderId, code, deepLink }), {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}
