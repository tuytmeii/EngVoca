# ✅ Checklist việc cần làm & test sau (Phase 1 + 2)

## 🔴 Ưu tiên cao (trước khi demo/bảo vệ)
- [ ] `flutter build apk --debug` — xác nhận app build được (mới chỉ chạy `flutter analyze`, 0 error/warning)
- [ ] Mở `/admin/revenue` và `/admin/plans` trên trình duyệt, kiểm tra số liệu, biểu đồ, badge màu tím (Premium)
- [ ] Mở `/admin` (Dashboard): kiểm tra 3 widget mới của Phase 2
  - [ ] Biểu đồ **Tăng trưởng Users** (6 tháng)
  - [ ] **Conversion Funnel** (Tổng → Trả phí → Premium)
  - [ ] Bảng **Thống kê học theo Chủ đề**
- [ ] Test luồng Demo trên mobile: Cài đặt → Nâng cấp VIP → chọn gói → kích hoạt → kiểm tra `plan` trong Firestore
- [ ] Test giới hạn AI: Free = 5 lượt/ngày, Plus = 30, Premium = không giới hạn; kiểm tra thông báo hết lượt
- [ ] Test PaywallDialog khi dùng tính năng VIP bằng tài khoản Free

## 🟡 Ưu tiên trung bình
- [ ] Test thanh toán MoMo sandbox (thẻ test, OTP) và callback deep link `engvoca://payment/...`
- [ ] Test thanh toán VNPay sandbox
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
