# Kế hoạch & checklist dự án EngVoca

| File | Nội dung |
|---|---|
| `00-plan-analysis.md` | Phân tích plan ban đầu |
| `01-upgrade-plan.md` | Kế hoạch nâng cấp tổng thể (Phase 1–3) |
| `02-admin-report.md` | Báo cáo trang admin |
| `03-phase1-vip-progress.md` | Tiến độ Phase 1: hệ thống VIP |
| `04-todo-test-checklist.md` | Checklist việc cần làm & test sau (Phase 1, 2, 3) |
| `08-topic-access-vip-plan.md` | Plan phân quyền chủ đề Free / Plus / Premium |
| `10-full-project-bug-fix-plan.md` | Kế hoạch sửa lỗi tổng thể sau kiểm thử: sync/release, progress, topic access, AI, Admin, UX, notifications và profile |

**Cập nhật 10/12/2026 — Plan 10:** **CODE HOÀN TẤT.** Phase 1–6 xong toàn bộ phần code: release/sync pipeline, progress/reset, topic access, AI authorization, Admin search/theme/stats, announcements + FCM + token theo user, avatar data URI. Firestore Rules + indexes **đã deploy production**; backup 7,221 docs đã chạy; tombstone cascade cho delete topic đã có. Build gates: `flutter analyze` 0 lỗi, APK debug pass, Next.js build pass. Còn lại: manual test trên thiết bị (Free/Plus/Premium matrix, FCM delivery, fixture accounts) và commit/push.