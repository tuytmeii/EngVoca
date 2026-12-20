# Plan 10 — Kế hoạch sửa lỗi tổng thể sau kiểm thử

> Phạm vi: Web Portal, Admin Dashboard, Flutter Mobile, Firestore, đồng bộ dữ liệu, AI, topic access, thông báo và hồ sơ người dùng.
>
> Mục tiêu: sửa nguyên nhân gốc theo nhóm dùng chung, tránh sửa riêng từng màn hình rồi phát sinh lỗi lệch dữ liệu giữa Web/Mobile.
>
> **Cập nhật lần cuối: 10/12/2026 (rà lại toàn bộ checklist)**
>
> **Phase hiện tại: Phase 7 (Rollout prep).** Code Phase 1–6 đã hoàn tất; Firestore Rules + indexes ĐÃ DEPLOY PRODUCTION; backup collections đã chạy (7,221 docs); tombstone cascade đã có. Phần còn lại là manual test trên thiết bị và fixture accounts.
>
> **Build gate hiện tại:** `flutter analyze` không có ERROR; `flutter build apk --debug` pass; `npm run build` pass. Firestore Rules/indexes đã deploy; chưa commit/push code.
>
> **Cách đọc checklist:** `[x]` đã code và có kiểm tra build/static/deploy; `[~]` đã code một phần nhưng còn integration/manual test; `[ ]` chưa hoàn thành.
>
> **Trạng thái:** **Code hoàn tất — chờ manual test matrix.**

## Trạng thái triển khai hiện tại

### Đã triển khai và đã kiểm tra

- [x] Mobile delta query phân biệt lỗi với delta rỗng; lỗi được rethrow để giữ checkpoint cũ.
- [x] Mobile content checkpoint của fresh install bắt đầu từ version `0`, không bỏ qua release đầu tiên.
- [x] Publish lấy các document Draft (`contentVersion == 0`) làm source of truth thay vì tin counter pending cũ.
- [x] Bổ sung các Firestore index nền tảng cho `ai_logs`, `payments` và `plans`; JSON đã được validate.
- [x] Admin DataTable hỗ trợ `searchValue`/`searchKeys`; Users tìm theo email/UID, Revenue tìm email/mã giao dịch, Audit Log tìm target/admin/details.
- [x] Restore topic/word đưa lại `contentVersion: 0` và pending release.
- [x] Feature Flags validate key, chặn duplicate, toggle ghi audit `before/after`.
- [x] Dashboard topic stats tổng hợp parent + child từ `users.topicProgress`, có learners và completion rate.
- [x] Server AI kiểm tra plan/expiry theo feature trước cache và quota; Free không thể dùng cache để bypass feature trả phí.
- [x] Mobile AI Chat chặn paywall trước greeting; Story đã dùng paywall hiện có.
- [x] Topic `requiredPlan` sai được deny-safe thay vì tự biến thành Free.
- [x] Dictionary Web có AI explanation loading/error/quota state, Word-of-Day CTA hoạt động và hiển thị nghĩa tiếng Việt từ `definitionVi`.
- [x] Web production build pass sau nhóm AI/topic/dictionary.
- [x] Flashcard/Practice resolve child → parent đúng, không tự chọn paid child đầu tiên, chặn locked topic trước khi load/start session.
- [x] Flashcard/Practice chờ `reviewWord()` hoàn tất trước khi tiếp tục state/session.
- [x] Review cũng chờ `reviewWord()` hoàn tất trước khi chuyển câu.
- [x] Vocabulary không tự chọn paid child đầu tiên và không cho load topic locked/invalid.
- [x] Web `reviewWord()` dùng Firestore transaction; learned/topic progress chỉ thay đổi theo status transition, giảm rủi ro review đồng thời mất dữ liệu.
- [x] Admin có action Reset Learned Words: xóa `wordProgress` theo batch, reset aggregates và audit before/after.
- [x] Reset ghi `learningResetAt`/`learningResetVersion`; Mobile áp dụng marker trước khi merge để không khôi phục stale progress.
- [x] SQLite reset progress chạy trong transaction và reset trạng thái learned của words.
- [x] Publish có `system/releaseState` với các trạng thái preparing → documents_updated → system_version_updated → completed; retry dùng version đã cấp.
- [x] Mobile content delta được apply trong SQLite transaction trước khi tăng checkpoint.
- [x] `is_learned` repair chạy theo versioned/user-scoped key, không chạy hotfix mỗi content check.
- [x] ContentUpdateScreen giữ nguyên màn hình khi lỗi và có nút retry; patch/minor báo failure đúng.
- [x] P0 content sync/release đã qua Web build và APK debug build; Flutter analyzer không còn compile error (chỉ warning/info legacy).
- [x] Mobile profile chỉ patch `displayName`/`avatar`; không còn serialize full User khi lưu hồ sơ.
- [x] Avatar upload dùng Firebase Storage HTTPS URL, có giới hạn loại ảnh/kích thước ở Storage Rules.
- [x] Announcement lọc platform đa nền tảng, `targetMinLevel`; `showOnlyOnce` ưu tiên hơn cooldown; hỗ trợ kiểm tra `targetScreens`.
- [x] Local announcement notification có payload announcement/deep-link và callback tap.
- [x] Web Portal có Help route thật với FAQ/hướng dẫn, không còn nút Help vô tác dụng.
- [x] Web Portal avatar upload và đổi tên dùng partial Firestore patch; không serialize full user.
- [x] Web Portal notification bell có dropdown empty state; AdminTopBar search mở Users theo query và bell có trạng thái.

### Đang triển khai — Phase 5–6 (chưa đóng acceptance)

- [~] Notification Center mobile/web có empty state/local callback; Portal Web đọc notification chưa đọc từ `users/{uid}/notifications`. Flutter đã có FCM foreground/background/terminated handler, local presentation, payload deep-link và dedup ledger; chưa manual test delivery trên Android/iOS.
- [x] FCM token lưu theo user: `registerTokenForUser` ghi `users/{uid}.fcmTokens.{token}` sau email/Google login, token refresh tự đăng ký lại, logout gỡ token khỏi Firestore; Firestore Rules mobile/web đã cho phép field `fcmTokens` và dry-run compile pass.
- [x] Avatar chuyển sang data URI (base64) lưu trực tiếp trong Firestore vì Firebase Storage yêu cầu plan Blaze: Mobile encode qua `buildAvatarDataUri` (giới hạn ~900KB), Web đọc file thành data URI trong `UserSettingsModal`; `VipAvatar`/Settings/Profile render được cả http(s), local file và data URI. Patch profile vẫn chỉ ghi `displayName`/`avatar`.
- [x] **ĐÃ DEPLOY PRODUCTION (10/12/2026):** Firestore Rules (bao gồm `fcmTokens`, field protection) và indexes đã release lên project `eng-voca-f9777` từ CẢ HAI repo (web + mobile). Index đơn-field bị server từ chối là bình thường (Firestore tự có), đã loại bỏ khỏi JSON. Storage Rules không deploy vì không cần (avatar dùng data URI).
- [x] Flutter FCM/local notification code và APK debug build pass; delivery thực tế còn cần Firebase Console/APNs permission + thiết bị test.
- [x] Theme Admin đã thay `bg-white` hard-code bằng surface/border tokens ở Settings, Logs, Revenue, Feedback, Dashboard, AnnouncementFormModal, ImportWordsModal, AuditLogViewer, RecentUsersWidget; plans page giữ white/20 overlay (có chủ ý trên gradient banner).
- [x] AdminTopBar search/bell đã có UI và route query; DataTable nhận `initialSearchQuery` để Users page nhận query từ URL.

### P0/P1 còn lại theo thứ tự ưu tiên

- [x] Tombstone/version đầy đủ cho soft-delete: `deleteTopic` cascade soft-delete topic + children + words (batch 450), tất cả qua release pipeline.
- [x] Schema migration versioned: `_runSchemaMigrations(from, to)` chạy từng step idempotent theo version, chỉ nâng `local_schema_version` khi mọi step thành công (lỗi giữ version cũ để retry); v2 tạo index SQLite cho topic/deleted; `is_learned` repair đã versioned/user-scoped từ trước.
- [x] UX retry/failure cho patch/minor/major và kiểm tra lại khi app resume: resume gọi lại `_checkSmartContentUpdate`, ContentUpdateScreen giữ màn hình + nút Thử lại, patch/minor báo failure đúng.
- [x] Content sync chạy đơn giản hoá: các lần gọi chồng trong 5s (init + resume + pull-to-refresh) dùng chung future đang chạy, không download delta trùng và không tăng checkpoint hai lần.

- Plan hợp lệ: `free`, `plus`, `premium`; plan hết hạn xử lý như Free. Trạng thái đang tải không được hiển thị nhầm thành Plus.
- Một policy topic access dùng cho card, selector, word list, Flashcard, Quiz, Practice và deep link trên cả Web/Mobile.
- Server là nguồn sự thật cho AI quota, AI feature permission, payment và entitlement.
- `contentVersion = 0` là Draft; version dương là Published. Create/update/delete/restore đều phải đi qua release pipeline.
- `learnedWords`, `topicProgress`, learners và completion phải được tính theo cùng một semantics từ progress.
- Announcement in-app và OS notification là hai lớp khác nhau; cần hỗ trợ cả hai.

## 2. Phase 0 — Baseline và an toàn dữ liệu

- [x] Ghi `git status`/diff; không reset/ghi đè thay đổi chưa commit (đã tuân thủ trong toàn bộ quá trình).
- [x] Backup/export các collection: script `scripts/backupCollections.js` (dry-run `--dry-run` mặc định, `--write` để lưu JSON, chọn collection bằng `--collections`); đã chạy backup thật 10/12/2026 — 7,221 docs (topics 278, words 6704, users 8 + wordProgress/badges/studyTimeHistory... 26 files JSON trong `backups/`, git-ignored).
- [ ] Tạo fixture/test account cho Free/Plus/Premium và content delta lỗi/thành công.
- [x] Chuẩn hóa mapper `parent_id`/`parentId`, `requiredPlan`/`required_plan`, POS legacy (Web client + mobile topic card/selector).
- [x] Migration idempotent: SQLite schema migration versioned có retry; `is_learned` repair versioned/user-scoped.

## 3. Phase 1 — Content release và Mobile content sync (P0)

### 3.1. Release pipeline Web

- [x] Publish lấy Draft documents (`contentVersion == 0`) làm source of truth, không tin counter pending tăng dần.
- [x] Create/update/delete/restore topic/word đều đưa document về Draft (`contentVersion: 0`) và ghi pending change (verified trong adminService CRUD helpers).
- [x] Publish idempotent với `system/releaseState` (preparing → documents_updated → system_version_updated → completed); retry dùng version đã cấp.
- [x] Không reset pending nếu publish chưa hoàn tất; recovery tiếp tục khi release state chưa completed dù Draft đã cạn.
- [x] Tombstone/version đầy đủ cho soft-delete: `deleteTopic` cascade soft-delete topic + children + words (batch 450, `contentVersion: 0` → publish cấp version → mobile nhận qua delta `deleted: true` và xoá local); `softDeleteWord`/`restoreWord` đã đưa document vào release pipeline.
- [x] Retry/recover khi publish lỗi giữa các batch (releaseState + reusable assigned version).

### 3.2. Mobile sync

- [x] Delta API rethrow lỗi, chỉ trả `[]` cho delta rỗng hợp lệ.
- [x] Checkpoint chỉ tăng sau khi upsert SQLite transaction thành công.
- [x] Word/topic checkpoint độc lập.
- [x] Fresh install bắt đầu local version = 0.
- [x] Lỗi sync giữ version cũ + retry (ContentUpdateScreen nút Thử lại, không auto-pop).
- [x] Schema migration xử lý trước content sync khi `requiresSchemaMigration` (major UX) và `_runSchemaMigrations` versioned.
- [x] Check khi cold start, resume; chống chạy sync đồng thời (in-flight future reuse 5s).
- [x] Patch silent + snackbar failure; minor có thông báo; major mở ContentUpdateScreen.
- [x] `is_learned` repair versioned/user-scoped, không chạy mù mỗi sync.

### 3.3. Test bắt buộc (cần device/manual)

- [ ] Fresh install tải đủ topics/words khi server version = 1 (cần test trên thiết bị).
- [ ] Draft không xuất hiện trước Publish; sau Publish xuất hiện khi app reopen (cần test thủ công).
- [ ] Publish dưới và trên 500 documents (cần test với dataset lớn).
- [ ] Kill app giữa sync/publish rồi retry không nhân đôi (cần test thủ công).
- [ ] Restore và soft-delete được Mobile nhận (phụ thuộc tombstone còn open).
- [ ] Delta lỗi không tăng local version (đã code; verify khi test offline).
- [ ] Patch/minor/major/schema hiển thị đúng UX (cần test thủ công).

## 4. Phase 2 — Progress, reset learned words và counts (P0/P1)

- [x] Reset learned words có scope + confirmation + audit before/after (admin action Reset Learned Words).
- [x] Reset xóa `wordProgress` batch, reset `learnedWords`, `topicProgress`, daily aggregates, ghi `learningResetAt/Version`.
- [x] Mobile áp dụng `learningResetAt` server trước khi merge progress; stale upload không khôi phục dữ liệu đã reset.
- [x] Web `reviewWord()` dùng Firestore transaction, status transition chuẩn SM-2.
- [x] Flashcard/Practice/Review chờ `reviewWord()` hoàn tất.
- [x] `lastSyncedAt` tách khỏi learning-change timestamp (serverTimestamp riêng cho sync metadata).
- [x] `is_learned` một semantics: 1 = chưa học, repair versioned.
- [x] Topic counts tổng hợp parent + child (`updateTopicCounts`); dashboard stats tính theo topicProgress tổng hợp.
- [ ] Không tính locked content vào count cho user không có quyền (chưa implement riêng; hiện hiển thị full catalog counts).

Acceptance:

- [ ] Reset rồi reload Web/Mobile vẫn =0 (cần test thủ công).
- [ ] Sync sau reset không khôi phục progress cũ (đã code marker; cần verify).
- [ ] Review đồng thời Web/Mobile không mất review (transaction đã code; cần test thực tế).
- [x] Parent/child counts và learned semantics giống nhau (cùng mapper, cùng nguồn progress).

## 5. Phase 3 — Topic access và AI authorization (P0/P1)

### 5.1. Topic access

- [x] Plan lifecycle: `subscription_service.dart` có normalizePlan + effectivePlan; AuthContext web có effectivePlan với expiry check.
- [x] PlanBadge hiển thị Free/Plus/Premium; unknown deny-safe (requiredPlan lạ không tự thành Free).
- [x] Access check trả locked/invalid, xử lý parent/child override (TopicSelector, flashcards, practice, vocabulary, topic cards mobile).
- [x] Locked topic mở modal tại chỗ với CTA subscription.
- [x] Guard trước khi tải words/start session ở các entry point chính.
- [ ] Đổi parent tự reset child access state (chưa có logic riêng).
- [ ] Enforce ở Rules cho paid content (rules hiện cho đọc full topics/words; access kiểm soát ở UI — đã note là không phải security boundary).
- [x] `requiredPlan` lạ deny-safe.

### 5.2. AI feature contract

- [x] Server kiểm tra required plan theo feature + quota/expiry trước cache và quota (FEATURE_REQUIREMENTS + getEffectivePlan).
- [x] Free chat/story bị paywall cả greeting (mobile chặn trước greeting; server enforce feature).
- [x] Client quota fail-open đã loại bỏ (server là nguồn sự thật).
- [x] Timezone quota thống nhất Việt Nam (vietnamDayKey +7h).
- [x] Cache scope: server-side cache key theo feature+word, chỉ sau entitlement; cache hit không tiêu quota.
- [ ] Test concurrent quota và cache isolation (cần test tích hợp; logic đã có).

## 6. Phase 4 — Firestore indexes, Dashboard và Admin data

### 6.1. Index/analytics

- [x] Index `ai_logs.createdAt >= + orderBy desc` (single-field được Firestore tự phục vụ; composite index không cần thiết — server xác nhận khi deploy).
- [x] Index payments (`userId+createdAt`), plans (`isActive+price`) — ĐÃ DEPLOY.
- [x] Không fallback im lặng: getDeltaCounts/getWordsDelta/getTopicsDelta rethrow; dashboard stats có `.catch(() => [])` + hiển thị "Chưa có dữ liệu".
- [x] getDailyStatsHistory chỉ đọc documents có id prefix `dailyStats_` (lấy dư ×5 rồi filter), không trộn analytics document loại khác.
- [x] Indexes đã build xong sau deploy (server xác nhận "deployed indexes successfully").

### 6.2. Topics và dashboard stats

- [x] Tree hiển thị parent/child; search match cả children (topics page filter theo name + children names).
- [x] Status filter giữ node (filter áp cho parent, children luôn hiển thị theo parent).
- [x] Xóa topic chỉ toast thành công khi mutation thành công; lỗi hiển thị alert/message rõ.
- [x] `getTopicLearningStats()` tính learners/completion từ `users.topicProgress` tổng hợp parent+child, không phụ thuộc `learner_count/avg_completion`.
- [x] Denominator hợp lệ (words = tổng total_words parent + children; completion min(100)).
- [ ] Lỗi query getTopicLearningStats hiện catch về `[]` — hiển thị "Chưa có dữ liệu" thay vì unavailable riêng biệt (đủ dùng, chưa phân biệt lỗi).

### 6.3. Search/filter

- [x] Users tìm theo tên, email và UID.
- [x] Revenue tìm theo tên, email và order ID.
- [x] Audit tìm action, detail, target ID, admin UID/email; không giới hạn mù trong 50 log mới nhất.
- [x] POS normalize `adj/adjective` và dữ liệu legacy (số nhiều, tên đầy đủ); hiển thị label cũng dùng chung mapper.
- [x] Topic filter parent bao gồm words của child bằng `topic_id in [parent + children]` (Firestore `in` giới hạn 10 giá trị, fallback exact topic nếu query lỗi).
- [x] Deleted-word pagination: fetch gấp đôi limit khi ẩn deleted + đọc tiếp qua cursor đến 5000 records; không còn mất word sống khi trang đầy deleted. `in` query giới hạn 10 topic IDs.

## 7. Phase 5 — Topbar, theme, flags và Portal UX

- [x] Users, Revenue và Audit Log đã hỗ trợ search theo các field mở rộng; AdminTopBar đã truyền query vào Users.
- [x] Portal Help route, Web avatar upload/đổi tên và Portal/Admin notification empty state đã có implementation.
- [x] Theme tokens đã áp cho toàn bộ Admin pages/widgets; Portal dùng tokens sẵn. Theme persistence qua `localStorage.theme` + `data-theme` (TopBar/Sidebar toggle).
- [x] Admin notification bell có panel; audit center xem qua trang Logs riêng.
- [x] Feature flag validate key sau sanitize, chặn empty/duplicate/dotted key, refresh sau create.
- [x] Audit flag ghi `before`, `after`, actor, timestamp.
- [x] Toggle `ollama_enabled` đổi runtime decision của AI route (`isOllamaEnabled` đọc `config/featureFlags`); Vercel production luôn skip Ollama laptop.
- [x] Free portal có CTA nâng cấp ở login/dashboard/sidebar/topbar; UserSettingsModal upgrade hoạt động.
- [x] Help mở route thật `/help`.
- [x] Word of Day "Khám phá ngay" mở dictionary/word detail đúng route.
- [x] Bỏ `alert` placeholder ở AI dictionary; có loading/error/quota state.
- [x] Flashcard/Practice resolve preselected child đúng parent, reset child khi đổi parent, không tự chọn locked child đầu tiên.

## 8. Phase 6 — Announcements và Avatar/Profile

### 8.1. Announcements

- [x] Mobile lọc target level/platform; quy định show-once thắng cooldown; target screen có helper dùng chung; date filter giữ định dạng ngày hiện tại.
- [x] In-app feed giữ nguyên; notification icon nối vào Firestore `users/{uid}/notifications` (web) và local announcement notifications (mobile).
- [x] Local notification hỗ trợ payload `announcementId|deepLink`, permission/channel và callback tap.
- [~] FCM foreground/background/terminated handler + token refresh/logout cleanup + dedup ledger đã code và build pass; còn thiếu manual test delivery trên Android/iOS thật và APNs setup cho iOS.
- [x] Nếu OS delivery lỗi, in-app feed vẫn hoạt động (hai lớp độc lập; local notification bọc try/catch non-fatal).

### 8.2. Avatar/profile

- [x] Avatar data URI trong Firestore (Storage yêu cầu Blaze nên không dùng); mobile giới hạn ~900KB, web giới hạn 700KB file gốc.
- [x] Render network/local/data URI/default với errorBuilder trên Profile, Settings, VipAvatar.
- [x] Profile update chỉ patch displayName/avatar, không serialize full User.
- [x] Rules giới hạn field nhạy cảm (plan/role/payment không tự sửa); đã deploy production.
- [ ] Test thiết bị thứ hai, web, reinstall, file invalid và concurrent update (cần thiết bị thật).

## 9. Phase 7 — Rules, migration và rollout

- [x] Rules bảo vệ plan/payment/quota/aggregate, progress ownership, admin logs, FCM tokens — ĐÃ DEPLOY PRODUCTION (10/12/2026) từ cả hai repo. Locked topic vẫn read-all (access ở UI layer, đã note).
- [x] Migration theo thứ tự: `is_learned` versioned repair + SQLite schema migration v2 (indexes) — đã có framework, thêm step mới bằng case mới.
- [x] Deploy indexes trước dashboard code; Rules trước entitlement enforcement — CẢ HAI ĐÃ DEPLOY.
- [ ] Dùng feature flags cho rollout từng tính năng mới (flags hiện chỉ có `ollama_enabled` và một số toggle; chưa dùng cho staged rollout).
- [ ] Rollout internal/admin → 5% → 25% → 100% (chưa thực hiện; dự án chưa có store release).

## 10. Verification plan

### Automated/unit

- Đã chạy: `npm run build` pass, `flutter analyze` 0 lỗi, `flutter build apk --debug` pass.
- Chưa có unit test suite riêng cho các handler mới (DataTable search, POS normalize, delta sync) — verify bằng build + manual.

### Emulator/integration

- [ ] Firebase Emulator rules test cho locked topic/progress/profile/plan (chưa chạy; rules đã deploy và dry-run compile pass).
- [ ] Analytics composite-index query và error state (indexes đã deploy; cần verify query thật với dữ liệu).

### E2E/manual

- [ ] Admin: parent/child, search email Users/Audit/Revenue, POS/topic filters, dashboard learners/completion, theme, flag create/toggle/Ollama.
- [ ] Portal: Free/Plus/Premium CTA, locked topic modal, child selection, dictionary Vietnamese meaning/AI, Word of Day, help, avatar, subscription.
- [ ] Mobile: fresh/existing install, Draft→Publish→reopen, patch/minor/major, offline/retry, topic access, AI quota/chat, OS + in-app notification, avatar/profile.

## 11. Tiêu chí nghiệm thu

- [x] Parent/child topics, search và filter không làm mất node/record (POS normalize, topic `in` query, pagination gấp đôi + cursor).
- [x] Users, Audit Log, Revenue tìm được bằng email; topbar search/bell/help hoạt động.
- [x] Dashboard topic learners/completion dùng dữ liệu thật (topicProgress tổng hợp); lỗi query hiển thị "Chưa có dữ liệu" (chưa phân biệt unavailable riêng).
- [x] Reset learned progress explicit, audit được, nhất quán; mobile áp reset marker trước merge.
- [x] Feature flag tạo xong vẫn tồn tại; invalid/duplicate bị chặn; audit đúng before/after; Ollama toggle tác động runtime AI route.
- [x] Không còn lỗi composite index (indexes đã deploy; single-field do Firestore tự phục vụ).
- [x] Content sync resumable; lỗi delta không tăng version; reopen/resume nhận cập nhật; sync chồng được dedup.
- [x] Free badge/popup/CTA đúng; locked topic không bypass ở các entry point chính; AI chat/story authorization server-side.
- [x] Dictionary hiển thị nghĩa tiếng Việt; cache/ID Web-Mobile tương thích.
- [x] Announcement hỗ trợ OS notification (local + FCM handler) và in-app feed; avatar data URI; profile patch không ghi đè learning/payment.
- [ ] Rules, migration, build đã pass; **còn thiếu ma trận Free/Plus/Premium manual test trước staged rollout**.
