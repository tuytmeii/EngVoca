# 🔍 PHÂN TÍCH PLAN — Kết quả kiểm tra

## Tổng quan

Plan có **ý tưởng đúng** nhưng **6/9 scripts được tham chiếu CHƯA TỒN TẠI**. Ngoài ra có sai lệch về tên thư mục và UID cần điều chỉnh.

---

## ✅ Cái đã có sẵn

| File | Trạng thái | Ghi chú |
|------|-----------|---------|
| `engvoca-web-main/scripts/serviceAccountKey.json` | ✅ Có | Firebase project `eng-voca-f9777` |
| `engvoca-web-main/scripts/setupAdmin.js` | ✅ Có | ⚠️ Hardcoded UID cũ `o9N7KROmJKg4ZI7EYiRoPE1mK8w1` |
| `engvoca-web-main/scripts/verifyData.js` | ✅ Có | OK |
| `engvoca-main/scripts/migrate_firestore.py` | ✅ Có | OK |
| `engvoca-main/scripts/add_more_topics.py` | ✅ Có | Chỉ thêm vào SQLite local, **không push Firestore** |
| `engvoca-main/assets/database/EnglishMaster_cleaned.db` | ✅ Có | SQLite source |
| `engvoca-web-main/firestore.rules` | ✅ Có | 121 dòng, đầy đủ |
| `engvoca-web-main/firestore.indexes.json` | ✅ Có | 8 composite indexes |
| `firebase-admin` trong `package.json` | ✅ Có | Đã cài sẵn |

## ❌ Cái THIẾU (cần tạo mới)

| Script trong Plan | Trạng thái | Hành động |
|-------------------|-----------|-----------|
| `setSuperAdmin.js` | ❌ Không tồn tại | → Tạo mới (set role cho UID bất kỳ) |
| `initSystemDocs.js` | ❌ Không tồn tại | → Tạo mới (tạo system/contentVersion, system/pendingRelease, system/config) |
| `backfillContentVersion.js` | ❌ Không tồn tại | → Tạo mới (thêm contentVersion + deleted vào words/topics) |
| `seedAnnouncements.js` | ❌ Không tồn tại | → Tạo mới (tạo announcements mẫu) |
| `engvoca-main/scripts/serviceAccountKey.json` | ❌ Không tồn tại | → Copy từ web project |

## ⚠️ Vấn đề cần sửa

1. **Tên thư mục sai**: Plan dùng `vocabulary_app_web` và `vocabulary_app_v2` nhưng thực tế là `engvoca-web-main` và `engvoca-main`
2. **UID sai trong `setupAdmin.js`**: Script hardcoded UID `o9N7KROmJKg4ZI7EYiRoPE1mK8w1` (hieu77095@gmail.com), cần đổi
3. **User yêu cầu**: Set `tuyetmei24@gmail.com` (UID: `Mo1nARkPnOPr8cHH4A0SV4j6H2F3`) là **superadmin**
4. **`add_more_topics.py`**: Script này chỉ thêm vào SQLite local → cần chạy `migrate_firestore.py` SAU nó để push lên Firestore
5. **Thứ tự quan trọng**: Phải chạy `add_more_topics.py` TRƯỚC `migrate_firestore.py` (nếu muốn push cả topics mới)

---

## 🚀 PLAN ĐÃ CHỈNH SỬA — Thứ tự thực hiện

### Bước 1: Copy serviceAccountKey.json sang mobile project
```
Copy engvoca-web-main/scripts/serviceAccountKey.json → engvoca-main/scripts/serviceAccountKey.json
```

### Bước 2: Set SuperAdmin cho tuyetmei24@gmail.com
```bash
cd f:\ENG\engvoca-web-main
node scripts/setSuperAdmin.js Mo1nARkPnOPr8cHH4A0SV4j6H2F3
```

### Bước 3: Khởi tạo System Docs + Feature Flags
```bash
node scripts/initSystemDocs.js
```
*(Tạo system/contentVersion, system/pendingRelease, system/config, system/featureFlags)*

### Bước 4: Thêm topics mới vào SQLite local
```bash
cd f:\ENG\engvoca-main
python scripts/add_more_topics.py
```

### Bước 5: Migrate toàn bộ data SQLite → Firestore
```bash
python scripts/migrate_firestore.py
```

### Bước 6: Backfill contentVersion cho words & topics
```bash
cd f:\ENG\engvoca-web-main
node scripts/backfillContentVersion.js
```

### Bước 7: Seed Announcements
```bash
node scripts/seedAnnouncements.js
```

### Bước 8: Deploy Firestore Rules & Indexes
```bash
firebase deploy --only firestore:rules,firestore:indexes
```

### Bước 9: Verify
```bash
node scripts/verifyData.js
```
