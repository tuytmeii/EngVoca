# 📋 BÁO CÁO TÍNH NĂNG ADMIN DASHBOARD — EngVoca

> **Dự án:** EngVoca — Ứng dụng học từ vựng tiếng Anh đa nền tảng  
> **Module:** Admin Dashboard (Web Portal)  
> **Công nghệ:** Next.js 16 + Firebase Firestore  
> **URL:** `http://localhost:3000/admin`  
> **Tài khoản demo:** `tuyetmei24@gmail.com` (Super Admin)

---

## 🏗️ KIẾN TRÚC TỔNG QUAN

### Hệ thống phân quyền RBAC (Role-Based Access Control)

| Vai trò | Quyền hạn |
|---------|-----------|
| **Super Admin** | Toàn quyền — quản lý nội dung, người dùng, hệ thống, phân quyền, cài đặt |
| **Admin** | Quản lý nội dung + người dùng + feedback + thông báo + xem logs |
| **Editor** | Chỉ quản lý nội dung (từ vựng + chủ đề), không xem users/settings |

### Cấu trúc Navigation (Sidebar)

```
📊 Tổng quan
  └── Dashboard

📚 Quản lý Nội dung
  ├── Từ vựng (Vocabulary)
  └── Chủ đề (Topics)

👥 Người dùng & Hệ thống
  ├── Users
  ├── Sync Monitor
  └── Audit Log

💬 Tương tác
  ├── Feedback & Support
  └── Thông báo & Banner

⚙️ Cấu hình
  ├── Feature Flags
  ├── Thùng rác (Trash)
  └── Cài đặt hệ thống (Settings)
```

---

## 📊 1. DASHBOARD — Tổng quan hệ thống

**Route:** `/admin`

### Tính năng:
- **6 thẻ thống kê chính (StatCards):**
  - Tổng Users — Số người dùng đã đăng ký
  - Active hôm nay — Số người dùng hoạt động trong ngày
  - Tổng từ vựng — Tổng số từ trong hệ thống (6,701)
  - Tổng đã học — Tổng số từ người dùng đã học
  - Retention D1 — Tỉ lệ giữ chân ngày 1 (%)
  - Retention D7 — Tỉ lệ giữ chân ngày 7 (%)

- **2 Widget trực tiếp:**
  - **Recent Users** — Danh sách người dùng mới đăng ký gần đây
  - **Top Learners** — Bảng xếp hạng người học tốt nhất

- **4 biểu đồ trực quan (Recharts):**
  - 📈 **Line Chart** — Tăng trưởng từ vựng đã học & Active Users (14 ngày)
  - 🔥 **Bar Chart** — Phân bổ Streak (số ngày học liên tục)
  - 📚 **Horizontal Bar Chart** — Top chủ đề theo số lượng từ
  - ⭐ **Pie Chart (Donut)** — Phân bổ XP (điểm kinh nghiệm)

- **Audit Log Widget** — 10 hành động admin gần nhất

- **Nút Làm mới (Refresh)** — Tải lại toàn bộ dữ liệu Dashboard

---

## 📖 2. QUẢN LÝ TỪ VỰNG

**Route:** `/admin/vocabulary`

### Tính năng:
- **Bảng dữ liệu (DataTable)** hiển thị tất cả từ vựng với các cột:
  - Từ (word + phiên âm)
  - Nghĩa (meaning)
  - Chủ đề (topic)
  - Loại từ (noun/verb/adj/adv/prep/conj/pron/phrase)
  - Độ khó (Dễ → Expert, 5 mức)

- **CRUD đầy đủ:**
  - ➕ **Thêm từ mới** — Modal form với đầy đủ trường (từ, nghĩa, phiên âm, ví dụ, chủ đề, loại từ, độ khó, hình ảnh, audio)
  - ✏️ **Sửa từ** — Chỉnh sửa inline qua modal
  - 🗑️ **Xoá mềm (Soft Delete)** — Từ bị xoá có thể khôi phục
  - ♻️ **Khôi phục từ đã xoá** — Restore từ trong thùng rác

- **Import/Export:**
  - 📥 **Import CSV** — Nhập hàng loạt từ vựng từ file CSV (batch import)
  - 📤 **Export CSV** — Xuất danh sách từ vựng ra file CSV

- **Lọc & Tìm kiếm:**
  - 🔍 Tìm kiếm theo từ
  - 📂 Lọc theo chủ đề (grouped: parent → children)
  - 📊 Lọc theo độ khó (5 mức)
  - 📝 Lọc theo loại từ (8 loại)
  - 👁️ Hiển thị/Ẩn từ đã xoá

- **Thao tác hàng loạt (Bulk Actions):**
  - ☑️ Chọn nhiều từ cùng lúc
  - 🗑️ Xoá hàng loạt

- **Chi tiết từ (Word Detail Drawer):**
  - Slide-in panel hiện chi tiết đầy đủ
  - Nút Previous/Next để duyệt nhanh
  - Nút Sửa / Xoá trực tiếp

- **Phân trang** — 20 từ/trang, có pagination

---

## 📁 3. QUẢN LÝ CHỦ ĐỀ

**Route:** `/admin/topics`

### Tính năng:
- **Cây chủ đề (Topic Tree)** — Hiển thị dạng cây cha-con:
  - Chủ đề gốc (parent) với icon, màu sắc, mô tả
  - Chủ đề con (children) có thể mở rộng/thu gọn
  - Hiển thị số lượng từ trong mỗi chủ đề

- **CRUD:**
  - ➕ **Tạo chủ đề mới** — Có thể chọn chủ đề cha (tạo cây)
  - ➕ **Thêm chủ đề con** — Nút + trực tiếp trên mỗi chủ đề cha
  - ✏️ **Sửa chủ đề** — Tên, mô tả, icon, màu sắc, trạng thái
  - 🗑️ **Xoá chủ đề** — Kiểm tra ràng buộc (không xoá nếu có con/có từ)

- **Sắp xếp thứ tự (Reorder):**
  - ⬆️⬇️ Nút di chuyển lên/xuống cho cả parent và children
  - Cập nhật `order_index` trên Firestore

- **Lọc & Tìm kiếm:**
  - 🔍 Tìm chủ đề theo tên
  - 📋 Lọc theo trạng thái: Published / Draft / Archived

- **Thống kê:** Hiển thị "X chủ đề gốc • Y tổng cộng"

---

## 👥 4. QUẢN LÝ NGƯỜI DÙNG

**Route:** `/admin/users`

### Tính năng:
- **Bảng người dùng** với các cột:
  - User (tên + email + avatar)
  - XP (điểm kinh nghiệm)
  - Streak (chuỗi ngày học)
  - Đã học (số từ)
  - Học gần nhất (ngày)
  - Source (Web 🌐 / Mobile 📱)
  - Role (Admin 🛡️ / User)

- **Tìm kiếm** theo tên hoặc email
- **Export CSV** — Xuất danh sách người dùng
- **Click vào user** → Chuyển đến trang chi tiết

### Trang chi tiết người dùng (`/admin/users/[uid]`)

- **Thông tin tổng quan:**
  - Avatar, tên, email, vai trò
  - Thống kê: Đã học, XP, Streak, Streak cao nhất, Mục tiêu ngày, Level

- **4 Tab dữ liệu:**
  - **Overview** — Tổng quan tiến độ
  - **Word Progress** — Chi tiết từng từ đã học
  - **Quiz History** — Lịch sử làm quiz
  - **Badges** — Huy hiệu đã đạt được

- **Hành động admin:**
  - ✏️ Chỉnh dailyGoal, learningLevel
  - 🔄 Reset Streak
  - 🗑️ Reset toàn bộ tiến độ
  - 🔄 Force Sync

---

## 🔄 5. SYNC MONITOR

**Route:** `/admin/sync`

### Tính năng:
- **4 thẻ thống kê:**
  - Sync gần đây (< 1h)
  - Web source
  - Mobile source
  - Stale (> 24h) — Cảnh báo

- **Bảng theo dõi đồng bộ:**
  - User + Email
  - Thời gian sync gần nhất (với chỉ báo màu: xanh/vàng/đỏ)
  - Nguồn thay đổi cuối (Web/Mobile)
  - Số từ đã học, XP
  - **Stale Warning** — Cảnh báo khi sync quá 24h

- **Hành động:**
  - 🔴 **Force Sync** — Bắt buộc thiết bị đồng bộ lại toàn bộ dữ liệu

---

## 📋 6. AUDIT LOG

**Route:** `/admin/logs`

### Tính năng:
- **Danh sách nhật ký hành động admin** — Ghi lại MỌI thao tác:
  - Tạo/Sửa/Xoá từ vựng
  - Tạo/Sửa/Xoá chủ đề
  - Cập nhật user, đổi vai trò
  - Import hàng loạt
  - Bump version, Publish Release
  - Toggle Feature Flag
  - Tạo/Sửa/Xoá thông báo
  - Cập nhật feedback

- **Bộ lọc nâng cao:**
  - 🏷️ Lọc theo loại hành động (17 loại)
  - 📅 Lọc theo khoảng thời gian (từ ngày - đến ngày)
  - 🔍 Tìm kiếm trong nội dung log
  - 🧹 Nút xoá tất cả bộ lọc

- **Chi tiết log (Expandable Panel):**
  - Thông tin admin thực hiện (tên + UID)
  - Thời gian chính xác
  - Target ID (có nút Copy)
  - **Diff Viewer** — So sánh trước/sau khi sửa (before → after)
  - Thông tin chi tiết bổ sung (key-value)

- **Phân trang** — Tải thêm 50 bản ghi mỗi lần

---

## 💬 7. FEEDBACK & SUPPORT

**Route:** `/admin/feedback`

### Tính năng:
- **Phân loại ticket theo type:**
  - 🐛 Bug
  - 💡 Góp ý (Suggestion)
  - ⚠️ Từ sai (Wrong Word)
  - ❓ Câu hỏi (Question)

- **Quản lý trạng thái:**
  - 🆕 Mới → 🔄 Đang xử lý → ✅ Đã giải quyết / ❌ Bỏ qua

- **Mức độ ưu tiên:**
  - 🔥 Critical → ⬆️ Cao → ↗️ Trung bình → ⬇️ Thấp

- **SLA Tracking:**
  - Tự động tính thời gian chờ xử lý
  - Chỉ báo màu: xanh (< 3h), vàng (< 24h), cam (< 2d), đỏ (> 2d)

- **Tìm kiếm** theo tiêu đề, nội dung, tên người gửi
- **Badge đếm số ticket mới** (animate pulse)
- **Detail Drawer** — Panel chi tiết + cập nhật trạng thái
- **Soft Delete** — Xoá mềm ticket

---

## 📢 8. THÔNG BÁO & BANNER

**Route:** `/admin/announcements`

### Tính năng:
- **CRUD thông báo đầy đủ:**
  - ➕ Tạo thông báo mới (modal form đầy đủ)
  - ✏️ Sửa thông báo
  - 🗑️ Xoá thông báo

- **Các thuộc tính thông báo:**
  - Tiêu đề, phụ đề, nội dung
  - Loại: Info / Warning / Success / Promotion
  - Template: ℹ️ Info / ⚠️ Warning / ✅ Success / 🎁 Reward / 🔥 Streak / 🔄 Update / 🎉 Event / 💎 Promotion / 🏆 Achievement
  - Chế độ hiển thị: 📋 Banner / 📱 Popup / ⬆️ Bottom Sheet
  - Ngày bắt đầu - kết thúc
  - CTA Button (text + deep link)
  - Priority, Show only once, Dismissible
  - Background gradient (tuỳ chỉnh màu)

- **Trạng thái tự động:**
  - 🟢 Đang hiện — Đang trong thời gian hiệu lực
  - 🟡 Chờ hiện — Chưa đến ngày bắt đầu
  - 🔴 Hết hạn — Đã qua ngày kết thúc
  - ⚫ Đã tắt — isActive = false

---

## 🚩 9. FEATURE FLAGS

**Route:** `/admin/flags`

### Tính năng:
- **Quản lý Feature Flags** — Bật/Tắt tính năng từ xa:
  - Toggle ON/OFF bằng 1 click
  - Animation chuyển đổi mượt mà

- **CRUD:**
  - ➕ Tạo flag mới (key, tên hiển thị, mô tả)
  - 🗑️ Xoá flag

- **Thông tin hiển thị:**
  - Key (ID), tên, mô tả
  - Trạng thái ON/OFF với badge màu
  - Thống kê: X/Y flags đang bật

> [!TIP]
> Feature Flags cho phép bật/tắt tính năng thử nghiệm (ví dụ: AI Dictionary, Premium Content) mà không cần deploy lại app.

---

## 🗑️ 10. THÙNG RÁC (TRASH)

**Route:** `/admin/trash`

### Tính năng:
- **3 tab phân loại:**
  - 📖 Từ vựng đã xoá
  - 📁 Chủ đề đã xoá
  - 📢 Thông báo đã xoá

- **Hành động:**
  - ♻️ **Khôi phục (Restore)** — Đưa item về trạng thái bình thường
  - ❌ **Xoá vĩnh viễn (Permanent Delete)** — Xoá hoàn toàn khỏi database

- **Tìm kiếm** trong thùng rác

---

## ⚙️ 11. CÀI ĐẶT HỆ THỐNG (Settings)

**Route:** `/admin/settings` *(Chỉ Super Admin)*

### Tính năng:

#### A. Release Pipeline (Pending Release & Content Version)
- Hiển thị **Words Version** và **Topics Version** hiện tại
- Thống kê số chủ đề/từ vựng đang chờ xuất bản (Draft)
- **Xem chi tiết dữ liệu Draft** — Liệt kê cụ thể từng topic/word mới
- **Release Notes Timeline** — Lịch sử thao tác với timestamp
- 🚀 **PUBLISH & BUMP VERSION** — Xuất bản toàn bộ thay đổi đến mobile clients

#### B. Thông tin hệ thống
- 4 thẻ thống kê: Người dùng, Từ vựng, Chủ đề, Active hôm nay
- Nút làm mới dữ liệu

#### C. Quản lý Admin (Phân quyền)
- Danh sách tất cả tài khoản có quyền quản trị
- **Đổi vai trò** — Super Admin có thể thay đổi role (SuperAdmin/Admin/Editor/User)
- Hiển thị badge vai trò với màu riêng

#### D. Changelog (Lịch sử cập nhật)
- **Timeline UI** — 10 lần Publish Release gần nhất
- Hiển thị: ai thực hiện, bao nhiêu topics/words, notes chi tiết, thời gian

---

## 🎨 ĐẶC ĐIỂM UI/UX

- **Glass Morphism Design** — Hiệu ứng kính mờ, gradient
- **Dark Mode** — Chuyển đổi sáng/tối
- **Responsive** — Hỗ trợ mobile (sidebar thu gọn, hamburger menu)
- **Framer Motion Animations** — Hiệu ứng chuyển cảnh mượt mà
- **Skeleton Loading** — Hiệu ứng loading placeholder
- **Confirm Dialog** — Xác nhận trước khi xoá/thay đổi quan trọng

---

## 🔐 BẢO MẬT

- **AdminGuard** — Kiểm tra quyền admin trước khi hiển thị layout
- **Permission-based Navigation** — Sidebar chỉ hiện menu theo quyền
- **Audit Log** — Ghi lại MỌI hành động admin (không thể xoá)
- **Firestore Security Rules** — Bảo vệ dữ liệu ở tầng database
- **Soft Delete** — Dữ liệu không bị mất vĩnh viễn khi xoá

---

## 🎓 HƯỚNG DẪN DEMO CHO GIÁO VIÊN

### Bước 1: Khởi động hệ thống
```bash
cd f:\ENG\engvoca-web-main
npm run dev
```
Mở trình duyệt: `http://localhost:3000`

### Bước 2: Đăng nhập
- Email: `tuyetmei24@gmail.com`
- Đăng nhập bằng Google
- Hệ thống tự nhận diện vai trò **Super Admin**

### Bước 3: Truy cập Admin Dashboard
- Click avatar góc trên phải → chọn "Admin Dashboard"
- Hoặc truy cập trực tiếp: `http://localhost:3000/admin`

### Bước 4: Demo từng tính năng

#### 4.1 Dashboard (Trang chủ Admin)
> "Đây là tổng quan hệ thống, hiển thị thống kê real-time về người dùng, từ vựng, và các biểu đồ phân tích."
- Chỉ vào 6 StatCards
- Scroll xuống xem biểu đồ
- Bấm **Làm mới** để demo real-time refresh

#### 4.2 Quản lý Từ vựng
> "Đây là module quản lý nội dung chính, hỗ trợ CRUD đầy đủ với 6,701 từ vựng."
- Bấm **Thêm từ** → Điền form → Lưu
- Thử **tìm kiếm** một từ bất kỳ (ví dụ: "apple")
- **Lọc theo chủ đề** → chọn 1 topic
- **Lọc theo độ khó** → chọn "Khó"
- Click vào 1 từ → xem **Detail Drawer**
- Bấm **Export** để xuất CSV

#### 4.3 Quản lý Chủ đề
> "Chủ đề được tổ chức dạng cây cha-con, hỗ trợ 272 chủ đề với các trạng thái khác nhau."
- Mở rộng 1 chủ đề cha để xem chủ đề con
- Bấm **Tạo chủ đề** → Điền form
- Demo **sắp xếp lại** bằng nút ⬆️⬇️
- Demo **lọc theo trạng thái** (Published/Draft/Archived)

#### 4.4 Quản lý Users
> "Theo dõi tiến độ học tập của từng người dùng."
- Xem bảng danh sách users
- Click vào 1 user → xem chi tiết (XP, Streak, Badges, Quiz History)
- Demo **Export CSV**

#### 4.5 Sync Monitor
> "Giám sát trạng thái đồng bộ dữ liệu giữa Web và Mobile app."
- Chỉ vào các thẻ thống kê (Web/Mobile/Stale)
- Giải thích **Stale Warning** (> 24h chưa sync)

#### 4.6 Audit Log
> "Nhật ký ghi lại toàn bộ hành động admin, đảm bảo tính minh bạch."
- Mở rộng 1 log entry → xem chi tiết + Diff Viewer
- Demo **lọc theo loại** và **khoảng thời gian**

#### 4.7 Feedback & Support
> "Tiếp nhận và xử lý phản hồi từ người dùng mobile app."
- Giải thích 4 loại ticket
- Demo hệ thống **SLA tracking** (đếm thời gian chờ)

#### 4.8 Thông báo & Banner
> "Tạo và quản lý thông báo hiển thị trên app cho người dùng."
- Bấm **Tạo mới** → Điền form → Xem preview
- Giải thích các chế độ hiển thị (Banner/Popup/Bottom Sheet)

#### 4.9 Feature Flags
> "Bật/tắt tính năng thử nghiệm từ xa mà không cần cập nhật app."
- Demo **toggle ON/OFF** một flag
- Bấm **Thêm Flag** → Tạo flag mới

#### 4.10 Cài đặt hệ thống
> "Quản lý phiên bản nội dung, phân quyền admin, và lịch sử cập nhật."
- Chỉ vào **Content Version** hiện tại
- Giải thích **Release Pipeline**: Draft → Publish
- Demo danh sách admin + dropdown đổi vai trò
- Scroll xuống xem **Changelog Timeline**

### Bước 5: Kết luận demo
> "Admin Dashboard cung cấp đầy đủ công cụ quản trị: quản lý nội dung, giám sát người dùng, bảo mật, và phát hành cập nhật — tất cả trong giao diện web responsive, hỗ trợ dark mode."

---

## 📊 TỔNG KẾT SỐ LIỆU

| Hạng mục | Số lượng |
|----------|----------|
| Tổng trang Admin | **12 trang** |
| Tổng từ vựng | **6,701 từ** |
| Tổng chủ đề | **272 chủ đề** |
| Loại hành động Audit | **17 loại** |
| Vai trò RBAC | **4 cấp** (SuperAdmin/Admin/Editor/User) |
| Loại feedback | **4 loại** (Bug/Góp ý/Từ sai/Câu hỏi) |
| Mức độ khó | **5 mức** (Dễ → Expert) |
| Loại từ vựng | **8 loại** (noun/verb/adj/adv/prep/conj/pron/phrase) |
| Template thông báo | **9 loại** |
