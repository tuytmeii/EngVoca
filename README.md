# 🎓 EngVoca — Multi-platform Vocabulary Learning Platform

EngVoca là hệ thống học từ vựng tiếng Anh đa nền tảng hiện đại, kết hợp giữa ứng dụng di động (Flutter) và cổng thông tin Web & Quản trị (Next.js), tích hợp trí tuệ nhân tạo (Local LLM), phương pháp ôn tập ngắt quãng (Spaced Repetition SM-2), và kiến trúc cơ sở dữ liệu lai (Hybrid Database).

---

## 🏗️ Cấu Trúc Dự Án (Repository Structure)

```text
EngVoca/
├── engvoca-main/         # 📱 Ứng dụng di động (Flutter App - iOS & Android)
└── engvoca-web-main/     # 🌐 Cổng học tập & Quản trị Web (Next.js App Router)
```

---

## 🌟 Các Tính Năng Chính (Key Features)

1. **Học Từ Vựng & Flashcard Thông Minh**:
   - Thuật toán ôn tập ngắt quãng **Spaced Repetition (SM-2)** tối ưu hóa khoảng cách ghi nhớ.
   - Flashcard lật 3D kết hợp hiệu ứng âm thanh và phát âm chuẩn bản xứ (TTS).
2. **Trợ Lý AI Giao Tiếp & Luyện Tập (AI-Powered Learning)**:
   - Chat nhập vai theo ngữ cảnh thực tế (Nhà hàng, Khách sạn, Sân bay, Phỏng vấn xin việc...).
   - Tự động nhận diện và sửa lỗi ngữ pháp ngay trong hội thoại (`💡 Correction`).
   - Sáng tác truyện ngắn liên kết các từ vựng đang học.
   - Hỗ trợ kết nối **Local LLM** (Ollama: Qwen2.5 / Llama-3.2) không phụ thuộc API trả phí.
3. **Cơ Sở Dữ Liệu Lai (Hybrid Sync Architecture)**:
   - **Mobile**: Sử dụng SQLite cục bộ giúp học mượt mà 100% offline, đồng bộ hai chiều (Delta Sync) lên Firebase Firestore khi có mạng.
   - **Web**: Tương tác trực tiếp với Firestore, đồng bộ tiến trình học tập theo thời gian thực.
4. **Admin Dashboard Chuyên Nghiệp**:
   - Quản trị viên quản lý danh mục chủ đề, duyệt và cập nhật bộ từ vựng, quản lý người dùng, phân quyền RBAC và hệ thống thông báo.

---

## 🚀 Hướng Dẫn Cài Đặt (Quick Start)

### 1. 📱 Mobile App (`engvoca-main`)

```bash
cd engvoca-main

# 1. Cài đặt dependencies
flutter pub get

# 2. Cấu hình biến môi trường
# Tạo file lib/utils/env.dart dựa trên lib/utils/env.example.dart
cp lib/utils/env.example.dart lib/utils/env.dart

# 3. Thêm file cấu hình Firebase
# Đặt google-services.json vào android/app/ (Android)
# Đặt firebase_options.dart vào lib/ (nếu dùng FlutterFire)

# 4. Chạy ứng dụng
flutter run
```

### 2. 🌐 Web & Admin Portal (`engvoca-web-main`)

```bash
cd engvoca-web-main

# 1. Cài đặt thư viện
npm install

# 2. Cấu hình biến môi trường
# Tạo file .env.local dựa trên .env.example
cp .env.example .env.local

# 3. Chạy server phát triển (Development)
npm run dev
# Mở trình duyệt tại: http://localhost:3000
```

---

## 🔒 Bảo Mật & Lưu Ý (Security Notes)

- Các khóa API riêng tư, tệp `serviceAccountKey.json`, `.env.local` và chứng chỉ Firebase đã được cấu hình trong `.gitignore` để bảo vệ an toàn.
- Vui lòng cấu hình các tệp bí mật này theo mẫu `.env.example` trước khi triển khai thực tế.

---

## 📄 Bản Quyền (License)

Dự án phát triển phục vụ mục đích nghiên cứu và giáo dục.

