# Plan 07 (v2) — Hệ thống VIP / Thanh toán / Quota AI / Thông báo / Admin

> Cập nhật: 2026-11-28. Viết sau khi rà lại codebase (mobile `engvoca-main`, web/admin `engvoca-web-main`, `firestore.rules`).
> Ghi chú độ tin cậy: mục đánh dấu **[xác minh]** là mình đọc/grep trực tiếp; **[subagent]** là báo cáo từ subagent (một số lệnh grep của subagent bị lỗi sandbox nên có thể thiếu); **[chưa xác minh]** cần kiểm tra khi làm.

## 0. Quyết định đã chốt

| # | Nội dung | Quyết định |
|---|---|---|
| Q1 | Thanh toán | **Sandbox thật MoMo + VNPay** end-to-end. Nút Demo giữ lại nhưng chỉ bật bằng flag `demo_payment_enabled`, **tắt ở release** |
| Q2 | Nơi xác minh thanh toán | **Next.js server routes** (không dùng Cloud Functions vì chưa có Blaze). Demo dùng cloudflared/ngrok để nhận IPN |
| Q3 | Reset quota AI | **00:00 giờ Việt Nam (UTC+7)**, tính trên server |
| Q4 | Kỳ hạn | Chỉ **1 tháng** và **12 tháng** (bỏ 3/6 tháng) |
| Q5 | Bổ sung | Thông báo (VIP/thanh toán/hết hạn/quota), giao diện VIP (khung avatar...), admin Users hiển thị người đã nâng cấp |

Cần chốt thêm (không chặn việc bắt đầu): giá 12 tháng (đề xuất = 10 × giá tháng, tức giảm ~17%), phong cách khung avatar (đề xuất vẽ bằng code: vòng gradient + huy hiệu, không cần asset).

> **Ghi chú tạm hoãn (2026-11-28):** Phần MoMo/VNPay (Phase B, C và test sandbox) **làm sau**, chưa cần đăng ký khóa. Trước mắt làm các phase không phụ thuộc cổng thanh toán: A (bảo mật), D (quota), E (giao diện VIP), F (thông báo), G (admin). Tunnel (cloudflared/ngrok) sẽ cài khi bắt đầu Phase B.

## 1. Hiện trạng & lỗi phát hiện

### 1.1 Bảo mật (P0)
- **[xác minh]** User tự nâng cấp được: rule `users/{uid}` cho chủ sở hữu update mọi field (`plan`, `planExpiresAt`, `totalSpent`) và `activatePlan` ghi thẳng từ client (`subscription_service.dart` L198–246).
- **[xác minh]** Subcollection `users/{uid}/{sub}/{doc}` chủ sở hữu được ghi → user sửa được `aiUsage` (reset quota).
- **[xác minh]** `payments`: user tạo được bản ghi của mình, không có kiểm tra trạng thái.
- **[xác minh]** `payment_service.dart` chứa secret sandbox MoMo/VNPay hard-code và **không** nằm trong .gitignore.
- Không xác minh chữ ký IPN, không idempotency, giá do client gửi.

### 1.2 Thanh toán mobile chưa hoàn chỉnh
- **[xác minh]** MoMo/VNPay mở trình duyệt rồi trả `success:true` ngay (trước khi trả tiền).
- **[xác minh]** Không có code nhận deep link: không có `app_links`/`uni_links` trong pubspec; `handleCallback` không ai gọi. Manifest có `engvoca://payment` nhưng không ai tiêu thụ → **gói trả phí không bao giờ kích hoạt, chỉ Demo chạy**.
- **[xác minh]** VNPay: đơn pending chỉ lưu RAM, `vnp_IpAddr` cố định 127.0.0.1; MoMo `ipnUrl` trỏ Cloud Function không tồn tại.
- **[xác minh]** `subscription_screen.dart`: sau khi bấm thanh toán chỉ có SnackBar, không có màn kết quả, không refresh gói khi quay lại.
- **[xác minh]** iOS chưa có `CFBundleURLTypes` cho scheme `engvoca`.

### 1.3 Tính năng VIP chưa được khoá thật
- **[xác minh]** `canAccessFeature` chỉ được gọi trong `paywall_dialog.dart`; **không màn hình nào gọi `PaywallDialog`** → mọi key trong `featureRequirements` (roleplay_chat, story_generator, pronunciation_tips, advanced_stats, custom_topics, ad_free, unlimited_ai...) hiện **không bị chặn**.
- **[xác minh]** Không có package quảng cáo trong pubspec → "Không quảng cáo" là tính năng ảo.
- **[xác minh]** `premium_word_card.dart` và `premium_highlight_card.dart` chỉ được import ở `vocabulary_list_screen.dart` (chưa rõ có dùng cờ VIP hay chỉ là tên kiểu thẻ) **[chưa xác minh]**.
- Hạn mức AI hard-code trong `SubscriptionService` (Free 5 / Plus 30 / Premium không giới hạn); collection `plans` trên Firestore tồn tại nhưng admin sửa không ảnh hưởng app.
- Hết hạn gói chỉ được hạ cấp ở client (`getCurrentPlan()` L58–91).
- Trường `premium` (bool, admin) và `plan` (string) có thể lệch nhau **[subagent]**.

### 1.4 Quota AI
- **[xác minh]** `_checkAiQuota()` trả về **chuỗi văn bản** hiển thị như câu trả lời AI, không có UI nâng cấp, không có giờ reset.
- **[xác minh]** Ngày tính theo giờ máy (không phải giờ VN); lỗi thì fail-open; đếm ở `users/{uid}/aiUsage/{yyyy-MM-dd}` (client sửa được).
- **[xác minh]** `/api/ai` không biết gói/quota của user.

### 1.5 Giao diện VIP & thông báo
- **[xác minh]** Không có khung avatar, không có asset khung (`assets/` chỉ có `default_avatar.png` + lottie huy hiệu). Avatar hiển thị ở `home_screen.dart` (`_buildHeader` L632–666), `settings_screen.dart` (L466–476, `_buildAvatarWidget` L779–803), `profile_screen.dart`.
- **[xác minh]** Chuông thông báo ở Home `onPressed: () {}` — không làm gì.
- **[subagent]** Chỉ có thông báo local nhắc học; không có `firebase_messaging`; không có hộp thư thông báo; `announcements` là popup toàn cục, không theo user/gói.

### 1.6 Admin web
- **[subagent, một phần xác minh]** Trang Users (`admin/users/page.js`) không có cột Gói/Hết hạn/Tổng chi, không lọc; badge role chỉ Admin/User; `getAllUsers` chỉ lấy 200 user nhưng hiển thị như tổng.
- **[xác minh]** Trang chi tiết user (`users/[uid]/page.js`, 506 dòng) import chỉ `getUserDetail, getUserSubcollection, updateUserField`; không có khối gói/thanh toán.
- **[subagent]** `updateUserField` không cho sửa `plan`/`planExpiresAt`; không có `getPaymentsByUser`; thống kê doanh thu đọc cả collection 4–5 lần; tính cả `demo`, không trừ `refunded`; `activeSubscriptions` đếm payment thay vì user; funnel bỏ qua `planExpiresAt`; thiếu badge `expired`; nhãn "Plus" sai cho user không premium; chưa có cấp/thu hồi/hoàn tiền; `permissions.js` thiếu quyền `users.edit`, `plans.grant`, `payments.manage`.
- **[subagent]** Trang plans: hiển thị "/tháng" cho mọi kỳ hạn, cho phép giá âm.

## 2. Mục tiêu
1. Không ai tự nâng cấp / sửa quota được; mọi thay đổi gói do server làm.
2. Thanh toán MoMo/VNPay sandbox chạy trọn: tạo đơn → trả tiền → IPN xác minh → kích hoạt → app tự cập nhật + thông báo.
3. Hết quota → hộp thoại rõ ràng: đã dùng X/Y, **thời điểm reset (00:00 VN, đếm ngược)**, nút **Nâng cấp VIP**.
4. Nâng cấp VIP thấy ngay thay đổi: khung avatar, huy hiệu cạnh tên, hiệu ứng chúc mừng, màn "Gói của tôi".
5. Tính năng VIP được khoá thật hoặc gỡ khỏi mô tả.
6. Admin thấy ai đã nâng cấp (gói, hạn, tổng chi), cấp/gia hạn/thu hồi có nhật ký.
7. Một nguồn cấu hình gói duy nhất (`plans`) cho app + server.

## 3. Các phase

### Phase A — Khoá bảo mật (P0) · ~1 ngày
- [x] Rules `users/{uid}`: chủ sở hữu **không** được ghi `plan`, `planStartedAt`, `planExpiresAt`, `totalSpent`, `premium`, `role`, `isBanned` (dùng `affectedKeys().hasAny`). **Đã deploy lên `eng-voca-f9777` (2026-11-28).**
- [x] Rules subcollection `aiUsage`: client chỉ được đọc, server Admin SDK ghi atomically theo ngày Việt Nam. Đã sửa đồng bộ ở `engvoca-main/firestore.rules` và `engvoca-web-main/firestore.rules`; **đã deploy lên `eng-voca-f9777` (2026-11-29).**
- [!] Phát hiện sau lần deploy đầu: `users.create` và wildcard subcollection có thể mở đường tự gán field nhạy cảm/ghi `aiUsage` do rules match chồng được OR. Đã vá ở cả hai file rules; **cần deploy lại và test bằng token user thường**.
- [ ] Chuyển secret MoMo/VNPay ra `engvoca-web-main/.env.local`; xoá khỏi `payment_service.dart`; thêm vào .gitignore nếu cần; **xoay (rotate) secret nếu đã commit**.
- [ ] Gỡ `activatePlan` phía client (chỉ còn Demo qua server khi flag bật).
- [ ] Giữ bản rules cũ để rollback; test bằng token user thường (thử ghi `plan` phải bị từ chối) trước khi deploy.

### Phase B — Server thanh toán (Next.js) · ~2 ngày
- [ ] `POST /api/payments/create`: xác thực ID token, nhận `{planId, months: 1|12, method}`, **tự tính giá từ `plans`**, tạo `payments/{orderId}` trạng thái `pending`, trả `payUrl`.
- [ ] `POST /api/payments/momo/ipn`: xác minh chữ ký HMAC, khớp số tiền/orderId, idempotent, cập nhật `payments` + gói user (transaction), ghi thông báo.
- [x] `GET /api/payments/vnpay/ipn` + `return`: xác minh `vnp_SecureHash`, phản hồi `RspCode` đúng chuẩn, idempotent trong transaction (chống IPN trùng đồng thời).
- [x] IPN VNPay xử lý idempotent trong transaction; mobile lưu pending order; web build pass. **APK debug chưa xác nhận do ổ C/Gradle hết dung lượng (2026-11-29).**
- [x] Mobile lưu `orderId`/gói/kỳ hạn đang chờ bằng SharedPreferences; mở lại màn kiểm tra sau khi app khởi động lại từ trang Gói VIP.
- [x] Test thực tế VNPay sandbox: mobile nhận `completed`, Premium kích hoạt đúng 99.000đ/1 tháng, hạn hiển thị 28/01/2027; order `EVMX22X6SGY7K1TZ` ngày 29/11/2026.
- [ ] Cron/route dọn đơn `pending` > 15 phút → `expired`.
- [ ] VNPay lấy IP client thật (`x-forwarded-for`).
- [ ] `POST /api/payments/demo` chỉ chạy khi flag bật (kiểm tra server-side, không tin client).
- [ ] Công thức gia hạn: nếu còn hạn thì cộng dồn từ `planExpiresAt`, nếu hết thì từ hiện tại; 1 tháng = +1 tháng lịch, 12 tháng = +12 tháng.
- [ ] Tài liệu chạy tunnel (cloudflared/ngrok) + biến môi trường `PUBLIC_BASE_URL`.

### Phase C — Mobile thanh toán · ~1.5 ngày
- [ ] Thêm `app_links`; `DeepLinkService` + `navigatorKey` trong `app.dart`; hàng đợi link cho tới khi AuthWrapper vào Home (cold start).
- [ ] `PaymentResultScreen` (thành công / thất bại / đang xử lý + nút "Kiểm tra lại"), lắng nghe `payments/{orderId}.status` và `users/{uid}`.
- [ ] Lưu `orderId` đang chờ vào SharedPreferences; khi app resume thì kiểm tra lại.
- [ ] iOS: thêm `CFBundleURLTypes` cho `engvoca`.
- [ ] Base URL server qua `--dart-define`.
- [ ] Màn đăng ký chọn kỳ hạn 1 / 12 tháng, hiển thị giá + % tiết kiệm.
- [ ] Ma trận test: MoMo ok/huỷ, VNPay ok/huỷ, app bị kill giữa chừng, mất mạng, bấm 2 lần.

### Phase D — Quota AI phía server + hộp thoại hết lượt · ~1.5 ngày
- [x] `/api/ai`: đọc gói user bằng Admin SDK, tính cả hết hạn, đếm theo ngày VN tại `aiUsage`, vượt hạn mức trả **429** `{ok:false, reason:'quota_exceeded', plan, limit, used, resetAt}`. **Phạm vi hiện tại: request Ollama qua proxy.**
- [x] Hạn mức đọc từ `plans.aiCallsPerDay`, có fallback tương thích `maxAiCallsPerDay`/`limitations.aiCallsPerDay`; Premium có soft cap cấu hình `AI_PREMIUM_SOFT_CAP` (mặc định 200).
- [x] Fail-closed khi không đọc được quota: trả `503 quota_unavailable`.
- [x] Mobile: `QuotaExceededException` và `QuotaDialog` dùng `used/limit`, đếm ngược tới 00:00 VN, nút nâng cấp.
- [x] Đưa Gemini/OpenAI fallback qua Next.js proxy server; app không còn gọi trực tiếp cloud provider, cả chuỗi Ollama → Gemini → OpenAI dùng chung một lượt quota. **Gemini đã cấu hình server-side; OpenAI để trống. Chưa test runtime fallback.**
- [ ] Hiển thị số lượt còn lại cạnh các tính năng AI; cảnh báo khi còn ≤20%.

### Phase E — Giao diện VIP · ~2 ngày
- [ ] Widget `VipAvatar` dùng chung: vòng gradient theo gói (Plus: xanh/bạc, Premium: vàng + vương miện), áp dụng ở Home header, Settings, Profile và mọi nơi hiện avatar.
- [ ] Huy hiệu gói cạnh tên.
- [ ] Hiệu ứng chúc mừng khi nâng cấp xong (dialog + lottie) liệt kê quyền lợi mới.
- [ ] Màn "Gói của tôi": gói hiện tại, ngày hết hạn, số lượt AI hôm nay, lịch sử thanh toán, nút Gia hạn.
- [ ] Thiết kế lại thẻ so sánh gói, bảng quyền lợi rõ ràng.
- [ ] Khoá thật các tính năng đã liệt kê bằng `PaywallDialog` (roleplay, story, pronunciation tips, advanced stats, custom topics) **hoặc** xoá khỏi mô tả nếu tính năng chưa tồn tại.
- [ ] Quảng cáo: gỡ "Không quảng cáo" khỏi mô tả (app không có ads).
- [ ] Thống nhất `premium` vs `plan`: chỉ dùng `plan`; migrate dữ liệu cũ.

### Phase F — Thông báo · ~2 ngày
- [ ] Hộp thư `users/{uid}/notifications/{id}` (type, title, body, createdAt, read) — server ghi, user chỉ đọc + đánh dấu đã đọc.
- [ ] `NotificationInboxScreen` + chấm đỏ số chưa đọc trên chuông Home (đang là no-op).
- [ ] Kênh Android: `billing`, `subscription`, `ai_quota`; hàm `showNow`; xử lý chạm thông báo điều hướng bằng `navigatorKey`.
- [ ] Loại: thanh toán thành công / thất bại / huỷ; nâng cấp thành công; sắp hết hạn 3 ngày, 1 ngày; đã hết hạn; quota ≤20%; hết quota.
- [ ] Lên lịch thông báo local nhắc hết hạn khi kích hoạt/gia hạn (huỷ & đặt lại khi đổi gói).
- [ ] Thông báo hết hạn phía server: route cron Next.js quét `planExpiresAt`.
- [ ] (Tuỳ chọn P2) FCM `firebase_messaging` để đẩy khi app đóng.
- [ ] Announcements: thêm `targetPlans` để nhắm theo gói.

### Phase G — Admin · ~2 ngày
- [ ] **Users**: cột Gói (badge), Hết hạn (đỏ nếu đã hết, vàng ≤7 ngày), Tổng chi, Ngày tham gia; bộ lọc: gói, sắp hết hạn, đã hết hạn, đã chi tiêu, role; tìm kiếm + phân trang phía server; xuất CSV có gói; sửa badge role đủ 4 vai trò; hiển thị đúng tổng số user.
- [ ] **Chi tiết user**: khối "Gói & Thanh toán" (gói, hạn, tổng chi, lịch sử thanh toán qua `getPaymentsByUser`) + nút **Cấp gói / Gia hạn / Thu hồi** (bắt buộc nhập lý do, ghi audit `GRANT_PLAN`/`REVOKE_PLAN`, bản ghi payment `method:'manual'`).
- [ ] Quyền mới `users.edit`, `plans.grant`, `payments.manage` + rules tương ứng.
- [ ] **Doanh thu**: bộ lọc trạng thái/phương thức/ngày, tuỳ chọn loại trừ `demo`, trừ `refunded`, badge `expired`/`refunded`, hành động hoàn tiền/huỷ/duyệt, đếm `activeSubscriptions` theo user, funnel tôn trọng `planExpiresAt`, gộp các lần đọc, sửa nhãn "Plus".
- [~] **Plans**: nhãn kỳ hạn đúng, chặn giá âm, trường giá 1 tháng & 12 tháng, hạn mức AI. Admin UI hiện sửa/hiển thị `aiCallsPerDay` và proxy có fallback field cũ; còn cần kiểm tra dữ liệu seed và quyền sửa thực tế.
- [ ] **Dashboard**: MRR, phân bố gói, số gói sắp hết hạn trong 7 ngày.
- [ ] Composite index: `users(plan, lastStudyDate)`, `payments(userId, createdAt)`.

### Phase H — Kiểm thử & tài liệu · ~1 ngày
- [ ] Test bảo mật: user thường không ghi được `plan`/`aiUsage`/`payments`.
- [ ] Test IPN: chữ ký sai, số tiền sai, gửi lặp (idempotent).
- [ ] Test quota qua mốc 00:00 VN; test hết hạn gói giữa ngày.
- [ ] Test end-to-end sandbox MoMo & VNPay trên emulator/thiết bị thật.
- [ ] Bảng hướng dẫn test cho người dùng + cập nhật README.

## 4. Thứ tự đề xuất & ước lượng

| Thứ tự | Phase | Ước lượng |
|---|---|---|
| 1 | D (phần giao diện hộp thoại hết lượt, làm client trước) | 0.5 ngày |
| 2 | A Bảo mật | 1 |
| 3 | B Server thanh toán | 2 |
| 4 | C Mobile thanh toán | 1.5 |
| 5 | D Quota server | 1 |
| 6 | E Giao diện VIP | 2 |
| 7 | F Thông báo | 2 |
| 8 | G Admin | 2 |
| 9 | H Kiểm thử & tài liệu | 1 |
| | **Tổng** | **~13 ngày công** |

## 5. Rủi ro
- IPN không tới localhost → bắt buộc tunnel; URL đổi mỗi lần chạy ngoài gói trả phí → cấu hình lại biến môi trường.
- Sandbox MoMo/VNPay có thể downtime → giữ Demo sau flag để demo.
- Siết rules có thể làm hỏng luồng cũ → test bằng token user thường, giữ bản rollback.
- Lệch múi giờ khi tính reset → luôn tính ở server theo `Asia/Ho_Chi_Minh`.
- Không có Cloud Functions → thông báo hết hạn dựa vào cron Next.js + thông báo local.
- Secret đã hard-code trong repo → phải xoay khóa nếu repo từng được push.

## 6. Tiêu chí nghiệm thu
- [ ] User thường không thể tự đổi gói/quota (đã test với token thật).
- [ ] Thanh toán sandbox MoMo và VNPay kích hoạt gói đúng 1 và 12 tháng, gửi IPN lặp không cộng dồn thêm.
- [ ] Hết quota hiện hộp thoại có giờ reset 00:00 VN và nút nâng cấp.
- [ ] Sau nâng cấp: khung avatar + huy hiệu đổi ngay ở mọi nơi, có thông báo trong hộp thư.
- [ ] Thông báo sắp hết hạn/đã hết hạn xuất hiện đúng lúc.
- [ ] Admin lọc được user theo gói, xem hạn + tổng chi, cấp/thu hồi có nhật ký.
- [ ] Không còn tính năng VIP "ảo" (mọi mục trong bảng gói đều được khoá hoặc đã gỡ).
