# Plan 11 — Kế hoạch kiểm tra & sửa lỗi theo checklist người dùng

> Phạm vi: Web Admin (`engvoca-web-main`), Web Portal (`engvoca-web-main`), Flutter Mobile (`engvoca-main`), API Routes & Firestore.
>
> Nguyên tắc: Chốt rõ nguyên nhân gốc và hành vi mong muốn trước khi sửa code; dùng component dùng chung cho modal/thông báo để đồng nhất UI.

---

## 1. Admin Dashboard

### 1.1. Trang Chủ đề (`/admin/topics`) — Bỏ thông báo mặc định trình duyệt khi xoá
- **Hiện trạng:** [topics/page.js](file:///f:/ENG/engvoca-web-main/src/app/(admin)/admin/topics/page.js#L53-L76) đang gọi `window.alert(...)` (khi chủ đề còn con / còn từ vựng / lỗi save/xoá) và `window.confirm(...)` (xác nhận xoá).
- **Kế hoạch sửa:**
  - Dùng lại [ConfirmDialog.jsx](file:///f:/ENG/engvoca-web-main/src/components/admin/ConfirmDialog.jsx) cho bước xác nhận xoá chủ đề (`deleteTarget`, `deleteLoading`).
  - Thay `alert(...)` bằng banner/modal thông báo giao diện đồng bộ Admin UI (hiển thị thông báo lỗi/cảnh báo rõ ràng khi chủ đề còn chủ đề con hoặc còn từ vựng, hoặc toast thành công sau khi xoá).

### 1.2. Audit Log (`/admin/logs`) — Sửa lỗi tìm kiếm (`Runtime TypeError`)
- **Nguyên nhân:** Trong [logs/page.js](file:///f:/ENG/engvoca-web-main/src/app/(admin)/admin/logs/page.js#L81-L82), case `PUBLISH_RELEASE` của `getDetailText(action, details)` trả về `details.summary`, nhưng trên Firestore `details.summary` là một **Array** (không phải String). Khi tìm kiếm, dòng 139 gọi `getDetailText(...).toLowerCase()` gây lỗi `TypeError: getDetailText(...).toLowerCase is not a function`.
- **Kế hoạch sửa:**
  - Chuẩn hoá `getDetailText()` luôn trả về `String` an toàn ở mọi nhánh (vd: `Array.isArray(details.summary) ? details.summary.join(", ") : String(details.summary || "")`, fallback `String(...)`).
  - Bọc `String(...).toLowerCase()` an toàn trong `filteredLogs` và `ACTION_MAP[log.action]`.
  - Tách `adminNames` khỏi dependency array của `useCallback(loadLogs)` (dùng ref kiểm tra UID đã resolve) để tránh fetch lại danh sách log thừa khi `adminNames` cập nhật.

### 1.3. Feature Flags (`/admin/flags`) — Sửa tạo Flag mới bị mất & Không tắt được Local AI
- **Nguyên nhân:** Trong [adminService.js](file:///f:/ENG/engvoca-web-main/src/lib/adminService.js#L1428-L1461), `toggleFeatureFlag` và `createFeatureFlag` dùng `setDoc(doc(db, "config/featureFlags"), { [`flags.${key}`]: ... }, { merge: true })`. Trong Firestore Web SDK, `setDoc` **không** phân giải dot-notation thành nested map mà ghi thẳng thành field tên `"flags.<key>"` ở root document. Do đó:
  - Flag mới tạo bị ghi ra ngoài `flags`, giao diện đọc `data.flags` nên "tạo xong mất tiêu".
  - Tắt `ollama_enabled` ghi `"flags.ollama_enabled.enabled": false` ở root, trong khi `flags.ollama_enabled.enabled` bên trong vẫn là `true`.
- **Kế hoạch sửa:**
  - Sửa `createFeatureFlag` và `toggleFeatureFlag` ghi đúng nested object: `{ flags: { [key]: ... }, updatedAt, updatedBy }` với `setDoc(..., { merge: true })` (và dùng `deleteField()` / dọn các key rác `"flags.*"` ở root nếu còn tồn tại từ trước).
  - Trong [api/ai/route.js](file:///f:/ENG/engvoca-web-main/src/app/api/ai/route.js#L74-L94): rút ngắn `flagsCache` TTL từ `60_000` xuống `5_000` ms (5 giây) để thay đổi bật/tắt `ollama_enabled` có hiệu lực gần như ngay lập tức.

### 1.4. Lỗi Firestore Index (`collectionGroups` / `__name__`)
- **Kiểm tra:** Lỗi xuất hiện ở log dev server cũ (`adminService.js:412`). Hiện tại [adminService.js](file:///f:/ENG/engvoca-web-main/src/lib/adminService.js#L474-L494) đã đổi `getDailyStatsHistory` sang `getDoc` từng document ngày (`dailyStats_YYYY-MM-DD`), không còn query cần composite index đó.
- **Kế hoạch kiểm tra:** Rà lại toàn bộ query trong `adminService.js`, `firestoreService.js` và `firebase_service.dart` khi chạy test để đảm bảo không phát sinh lỗi index mới.

---

## 2. Mobile & Admin — Cơ chế cập nhật dữ liệu sau Publish

### 2.1. Giải thích phân loại cập nhật Lớn / Vừa / Nhỏ hiện tại trong code
Hiện tại trong [sync_service.dart](file:///f:/ENG/engvoca-main/lib/services/sync_service.dart#L714-L789) và [home_screen.dart](file:///f:/ENG/engvoca-main/lib/screens/home_screen.dart#L387-L479), sau khi lấy `deltaWords` và `deltaTopics` (`totalChanges = deltaWords + deltaTopics`), app chia làm 3 mức:

| Mức độ (`UpdateUXType`) | Điều kiện hiện tại | Trải nghiệm trên Mobile |
|---|---|---|
| **Nhỏ (`patch`)** | `1 <= totalChanges < 20` **và** `deltaTopics <= 5` | **Chạy ngầm** không hiện `ContentUpdateScreen`, tự tải delta và reload danh sách chủ đề. |
| **Vừa (`minor`)** | `20 <= totalChanges <= 100` **và** `deltaTopics <= 5` | Hiện **Snackbar** xanh *"Đang cập nhật dữ liệu học tập..."* rồi báo *"✅ Dữ liệu học tập đã được cập nhật"*. |
| **Lớn (`major`)** | `totalChanges > 100` **hoặc** `deltaTopics > 5` **hoặc** `serverSchemaVersion > localSchemaVersion` | Mở **toàn màn hình `ContentUpdateScreen`** (*"Đang tải từ vựng mới..."* -> *"Dữ liệu học tập đã sẵn sàng!"*). |

### 2.2. Vì sao thêm 1 chủ đề + Publish rồi thoát app vào lại không tự cập nhật?
1. **Throttle 30 phút (`_lastContentCheckKey`)**: Trong [sync_service.dart](file:///f:/ENG/engvoca-main/lib/services/sync_service.dart#L721-L727), nếu vừa mở app trong 30 phút gần nhất, lần mở app lại tiếp theo (`force = false`) **bỏ qua không kiểm tra** `system/contentVersion` nên không biết Admin vừa Publish.
2. **Ngưỡng `patch`**: Thêm 1 chủ đề (`totalChanges == 1`) rơi vào `patch` nên không mở `ContentUpdateScreen` (mà lại bị rào cản #1 chặn luôn cả chạy ngầm trong 30 phút).

### 2.3. Lựa chọn phương án sửa (chờ xác nhận từ bạn)
- **Điểm chung chắc chắn sửa:** Bỏ throttle 30 phút khi mở app lại (`HomeScreen.initState` truyền `force: true` khi kiểm tra version `system/contentVersion` — chỉ tốn 1 Firestore Read nếu không có bản mới; riêng `didChangeAppLifecycleState(resumed)` giữ throttle nhẹ 60 giây để tránh gọi liên tục khi chuyển app).
- **Lựa chọn UX hiển thị:**
  - **Phương án A (Hiển thị rõ ràng mỗi khi Admin Publish):** Cứ có `totalChanges > 0` (dù chỉ thêm 1 chủ đề hay 1 từ) đều mở **`ContentUpdateScreen`** -> user thấy ngay màn hình cập nhật dữ liệu sau mỗi lần Admin Publish. (Hoặc quy định: **Nhỏ** chỉ cập nhật ngầm khi chỉ sửa 1–5 từ vựng nhỏ, còn có thay đổi chủ đề hoặc >= N thay đổi là mở `ContentUpdateScreen`).
  - **Phương án B (Theo ngưỡng Lớn / Nhỏ như bảng trên):** Giữ phân loại Nhỏ (ngầm + snackbar thông báo đã cập nhật) / Vừa (Snackbar tiến trình) / Lớn (>100 thay đổi hoặc >5 topic mở `ContentUpdateScreen`), nhưng **bỏ chặn 30 phút** khi mở app để thêm 1 chủ đề là app tự tải và hiện ngay không cần bấm Đồng bộ.

---

## 3. Thông báo nhà phát hành & Nút chuông (Mobile + Web)

### 3.1. Mobile — Thông báo lần lượt & Hộp thư thông báo
- **Files:** [home_screen.dart](file:///f:/ENG/engvoca-main/lib/screens/home_screen.dart), [system_config_service.dart](file:///f:/ENG/engvoca-main/lib/services/system_config_service.dart), [notification_service.dart](file:///f:/ENG/engvoca-main/lib/services/notification_service.dart).
- **Kế hoạch sửa:**
  1. **Hàng đợi Modal tuần tự (Sequential Modal Queue) ở `HomeScreen`:**
     - Gộp việc hiển thị **Popup mua gói (Free)** và **các Announcement popup/bottom_sheet** vào chung một bộ điều phối hàng đợi tuần tự (`_processModalQueue()`), có cờ khóa `_isAnyModalOpen`.
     - Đóng modal thứ 1 xong mới chờ một nhịp ngắn (~250ms) rồi mở modal thứ 2 -> không bao giờ hiện đè lên nhau.
  2. **Thông báo hệ thống điện thoại & bỏ xếp chồng banner ở đầu trang chủ:**
     - Khi `SystemConfigService` nhận được announcement mới đang active (phù hợp platform & level, chưa từng báo), gọi `NotificationService.instance.showAnnouncement(...)` (có dedup `_claimDelivery`) để đẩy thông báo lên thanh trạng thái điện thoại.
     - Không xếp chồng nhiều banner ở đầu Home nữa; các thông báo dạng banner/tin tức được gom vào **Hộp thư thông báo** (hoặc chỉ hiện tối đa 1 banner mới nhất chưa đọc nếu cần, ưu tiên hộp thư + OS notification theo yêu cầu).
  3. **Nút chuông thông báo trên Mobile (`HomeScreen`):**
     - Thay `onPressed: () {}` thành mở **Hộp thư thông báo (Notification Inbox BottomSheet/Screen)**:
       - Hiển thị danh sách thông báo nhà phát hành (`announcements` active) và thông báo cá nhân (`users/{uid}/notifications`).
       - Hiển thị badge chấm đỏ / số lượng chưa đọc trên icon chuông.
       - Bấm vào thông báo sẽ đánh dấu đã đọc (`SharedPreferences` cho announcement, Firestore `read: true` cho user notification) và mở `deepLink` hoặc dialog chi tiết nội dung.

### 3.2. Web Portal & Web Admin — Nút chuông thông báo
- **Web Portal ([TopBar.jsx](file:///f:/ENG/engvoca-web-main/src/components/portal/TopBar.jsx)):**
  - Ngoài `users/{uid}/notifications`, đọc thêm `announcements` (`isActive == true`, lọc `deleted != true`, `targetPlatform` phù hợp `web`/`all`, khoảng ngày hiệu lực, `targetMinLevel`).
  - Quản lý trạng thái đã đọc (`localStorage` theo `uid` cho `announcements` + `updateDoc` `read: true` cho `users/{uid}/notifications`).
  - Hiển thị badge số thông báo chưa đọc; bấm vào item để xem nội dung/điều hướng `deepLink` và đánh dấu đã đọc; có nút *"Đánh dấu tất cả đã đọc"*.
- **Web Admin ([AdminTopBar.jsx](file:///f:/ENG/engvoca-web-main/src/components/admin/AdminTopBar.jsx)):**
  - Hiển thị cảnh báo quản trị thực tế (Draft chờ Publish từ `system/pendingRelease`, số Feedback trạng thái `new`) kèm link bấm mở thẳng `/admin/settings` hoặc `/admin/feedback`.

---

## 4. Popup mua gói tài khoản Free (Mobile + Web)

### 4.1. Yêu cầu hành vi
- Xuất hiện **mỗi lần đăng nhập và mở app/web** đối với tài khoản gói `free` (sau khi xác định xong `effectivePlan == "free"`).
- Trong popup có đủ 3 hành động:
  1. **Nút nâng cấp / Xem gói:** Chuyển tới `SubscriptionScreen` (Mobile) hoặc `/subscription` (Web).
  2. **Nút "Nhắc lại sau":** Ghi nhận ngày hôm nay theo `uid` (`vip_upgrade_snooze_date_${uid}`) -> hôm nay không nhắc nữa, **ngày mai mới nhắc lại** (mỗi ngày 1 lần cho tài khoản đó).
  3. **Nút `X` (đóng):** Chỉ đóng trong phiên hiện tại (không ghi snooze ngày) -> lần mở app/đăng nhập lại tiếp theo sẽ hiện lại.
- Giao diện popup được thiết kế hoàn chỉnh (card gradient/icon vương miện, nêu quyền lợi chính của Plus/Premium) thay cho `AlertDialog` thô trước đây.

### 4.2. Triển khai
- **Mobile:**
  - Tạo widget `UpgradePromptDialog` (hoặc nâng cấp trong [home_screen.dart](file:///f:/ENG/engvoca-main/lib/screens/home_screen.dart#L128-L160)).
  - Chờ `_subscriptionService.getCurrentPlan()` tải xong mới đưa vào hàng đợi modal của `HomeScreen`.
  - Check snooze theo key `vip_upgrade_snooze_date_${uid}`.
- **Web Portal:**
  - Tạo component `UpgradePromptModal.jsx` và gắn vào [PortalGuard](file:///f:/ENG/engvoca-web-main/src/app/(portal)/layout.js) (chỉ hiện 1 lần mỗi phiên `sessionStorage` khi vào portal ở gói `free`, trừ khi user bấm *"Nhắc lại sau"* lưu snooze theo ngày + `uid` vào `localStorage`; khi chuyển sang trang `/subscription` thì tự ẩn).

---

## 5. Mobile — Sửa lỗi Luyện tập hiển thị số từ đã học = 0

- **Nguyên nhân:**
  1. `tuyetmei24@gmail.com` có 342 `wordProgress` trên Firestore, trong đó 187 từ ở `status == 1`, nhưng [sync_service.dart](file:///f:/ENG/engvoca-main/lib/services/sync_service.dart#L507) chỉ `markWordAsLearned` khi `repetition > 0 || status >= 2`.
  2. [auth_service.dart](file:///f:/ENG/engvoca-main/lib/services/auth_service.dart#L270-L290) không xoá/scope key sync theo `uid` khi logout, và `login()`/`signInWithGoogle()` gọi `downloadProgress` với `deltaOnly: true` nên có thể bỏ qua dữ liệu cũ khi chuyển tài khoản hoặc DB local mới.
  3. [database_helper_mobile.dart](file:///f:/ENG/engvoca-main/lib/db/database_helper_mobile.dart#L1743-L1756) (`getLearnedWordsCountByTopic` và `getLearnedWordsByTopics`) chỉ lọc `w.is_learned = 0` mà không đối chiếu thêm `user_word_progress.status > 0`.
- **Kế hoạch sửa:**
  1. Trong `sync_service.dart`:
     - Đánh dấu `markWordAsLearned` cho mọi record có `cloudProgress.status > 0 || cloudProgress.repetition > 0`.
     - Scope các key `SharedPreferences` theo `userId` (`last_sync_timestamp_$userId`, `sync_v5_migrated_$userId`), giữ fallback đọc key cũ nếu cần.
     - Sau khi `downloadProgress` xong, đồng bộ lại `words.is_learned` trong 1 transaction từ `user_word_progress` (`status > 0` -> `is_learned = 0`, ngược lại `1`) trước khi `updateTopicCounts()`.
  2. Trong `auth_service.dart`:
     - Khi `login` / `signInWithGoogle`, nếu bảng `user_word_progress` local đang trống thì bắt buộc tải `downloadProgress(uid, deltaOnly: false)`.
  3. Trong `database_helper_mobile.dart`:
     - Cập nhật `getLearnedWordsCountByTopic()` và `getLearnedWordsByTopics()` đếm theo `w.is_learned = 0 OR EXISTS (SELECT 1 FROM user_word_progress p WHERE p.word_id = w.id AND p.status > 0)` để luôn chính xác 100%.

---

## 6. Web Portal (Free + Plus + Premium)

### 6.1. Sửa lỗi không chọn được topic con ở Từ vựng
- **File:** [vocabulary/page.js](file:///f:/ENG/engvoca-web-main/src/app/(portal)/vocabulary/page.js#L256-L263)
- **Kế hoạch sửa:** Tìm `const targetTopic = allChildTopics.find((t) => t.id === id);` trước khi kiểm tra `requiredPlan` (thay cho biến `topic` bị thiếu gây `ReferenceError`).

### 6.2. Đồng nhất Modal thông báo nâng cấp gói (Từ vựng, Flashcard, Luyện tập, Từ điển)
- **Tạo component dùng chung:** `src/components/portal/UpgradeTopicModal.jsx` (dùng framer-motion + Tailwind tokens đồng nhất với Portal, hiển thị tên chủ đề/tính năng bị khoá, gói yêu cầu `Plus`/`Premium`, nút **Xem gói nâng cấp** -> `router.push('/subscription')` và nút **Để sau** / **X**).
- **Áp dụng đồng nhất cho:**
  1. **Từ vựng ([vocabulary/page.js](file:///f:/ENG/engvoca-web-main/src/app/(portal)/vocabulary/page.js)):** Khi click vào topic bị khoá, mở `UpgradeTopicModal` thay vì nhảy thẳng `/subscription`.
  2. **Flashcard ([flashcards/page.js](file:///f:/ENG/engvoca-web-main/src/app/(portal)/flashcards/page.js)):** Truyền `onLockedTopic` vào `TopicSelector` để mở `UpgradeTopicModal`, đồng thời thay `alert(...)` ở `startFlashcards` bằng `UpgradeTopicModal`.
  3. **Luyện tập ([practice/page.js](file:///f:/ENG/engvoca-web-main/src/app/(portal)/practice/page.js)):** Truyền `onLockedTopic` vào `TopicSelector` để mở `UpgradeTopicModal`, đồng thời thay `alert(...)` ở lines 213 & 302 bằng `UpgradeTopicModal` (và thay `alert(...)` khi thiếu 4 từ bằng modal/toast gọn gàng).
  4. **Từ điển ([dictionary/page.js](file:///f:/ENG/engvoca-web-main/src/app/(portal)/dictionary/page.js) + [api/ai/route.js](file:///f:/ENG/engvoca-web-main/src/app/api/ai/route.js)):**
     - Trên Web Dictionary: khi user ở gói `free` bấm nút **✨ AI giải thích chi tiết**, mở `UpgradeTopicModal` thông báo tính năng cần gói Plus/Premium (bấm OK/Xem gói sẽ sang `/subscription`).
     - Trên server (`/api/ai`): dùng feature key riêng `dictionary_explain` (hoặc cấu hình trong `FEATURE_REQUIREMENTS`) yêu cầu gói `plus` để chặn cả API phía server mà không làm hỏng nút `usage` ở màn hình học từ vựng khác nếu cần giữ `usage` cho Free.

---

## 7. Kế hoạch kiểm tra sau khi sửa
1. **Web (`engvoca-web-main`):**
   - `npm run build` / `npm run lint` pass không lỗi.
   - Test thực tế trên localhost:3000: Admin (Topics delete dialog, Audit Log search, Feature Flags create + toggle `ollama_enabled`), Web Portal (Free + Plus/Premium: popup mua gói khi đăng nhập, nút Nhắc lại sau / X, chọn topic con ở Vocabulary, modal khoá topic ở Vocabulary/Flashcards/Practice, nút AI giải thích chi tiết ở Dictionary cho Free vs Plus, nút chuông thông báo).
2. **Mobile (`engvoca-main`):**
   - `flutter analyze` không lỗi.
   - Build APK / chạy kiểm tra: sync `wordProgress` (luyện tập hiện đủ số từ đã học), mở lại app sau khi Admin Publish, popup mua gói (Nhắc lại sau 1 lần/ngày & nút X), thông báo lần lượt không chồng đè, thông báo điện thoại + nút chuông hộp thư thông báo.
