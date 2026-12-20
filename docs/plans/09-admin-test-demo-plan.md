# Plan 09 — Test & Demo Admin Dashboard

> Mục tiêu: kiểm thử đầy đủ Admin Dashboard trước khi demo/bảo vệ, đồng thời tạo kịch bản trình bày nhất quán cho giáo viên.
>
> Phạm vi: Admin Dashboard, RBAC, nội dung, users, VIP/plans, revenue/payment, AI usage, topic access, audit logs, release pipeline và bảo mật Firestore.
>
> Trạng thái: **Kịch bản/plan đã tạo — cần chạy checklist thực tế.**

## 1. Chuẩn bị môi trường

### Web local

```powershell
cd F:\ENG\engvoca-web-main
npm run dev
```

Mở:

```text
http://localhost:3000
```

### Web production

```text
https://engvoca-web-main.vercel.app
```

Sau khi có thay đổi code:

```powershell
cd F:\ENG\engvoca-web-main
npx vercel deploy --prod
```

### Firestore rules

Sau khi sửa rules:

```powershell
cd F:\ENG\engvoca-web-main
firebase deploy --only firestore:rules --project eng-voca-f9777
```

### Tài khoản test

| Tài khoản | Role | Mục đích |
|---|---|---|
| SuperAdmin | `superadmin` | Test toàn bộ Admin |
| Admin | `admin` | Test quyền quản trị thông thường |
| Editor | `editor` | Test quản lý nội dung |
| User | Không có role admin | Test AdminGuard/security |

Kiểm tra role tại:

```text
users/{uid}.role
```

Không dùng dữ liệu thật để thử xóa vĩnh viễn; tạo `admin-test-*` cho dữ liệu tạm.

## 2. Thứ tự demo đề xuất — 15 đến 20 phút

1. Đăng nhập SuperAdmin và mở `/admin`.
2. Dashboard tổng quan và AI Usage Widget.
3. Vocabulary CRUD/search/filter.
4. Topics tree và phân quyền topic Free/Plus/Premium.
5. Users và user Premium.
6. Plans — giá, kỳ hạn, `aiCallsPerDay`.
7. Revenue — doanh thu, giao dịch, gói, phương thức.
8. Feature Flags — bật/tắt Ollama.
9. Audit Logs — chứng minh audit trail.
10. Release Pipeline/Settings.
11. Mobile payment/AI để tạo dữ liệu thật.
12. Quay lại Revenue/Dashboard để xác nhận dữ liệu cập nhật.

## 3. Dashboard tổng quan — `/admin`

### Kiểm thử

- [ ] Tổng users hiển thị số hợp lệ.
- [ ] Active hôm nay hiển thị số hợp lệ.
- [ ] Tổng từ vựng/đã học không phải `NaN`/`undefined`.
- [ ] Retention D1/D7 hiển thị đúng hoặc `0%` khi thiếu dữ liệu.
- [ ] User growth chart hiển thị 6 tháng.
- [ ] Streak distribution hiển thị đúng.
- [ ] Top topics hiển thị đúng.
- [ ] XP distribution hiển thị đúng.
- [ ] Conversion funnel hiển thị Tổng → Trả phí → Premium.
- [ ] Topic learning stats không bị lỗi khi thiếu field learner/completion.
- [ ] Nút Refresh tải lại dữ liệu.
- [ ] Empty state không làm trang crash.

### AI Usage Widget

- [ ] Tổng AI request.
- [ ] Tỉ lệ Ollama.
- [ ] Tỉ lệ Gemini/cloud fallback.
- [ ] Tỉ lệ cache.
- [ ] Latency trung bình.
- [ ] Feature breakdown.
- [ ] Error reason.
- [ ] `ai_logs` không chứa prompt đầy đủ.

Tạo một request AI từ mobile/web, refresh dashboard và xác nhận log tăng.

## 4. RBAC & AdminGuard

### User thường

1. Logout SuperAdmin.
2. Login user thường.
3. Truy cập trực tiếp `/admin` và `/admin/revenue`.

Kỳ vọng:

- [ ] Bị redirect hoặc Access Denied.
- [ ] Không đọc admin logs.
- [ ] Không sửa plans/topics/users.
- [ ] Không ghi `aiUsage`.
- [ ] Không tạo payment.
- [ ] Không tự sửa `plan`, `planExpiresAt`, `totalSpent`.

### Editor

- [ ] Đọc/sửa nội dung được phép.
- [ ] Không quản lý plan/revenue/role nếu permission không cho phép.

### Admin/SuperAdmin

- [ ] Sidebar chỉ hiện menu theo quyền.
- [ ] SuperAdmin có full access.
- [ ] Admin bị giới hạn đúng theo policy.

## 5. Vocabulary — `/admin/vocabulary`

- [ ] Danh sách từ có word, meaning, pronunciation, topic, POS, difficulty.
- [ ] Search `apple` trả kết quả.
- [ ] Filter topic hoạt động.
- [ ] Filter difficulty/POS hoạt động.
- [ ] Tạo `admin-test-word`.
- [ ] Sửa meaning/example của từ test.
- [ ] Soft delete từ test.
- [ ] Show deleted thấy từ test.
- [ ] Restore từ test.
- [ ] Bulk action hoạt động nếu có.
- [ ] Word detail drawer hiển thị đúng.
- [ ] Audit log ghi CREATE/UPDATE/DELETE.

Không permanent-delete dữ liệu thật trong demo.

## 6. Topics & phân quyền topic — `/admin/topics`

### Topic tree

- [ ] Hiển thị topic cha/con.
- [ ] Expand/collapse hoạt động.
- [ ] Tìm kiếm topic.
- [ ] Filter Published/Draft/Archived.
- [ ] Order parent/child đúng.
- [ ] Badge số từ hiển thị.

### Required plan

Mỗi topic có:

```text
requiredPlan: free | plus | premium
```

- [ ] Admin form có dropdown Free/Plus/Premium.
- [ ] Sửa một topic test thành `premium`.
- [ ] Lưu và refresh vẫn giữ `requiredPlan`.
- [ ] Topic card hiển thị badge khóa.
- [ ] Free/Plus bấm topic Premium → `/subscription`/Paywall.
- [ ] Premium mở được topic Premium.
- [ ] Topic thiếu field mặc định Free.

Seed hiện tại đã áp dụng:

```text
272 topics
Free: 118
Plus: 154
Premium: 0
```

Nếu cần test Premium, đổi một topic test trong Admin thành Premium.

## 7. Users — `/admin/users`

- [ ] Search theo email/tên.
- [ ] Role hiển thị đúng.
- [ ] XP/streak/learned words hiển thị.
- [ ] Source Web/Mobile hiển thị.
- [ ] User Premium test hiển thị đúng.
- [ ] User detail `/admin/users/{uid}` mở được.
- [ ] Overview/Word Progress/Quiz/Badges hoạt động.
- [ ] Plan/expiry/totalSpent khớp Firestore.
- [ ] Không hiển thị plan sai do stale cache.

## 8. Plans — `/admin/plans`

Kiểm tra ba document:

```text
plans/free
plans/plus
plans/premium
```

- [ ] Giá tháng đúng.
- [ ] Giá 12 tháng đúng.
- [ ] Features đúng.
- [ ] `aiCallsPerDay` đúng.
- [ ] Free = 5.
- [ ] Plus = 30.
- [ ] Premium soft cap theo cấu hình server.
- [ ] Giá âm bị chặn.
- [ ] Paid quota 0 bị chặn.
- [ ] Active/Disabled hoạt động.
- [ ] Admin sửa rồi refresh vẫn giữ dữ liệu.

## 9. Revenue & Payment — `/admin/revenue`

### Stat cards

- [ ] Tổng doanh thu chỉ tính `completed`.
- [ ] Payment `failed` không cộng.
- [ ] Payment `pending` không cộng.
- [ ] Giao dịch thành công/tổng giao dịch đúng.
- [ ] Active subscriptions tính theo user duy nhất.
- [ ] Không có `NaN`.

### Charts

- [ ] Doanh thu theo 6 tháng.
- [ ] Phân bổ users Free/Plus/Premium.
- [ ] Doanh thu theo Plus/Premium.
- [ ] Phương thức VNPay/MoMo/Chuyển khoản/Demo.
- [ ] Payment thiếu metadata cũ không tạo nhóm sai trong chart.

### Lịch sử

- [ ] User name/email.
- [ ] Plan.
- [ ] Amount.
- [ ] Method/provider normalized.
- [ ] Status.
- [ ] Created time.
- [ ] Payment mới VNPay hiển thị `Premium`, `VNPay`, `completed`.

Test order đã từng chạy:

```text
EVMX22X6SGY7K1TZ
```

## 10. Feature Flags — `/admin/flags`

### `ollama_enabled`

Khi bật:

```text
Local proxy → Ollama → Gemini fallback
```

Khi tắt trên local:

```text
Local proxy → Gemini fallback
```

- [ ] Toggle ON/OFF.
- [ ] Banner trạng thái đúng.
- [ ] AI request phản ánh source/reason đúng.
- [ ] Production Vercel không được giả định có Ollama laptop.

## 11. Audit Logs — `/admin/logs`

Tạo/sửa test topic/word/plan/flag rồi kiểm tra:

- [ ] Admin UID.
- [ ] Action.
- [ ] Target ID.
- [ ] Timestamp.
- [ ] Details/before-after nếu có.
- [ ] Log không thể sửa/xóa trực tiếp.

## 12. Feedback, Announcements, Trash

### Feedback — `/admin/feedback`

- [ ] Bug/Suggestion/Wrong word/Question.
- [ ] Status New/In progress/Resolved.
- [ ] Priority.
- [ ] SLA.
- [ ] Search/filter/detail drawer.

### Announcements — `/admin/announcements`

- [ ] Tạo announcement test.
- [ ] Info/Warning/Success/Promotion.
- [ ] Banner/Popup.
- [ ] Start/end date.
- [ ] Active/expired.
- [ ] CTA.

### Trash — `/admin/trash`

- [ ] Deleted words.
- [ ] Deleted topics.
- [ ] Deleted announcements.
- [ ] Restore test item.
- [ ] Permanent delete chỉ dùng item test.

## 13. Settings/Release — `/admin/settings`

- [ ] Content version.
- [ ] Pending topics/words.
- [ ] Publish release.
- [ ] Version tăng sau publish.
- [ ] Release history/changelog.
- [ ] Admin role list.
- [ ] Force sync.

## 14. Cross-platform test

1. Mobile học/review một từ.
2. Chờ sync hoặc force sync.
3. Web mở Dashboard/Profile.
4. Kiểm tra progress, learned words, XP, streak.
5. Mobile thanh toán Premium.
6. Web refresh AuthContext.
7. Kiểm tra plan/badge/revenue/payment.
8. Web gọi AI.
9. Mobile gọi AI local Ollama.

## 15. Kịch bản báo cáo

> “Admin Dashboard quản lý toàn bộ hệ thống từ nội dung, người dùng, topic access, gói VIP, thanh toán, AI usage đến audit log. Phân quyền được bảo vệ ở UI, Firebase Rules và server API. Dữ liệu thanh toán được xác nhận bằng IPN VNPay trước khi cấp quyền VIP.”

Thứ tự trình bày:

1. Dashboard.
2. Vocabulary.
3. Topics + Free/Plus/Premium badge.
4. Users + Premium user.
5. Plans.
6. Revenue.
7. Flags + AI Usage.
8. Audit Logs.
9. Settings/Release.
10. Mobile VIP/AI/payment.

## 16. Tiêu chí hoàn thành Admin

- [ ] SuperAdmin hoàn thành toàn bộ flow.
- [ ] User thường không truy cập được Admin.
- [ ] Không có `NaN`, `undefined`, `Unknown` sai trong chart mới.
- [ ] Payment completed khớp Firestore/user plan/revenue.
- [ ] Topic access khớp requiredPlan/effectivePlan.
- [ ] AI logs/source/quota hiển thị đúng.
- [ ] `npm run build` pass local/Vercel.
- [ ] Firestore rules deployed.
