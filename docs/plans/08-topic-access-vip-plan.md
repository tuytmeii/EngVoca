# Plan 08 — Phân quyền chủ đề Free / Plus / Premium

> Mục tiêu: hiển thị toàn bộ chủ đề nhưng khóa chủ đề theo gói; user Free/Plus thấy rõ chủ đề cần nâng cấp và được dẫn thẳng tới màn hình thanh toán.
>
> Trạng thái: **Plan đã tạo — chưa seed dữ liệu và chưa triển khai UI**.

## 1. Quyết định sản phẩm

### Gói và quyền truy cập

| Gói | Quyền truy cập chủ đề |
|---|---|
| Free | 5 chủ đề Free được cấu hình trong Firestore |
| Plus | Tất cả chủ đề Free + Plus |
| Premium | Tất cả chủ đề Free + Plus + Premium |

- Chủ đề vẫn hiển thị trong danh sách dù bị khóa.
- Chủ đề bị khóa có badge `PLUS` hoặc `PREMIUM` và icon khóa.
- Bấm chủ đề bị khóa không được mở Flashcard/Quiz; hiển thị Paywall Dialog.
- Paywall có hai nút: `Nâng cấp ngay` và `Để sau`.
- `Nâng cấp ngay` mở màn chọn gói, sau đó đi thẳng vào VNPay.
- Gói hiện tại và ngày hết hạn phải được đọc từ entitlement server/Firestore, không đọc từ dữ liệu local cũ.

## 2. Schema Firestore

Thêm field vào từng document:

```text
topics/{topicId}
  requiredPlan: "free" | "plus" | "premium"
```

Quy tắc tương thích:

- Thiếu `requiredPlan` → mặc định `free`.
- Giá trị lạ → mặc định `free` và ghi log khi seed/kiểm tra.
- Không đổi `plan` của user trong client.
- `users/{uid}.plan` vẫn do server/IPN quản lý.

## 3. Phân loại topic ban đầu

Chưa ghi dữ liệu cho tới khi xem dry-run. Script sẽ:

1. Đọc toàn bộ topics, sort theo `order_index`.
2. Giữ nguyên `requiredPlan` nếu document đã có.
3. Với topic chưa có field:
   - 5 topic cha đầu tiên theo `order_index` → `free`.
   - Các topic còn lại → `plus`.
   - Admin có thể đổi một số topic quan trọng → `premium` sau dry-run.
4. Không tự động xóa hoặc sửa tên/topic.
5. In bảng:

```text
id | parent | name | order | currentRequiredPlan | proposedRequiredPlan
```

### Script dự kiến

```text
engvoca-web-main/scripts/seed-topic-access.mjs
```

Lệnh dry-run:

```powershell
cd F:\ENG\engvoca-web-main
node scripts/seed-topic-access.mjs --dry-run
```

Lệnh ghi dữ liệu chỉ chạy sau khi đã kiểm tra bảng:

```powershell
node scripts/seed-topic-access.mjs --apply
```

Script dùng Firebase Admin SDK, không dùng client credential và không chạy từ mobile.

## 4. Mobile cần làm

### Model và local DB

- [ ] `Topic` thêm `requiredPlan`.
- [ ] `Topic.fromMap()` đọc `requiredPlan` và fallback `free`.
- [ ] SQLite migration thêm `required_plan`.
- [ ] Sync topic lưu `requiredPlan`.

### UI

- [ ] `TopicCard` hiển thị badge:
  - Free: không khóa.
  - Plus: `🔒 PLUS`.
  - Premium: `🔒 PREMIUM`.
- [ ] `ChildTopicCard` hiển thị cùng badge.
- [ ] Chủ đề khóa vẫn hiển thị ảnh, tên, số từ và mô tả.
- [ ] Màu badge theo gói:
  - Plus: xanh/tím.
  - Premium: vàng.

### Enforcement

- [ ] Tạo helper dùng `SubscriptionService.canAccessTopic()`.
- [ ] Kiểm tra trước khi mở:
  - `SubTopicScreen`.
  - `TopicWordListScreen`.
  - `FlashcardScreen`.
  - Quiz/Practice từ topic.
- [ ] Nếu bị khóa: mở `PaywallDialog` với required plan.
- [ ] Không preload hoặc bắt đầu bài học trước khi check quyền.
- [ ] Khi thanh toán hoàn tất: refresh plan và unlock topic ngay.

### Popup nhắc nâng cấp khi mở app

- [ ] Chỉ hiện sau khi AuthWrapper/Home đã load xong.
- [ ] Chỉ áp dụng cho Free.
- [ ] Không hiện nếu đang mở payment result/pending dialog.
- [ ] Lưu key SharedPreferences:

```text
vip_upgrade_prompt_last_date = yyyy-MM-dd
```

- [ ] Mỗi ngày chỉ hiện một lần.
- [ ] Nút `Nâng cấp ngay` → SubscriptionScreen.
- [ ] Nút `Để sau` → đóng popup.
- [ ] Sang ngày mới được hiện lại.

## 5. Web cần làm

### Data và helper

- [ ] `getTopics()` giữ field `requiredPlan`.
- [ ] Tạo helper `canAccessTopic(topic, effectivePlan)`.
- [ ] Dùng `AuthContext.effectivePlan`.
- [ ] Plan hết hạn được xem là Free.

### UI

- [ ] `TopicAccessBadge` dùng chung.
- [ ] TopicSelector hiển thị badge Plus/Premium.
- [ ] Vocabulary page giữ toàn bộ catalog, không lọc mất topic khóa.
- [ ] Flashcards page hiển thị locked state.
- [ ] Nút Flashcard/Practice của topic khóa mở `/subscription` hoặc paywall.
- [ ] Dashboard topic cards hiển thị khóa nếu có.

### Popup web

- [ ] Free user thấy popup sau khi login vào portal.
- [ ] Lưu `engvoca_vip_prompt_last_date` trong localStorage.
- [ ] Mỗi ngày chỉ hiện một lần.
- [ ] Không hiện ở `/subscription`, `/payment-result`, `/login`.
- [ ] Nâng cấp ngay → `/subscription`.

## 6. Admin

- [ ] Topic form thêm dropdown `Gói yêu cầu`:
  - Free
  - Plus
  - Premium
- [ ] Topic tree hiển thị badge gói.
- [ ] Bộ lọc theo `requiredPlan`.
- [ ] Thống kê số topic theo từng gói.
- [ ] Không cho Editor/Admin sửa field nhạy cảm user plan; chỉ sửa metadata topic theo quyền topic hiện tại.

Files chính:

```text
engvoca-web-main/src/app/(admin)/admin/topics/page.js
engvoca-web-main/src/components/admin/TopicFormModal.jsx
engvoca-web-main/src/lib/adminService.js
```

## 7. Thứ tự triển khai

1. [ ] Chạy dry-run phân loại topic.
2. [ ] Kiểm tra danh sách 5 topic Free và topic Plus/Premium.
3. [ ] Apply `requiredPlan` bằng Admin SDK.
4. [ ] Cập nhật Topic model + SQLite mobile.
5. [ ] Tạo TopicAccessBadge và cập nhật TopicCard/ChildTopicCard.
6. [ ] Thêm enforcement trước navigation.
7. [ ] Thêm popup nâng cấp mobile/web.
8. [ ] Thêm dropdown phân loại topic trong Admin.
9. [ ] Test Free/Plus/Premium/expired.
10. [ ] Deploy rules nếu có thay đổi rules.
11. [ ] Build APK và deploy web.

## 8. Ma trận nghiệm thu

| Tình huống | Kết quả mong đợi |
|---|---|
| Free mở topic Free | Được học bình thường |
| Free mở topic Plus | Badge khóa + Paywall |
| Free mở topic Premium | Badge khóa + Paywall Premium |
| Plus mở topic Free | Được học |
| Plus mở topic Plus | Được học |
| Plus mở topic Premium | Badge khóa + Paywall Premium |
| Premium mở mọi topic | Được học |
| Gói hết hạn | Effective plan về Free |
| Bấm Nâng cấp ngay | Mở màn gói và thanh toán |
| Bấm Để sau | Đóng Paywall |
| Free mở app lần đầu trong ngày | Hiện popup nâng cấp |
| Free mở app lần 2 trong cùng ngày | Không hiện lại |
| Free mở app ngày hôm sau | Hiện lại popup |
| Admin đổi requiredPlan | Mobile/Web cập nhật sau refresh |

## 9. Gợi ý mở rộng

- Thêm preview quyền truy cập trong Admin trước khi apply.
- Hiển thị `Còn X chủ đề miễn phí` trên trang chủ.
- Ghi analytics khi user bấm topic khóa hoặc Paywall.
- Sau upgrade hiển thị animation mở khóa các topic mới.
- Không dùng chữ “AI không giới hạn” nếu Premium vẫn có soft cap server; dùng “hạn mức Premium cao” hoặc hiển thị soft cap phù hợp.
