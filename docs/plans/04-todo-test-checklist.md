- [x] Mobile shared entitlement groundwork: plan notifier/normalization, SQLite plan columns/migration, VIP avatar/badge on Home/Settings, server-owned plan fields excluded from full sync, Paywall on Chat AI/Story Generator.
- [x] Web AI workspace `/ai`, web subscription `/subscription`, browser payment result `/payment-result`, realtime AuthContext plan and TopBar plan label; web build pass.

- [x] Mobile UI payment/subscription redesign: đồng bộ AppTheme/AppCard, card gói và màn kết quả thanh toán; logic VNPay/polling giữ nguyên.
- [x] VNPay IPN kiểm tra chữ ký và xử lý payment/user trong cùng transaction; IPN trùng đồng thời không cộng VIP hai lần.
- [x] Mobile lưu đơn pending bằng SharedPreferences và có thể mở lại màn kiểm tra trạng thái.
- [x] Sửa lỗi cú pháp `catch` trong payment service; targeted Flutter analyze không còn error.
- [ ] Test sandbox thật: thành công, huỷ, chữ ký sai, amount sai, IPN lặp, app bị kill/resume.

- [x] `/api/ai` reserve quota atomically theo ngày Việt Nam, đọc plan/expiry từ server.
- [x] Trả `429 quota_exceeded` kèm `plan`, `limit`, `used`, `resetAt`.
- [x] Hoàn lượt nếu Ollama timeout, lỗi hoặc output không hợp lệ; cache hit không trừ lượt.
- [x] Mobile nhận `QuotaExceededException`, hiện `QuotaDialog` có số lượt đã dùng và countdown.
- [x] Firestore rules: client chỉ đọc `users/{uid}/aiUsage`; client không tạo payment; server Admin SDK ghi/tạo.
- [x] Admin Plans sửa được `aiCallsPerDay`; proxy tương thích field quota cũ.
- [ ] Deploy lại rules sau khi vá lỗ hổng create user/wildcard subcollection; lần deploy trước đã thành công nhưng cần thay bằng bản mới này.
- [x] Đưa Gemini/OpenAI fallback qua Next.js proxy; cả chuỗi AI chịu cùng quota server.
- [x] Cấu hình Gemini server-side; OpenAI để trống theo quyết định hiện tại.
- [x] Runtime proxy với Ollama: test script lấy Firebase ID token và nhận response `source=ollama`; validation bad request hoạt động.
- [ ] Khởi động Next.js và test Ollama tắt → response `source: gemini` (chưa chạy được vì thao tác tắt feature flag bị chặn quyền trong môi trường hiện tại).

- [ ] `flutter build apk --debug` — **bị chặn bởi môi trường**: ổ C chứa temp/Gradle còn 0 MB, Gradle báo `There is not enough space on the disk`; cần giải phóng dung lượng rồi chạy lại.
- [x] Web `npm run build` — pass sau khi bỏ `next/font/google` để build không phụ thuộc mạng tải Google Fonts.
- [ ] Mở `/admin` (Dashboard): kiểm tra 3 widget mới của Phase 2
  - [ ] Biểu đồ **Tăng trưởng Users** (6 tháng)
  - [ ] **Conversion Funnel** (Tổng → Trả phí → Premium)
  - [ ] Bảng **Thống kê học theo Chủ đề**
- [ ] Test luồng Demo trên mobile: Cài đặt → Nâng cấp VIP → chọn gói → kích hoạt → kiểm tra `plan` trong Firestore
- [ ] Test giới hạn AI: Free = 5 lượt/ngày, Plus = 30, Premium = không giới hạn; kiểm tra thông báo hết lượt
- [ ] Test PaywallDialog khi dùng tính năng VIP bằng tài khoản Free

## 🟡 Ưu tiên trung bình
- [ ] Test thanh toán MoMo sandbox (thẻ test, OTP) và callback deep link `engvoca://payment/...`
- [x] Test VNPay sandbox thành công trên Android emulator: Premium được kích hoạt, 99.000đ/1 tháng, hạn hiển thị 28/01/2027; order `EVMX22X6SGY7K1TZ` (2026-11-29).
- [ ] Kiểm tra dữ liệu seed `plans` / `payments` có khớp UI không
- [ ] Test hết hạn gói (`planExpiresAt`): tự về Free, reset cache plan (`resetPlanCache`)
- [ ] Kiểm tra dark mode cho badge/widget mới
- [ ] Kiểm tra quyền `revenue.view`, `plans.view` với từng role admin

## 🟠 Bảo mật / production (làm trước khi chạy thật)
- [ ] Chuyển ký chữ ký MoMo/VNPay + xác nhận thanh toán sang server (Cloud Functions); không để secret key trong app
- [ ] Siết Firestore rules: user không được tự sửa `plan`, `planExpiresAt`, `totalSpent`; `payments` chỉ ghi từ server
- [ ] Xác nhận thanh toán qua IPN/webhook, không tin callback từ client
- [ ] Đưa API key (Gemini, MoMo, VNPay) vào biến môi trường/Remote Config

## 🔵 Hiệu năng & kỹ thuật (nợ kỹ thuật)
- [ ] Phase 2 stats đang đọc toàn bộ collection `users` mỗi lần mở dashboard → khi user nhiều cần cache vào `analytics/dailyStats_*` hoặc dùng aggregation/Cloud Function
- [ ] Thống kê chủ đề dùng field `learner_count`, `avg_completion` trên topic — **chưa chắc đã tồn tại** → cần tính từ tiến độ học của user (hoặc job tổng hợp), nếu không bảng sẽ hiện 0
- [ ] `getStreakDistribution` chỉ lấy mẫu 200 users
- [ ] Sửa lỗi ESLint cũ ở `admin/page.js`: `loadDashboard` dùng trước khi khai báo (react-hooks/immutability)
- [ ] Thay `print` bằng logger, `withOpacity` → `withValues` (≈160 info từ flutter analyze)
- [ ] Dedupe key `totalReviews` bị khai báo 2 lần trong `computeLiveStats`

## 🟣 Phase 3 — Local LLM (chưa bắt đầu)
- [ ] `ollama pull qwen2.5:3b`
- [ ] Sửa `ai_service.dart`: Ollama là primary, Gemini là fallback
- [ ] Tạo API proxy web `/api/ai/route.js`
- [ ] Test 6 tính năng AI + chat; đo độ trễ, chất lượng tiếng Việt
- [ ] Giữ quota theo gói hoạt động với cả hai nguồn AI
