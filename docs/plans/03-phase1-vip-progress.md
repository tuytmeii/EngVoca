# 🎯 Phase 1: VIP Subscription System — Tiến Độ

## ✅ ĐÃ HOÀN THÀNH

### 📱 Mobile (Flutter)

| # | File | Mô tả | Status |
|---|------|--------|--------|
| 1 | `lib/models/user.dart` | Thêm `plan`, `planStartedAt`, `planExpiresAt`, `totalSpent` vào User model | ✅ Done |
| 2 | `lib/services/subscription_service.dart` | **MỚI** — Quản lý gói VIP: check plan, AI quota, feature gating | ✅ Done |
| 3 | `lib/services/payment_service.dart` | **MỚI** — Tích hợp MoMo sandbox + VNPay sandbox + Demo mode | ✅ Done |
| 4 | `lib/screens/subscription_screen.dart` | **MỚI** — Màn hình 3 gói VIP với pricing cards + payment flow | ✅ Done |
| 5 | `lib/widgets/paywall_dialog.dart` | **MỚI** — Dialog chặn tính năng VIP, link đến upgrade | ✅ Done |
| 6 | `lib/services/ai_service.dart` | Thêm AI usage quota check (Free:5, Plus:30, Premium:∞) | ✅ Done |
| 7 | `lib/screens/settings_screen.dart` | Thêm nút "Nâng cấp VIP" vào Settings | ✅ Done |
| 8 | `android/app/src/main/AndroidManifest.xml` | Deep link `engvoca://payment/*` cho callback | ✅ Done |
| 9 | `pubspec.yaml` | Thêm package `crypto` cho MoMo/VNPay signature | ✅ Done |

### 🌐 Web (Next.js Admin)

| # | File | Mô tả | Status |
|---|------|--------|--------|
| 1 | `src/app/(admin)/admin/revenue/page.js` | **MỚI** — Trang thống kê doanh thu (4 cards + 4 charts + table) | ✅ Done |
| 2 | `src/app/(admin)/admin/plans/page.js` | **MỚI** — Trang quản lý gói VIP (3 cards + edit + comparison) | ✅ Done |
| 3 | `src/lib/adminService.js` | Thêm 8 functions: getPlans, getRevenueStats, etc. | ✅ Done |
| 4 | `src/components/admin/AdminSidebar.jsx` | Thêm menu "Doanh thu" (Revenue + Plans) | ✅ Done |
| 5 | `src/lib/permissions.js` | Thêm quyền `revenue.view`, `plans.view` | ✅ Done |
| 6 | `src/lib/AuthContext.jsx` | Thêm `plan: "free"` khi tạo user mới | ✅ Done |

### 🔥 Firebase

| # | Item | Mô tả | Status |
|---|------|--------|--------|
| 1 | `plans` collection | 3 documents: free, plus, premium (seeded) | ✅ Done |
| 2 | `payments` collection | 4 sample transactions (seeded) | ✅ Done |
| 3 | `firestore.rules` | Thêm rules cho plans + payments | ✅ Deployed |
| 4 | User document | SuperAdmin đã có `plan: "premium"` | ✅ Done |

---

## 🏗️ CÒN LẠI (Phase 1)

| # | Task | Mô tả | Priority |
|---|------|--------|----------|
| 1 | Test web pages | Mở `/admin/revenue` và `/admin/plans` trên browser | 🔴 HIGH |
| 2 | Flutter build test | Chạy `flutter build apk --debug` kiểm tra compile | 🔴 HIGH |
| 3 | CSS check | Verify `admin-badge-purple` class tồn tại | 🟡 MEDIUM |

---

## 📋 Phase 2: Enhanced Admin Stats (CHƯA BẮT ĐẦU)

- [ ] Topic learning stats (top topics, completion rates)
- [ ] User growth chart (new users by month)
- [ ] Conversion funnel (Free → Plus → Premium)
- [ ] Add stats widgets to admin Dashboard

## 📋 Phase 3: Local LLM AI (CHƯA BẮT ĐẦU)

- [ ] Download model: `ollama pull qwen2.5:3b`
- [ ] Modify `ai_service.dart`: Ollama primary → Gemini fallback
- [ ] Create web API proxy `/api/ai/route.js`
- [ ] Test all 6 AI features + chat

---

## 🔑 Cách Demo VIP System

### Demo trên Mobile:
1. Mở app → **Cài đặt** → **Nâng cấp VIP**
2. Chọn gói **Plus** hoặc **Premium**
3. Chọn **Demo (Test)** để kích hoạt ngay
4. Thử truy cập tính năng AI → thấy quota tăng

### Demo trên Web Admin:
1. Truy cập `http://localhost:3000/admin/revenue`
2. Xem thống kê doanh thu, biểu đồ
3. Truy cập `http://localhost:3000/admin/plans`
4. Xem/sửa thông tin gói VIP

### Demo Payment Flow:
1. Chọn gói → chọn **MoMo** → redirect đến trang MoMo sandbox
2. Dùng test card: `9704 0000 0000 0018` (MoMo sandbox)
3. OTP: `000000`
4. Sau thanh toán → tự động kích hoạt gói
