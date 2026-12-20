# Hướng dẫn thanh toán VNPay — EngVoca

Tài liệu này là phần tiếp theo của [07-vip-payment-quota-plan.md](./07-vip-payment-quota-plan.md).
Đọc mục **Quyết định kiến trúc** dưới đây trước khi làm gì tiếp.

---

## 1. Kiến trúc đã chốt

```
Flutter (app)                       Next.js (engvoca-web-main)              VNPay
──────────────                      ──────────────────────────              ─────
SubscriptionScreen
  │ POST /api/payments/create ────►  xác thực ID token
  │                                 đọc giá từ plans/{id}
  │                                 tạo payments/{orderId} = pending
  │                                 ký URL bằng HASH_SECRET
  │ ◄──── payUrl ─────────────────
  │
  ├─ VnPayWebViewScreen (webview_flutter)
  │        │  người dùng thanh toán trên trang VNPay  ──────────────────►
  │        │
  │        │  GET /api/payments/vnpay/return   ◄────────────────────────  redirect
  │        │  (chỉ hiển thị thông báo, KHÔNG cấp VIP)
  │        ▼
  │     đóng WebView → PaymentResultScreen
  │        │ GET /api/payments/status/{orderId}  (polling 3s × 15 lần)
  │        ▼
  │     hiển thị kết quả THẬT
  │
  │                          GET /api/payments/vnpay/ipn  ◄──────────────  server-to-server
  │                          verify chữ ký
  │                          ghi payments = completed
  │                          cập nhật users.plan / planExpiresAt / totalSpent
  │                          trả {"RspCode":"00"}
  ▼
  Firestore (plans / payments / users)
```

### Nguyên tắc bất di bất dịch

| Quy tắc | Lý do |
|---|---|
| `VNPAY_HASH_SECRET` **chỉ** nằm ở server (`engvoca-web-main/.env.local`) | Ký trên client = lộ khóa = ai cũng tạo được URL thanh toán 0đ |
| Giá **luôn** đọc từ Firestore, không nhận `amount` từ app | Tránh sửa giá trên đường truyền |
| VIP **chỉ** được cấp trong `/api/payments/vnpay/ipn` | URL return có thể bị giả; IPN có chữ ký |
| IPN **idempotent trong transaction** (kiểm tra `status` và cập nhật payment/user atomically; IPN trùng trả `02`) | VNPay có thể gọi lại hoặc gửi đồng thời |
| App **không bao giờ** kết luận thành công từ URL | App chỉ hiển thị những gì server trả về |
| Client không ghi được `plan`, `planExpiresAt`, `totalSpent` | Đã chặn bằng Firestore rules |

---

## 2. Việc bạn cần làm (một lần)

### 2.1. Đăng ký merchant sandbox VNPay

1. Vào <https://sandbox.vnpayment.vn/devreg/> → đăng ký tài khoản.
2. Đăng nhập <https://sandbox.vnpayment.vn/merchantv2/>.
3. Ghi lại 2 thông số trong mục **Thông tin merchant**:
   - `vnp_TmnCode` (ví dụ `ENGVOCA01`)
   - `vnp_HashSecret` (chuỗi dài)
4. Trong mục **Cấu hình URL**, khai:
   - **Return URL**: `https://<domain-backend>/api/payments/vnpay/return`
   - **IPN URL**: `https://<domain-backend>/api/payments/vnpay/ipn`
   - Khi test local dùng tunnel (xem §2.3), domain là URL tunnel.
5. Lấy thẻ test tại <https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/thong-tin-test/>.

### 2.2. Điền biến môi trường

Mở `f:\ENG\engvoca-web-main\.env.local`, thêm (tự điền, **không gửi cho ai**):

```env
VNPAY_TMN_CODE=...
VNPAY_HASH_SECRET=...
VNPAY_URL=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html
PUBLIC_BASE_URL=https://<domain-backend>
```

`PUBLIC_BASE_URL` không có dấu `/` ở cuối.

### 2.3. Có URL công khai cho IPN

IPN là **server-to-server**, VNPay phải gọi được vào máy bạn. Ba cách:

| Cách | URL | Ghi chú |
|---|---|---|
| **Render** (khuyến nghị) | `https://engvoca-api.onrender.com` | Cố định, không cần bật máy. Free tier ngủ sau 15 phút |
| **Cloudflare Tunnel** | `https://xxx.trycloudflare.com` | Đổi mỗi lần chạy. `winget install Cloudflare.cloudflared` |
| **ngrok** | `https://xxx.ngrok-free.app` | Cần tài khoản. `winget install ngrok.ngrok` |

Chạy tunnel trỏ vào backend local:

```powershell
# Terminal 1
cd f:\ENG\engvoca-web-main; npm run dev

# Terminal 2
cloudflared tunnel --url http://localhost:3000
```

Copy domain `*.trycloudflare.com` vừa in ra → cập nhật `PUBLIC_BASE_URL` trong `.env.local` và IPN URL bên trang merchant → **restart `npm run dev`**.

### 2.4. Chạy app trỏ về backend

```powershell
cd f:\ENG\engvoca-main

# Android emulator
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000

# Máy thật cùng WiFi (thay IP máy tính)
flutter run --dart-define=API_BASE_URL=http://192.168.1.10:3000

# Sau khi deploy Render
flutter build apk --dart-define=API_BASE_URL=https://engvoca-api.onrender.com
```

> `android:usesCleartextTraffic="true"` đã bật để dev gọi được `http://`. **Nhớ tắt khi phát hành** — hoặc bỏ hẳn khi backend đã có HTTPS.

### 2.5. Nạp `priceYearly` cho gói 12 tháng (tuỳ chọn)

Vào **Admin → Quản lý gói VIP → Chỉnh sửa**, điền ô "Giá 12 tháng".
Nếu để trống, hệ thống tự tính **giá tháng × 10** (dùng 12 tháng, trả 10 tháng).

---

## 3. Các file đã thêm/sửa

### Backend (`engvoca-web-main`)

| File | Vai trò |
|---|---|
| `src/lib/vnpay.js` | Ký & xác minh HMAC-SHA512, format ngày UTC+7 |
| `src/lib/paymentConfig.js` | Đọc env, tính giá, sinh orderId, cộng hạn |
| `src/app/api/payments/create/route.js` | POST tạo đơn + payUrl |
| `src/app/api/payments/vnpay/ipn/route.js` | **Nguồn sự thật duy nhất** — cấp VIP |
| `src/app/api/payments/vnpay/return/route.js` | Trang HTML trung gian, không cấp VIP |
| `src/app/api/payments/status/[orderId]/route.js` | App polling trạng thái |
| `firestore.rules` | `payments` không cho client tạo nữa |
| `src/app/(admin)/admin/plans/page.js` | Thêm ô giá 12 tháng, chặn giá âm |

### App (`engvoca-main`)

| File | Vai trò |
|---|---|
| `lib/config/api_config.dart` | `API_BASE_URL` qua `--dart-define` |
| `lib/services/payment_service.dart` | **Viết lại** — gọi API, xoá toàn bộ secret |
| `lib/services/subscription_service.dart` | Bỏ ghi `plan` từ client; thêm `currentPlanExpiresAt`, `loadUserPlan()` |
| `lib/screens/subscription_screen.dart` | **Viết lại** — chọn kỳ hạn 1/12 tháng, xác nhận đơn, mở WebView |
| `lib/screens/vnpay_webview_screen.dart` | Mới — WebView + bắt URL return |
| `lib/screens/payment_result_screen.dart` | Mới — polling & hiển thị kết quả thật |
| `pubspec.yaml` | Thêm `webview_flutter` |
| `android/.../AndroidManifest.xml` | `usesCleartextTraffic="true"` cho dev |

**Đã xoá khỏi app:** `_vnpayHashSecret`, `_momoSecretKey`, `_momoAccessKey`, `_hmacSHA256`, `_hmacSHA512`, `_createVNPayPayment`, `_createMomoPayment`, `PaymentMethod` enum, `PaymentResult` class, nút Demo.

---

## 4. Kiểm thử

### 4.1. Kiểm tra tạo đơn (không cần VNPay)

```powershell
# Lấy ID token: chạy app, mở DevTools, hoặc dùng script
curl -X POST http://localhost:3000/api/payments/create `
  -H "Authorization: Bearer <ID_TOKEN>" `
  -H "Content-Type: application/json" `
  -d '{\"planId\":\"plus\",\"months\":1}'
```

Kỳ vọng: `{ ok: true, orderId: "EV...", payUrl: "https://sandbox.vnpayment.vn/..." }`
Firestore: `payments/{orderId}` có `status: "pending"`.

### 4.2. Kiểm tra IPN từ chối chữ ký sai

```powershell
curl "http://localhost:3000/api/payments/vnpay/ipn?vnp_TxnRef=EVTEST&vnp_Amount=4900000&vnp_ResponseCode=00&vnp_SecureHash=deadbeef"
```

Kỳ vọng: `{"RspCode":"97","Message":"Invalid Signature"}`

### 4.3. Luồng đầy đủ

1. Chạy app + backend + tunnel.
2. Mở app → Gói VIP → chọn gói → chọn 12 tháng → Tiếp tục thanh toán.
3. Trên trang VNPay: chọn **Thẻ ATM/Internet Banking → NCB** → nhập thẻ test.
4. Nhập OTP (thường là `otp` hoặc mã hiển thị trên trang test).
5. WebView tự đóng → màn kết quả → trong ~3 giây hiện "Thành công".
6. Kiểm tra Firestore: `payments/{orderId}.status == "completed"`, `users/{uid}.plan == "plus"`, `planExpiresAt` được cộng đúng.

### 4.4. Các trường hợp biên phải thử

| Tình huống | Kỳ vọng |
|---|---|
| Huỷ ở trang VNPay | WebView đóng, kết quả "Thất bại", `payments.status = failed` |
| Nhấn IPN 2 lần cùng `orderId` | Lần 2 trả `RspCode: 02`, VIP **không** cộng thêm |
| Sửa `vnp_Amount` trong query | Trả `RspCode: 04` |
| Gói đang còn hạn, mua thêm | `planExpiresAt` cộng dồn, không reset về hôm nay |
| Mua gói thấp hơn khi đang Premium | Vẫn giữ Premium (server so rank) |

---

## 5. Việc còn lại

- [ ] Render deploy backend (cần bạn tạo tài khoản + trỏ env).
- [ ] Chạy `firebase deploy --only firestore:rules` sau khi đã chắc backend chạy được — rules mới **chặn hoàn toàn** việc client tạo payments.
- [ ] Test bảo mật bằng token user thường (xác minh rules thật sự chặn ghi `plan`).
- [ ] Xoay (rotate) `VNPAY_HASH_SECRET` nếu secret cũ đã từng bị commit.
- [ ] Gỡ `android:usesCleartextTraffic="true"` trước khi phát hành.
- [ ] MoMo — tạm hoãn, sẽ làm sau với cùng kiến trúc.
