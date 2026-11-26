# 📋 KẾ HOẠCH NÂNG CẤP ENGVOCA — ĐỒ ÁN TỐT NGHIỆP

> **Ngày tạo:** 25/11/2026  
> **Trạng thái:** Chờ xác nhận

---

## 📊 PHÂN TÍCH HIỆN TRẠNG

### ✅ Đã có trong project
| Hạng mục | Trạng thái | Chi tiết |
|----------|-----------|---------|
| Admin Dashboard | ✅ Đầy đủ | 12 trang, RBAC 4 cấp |
| Thống kê Dashboard | ✅ Có | Users, Active, Words, Streak, XP, Retention |
| Biểu đồ | ✅ Có | Line Chart, Bar Chart, Pie Chart (Recharts) |
| Thống kê theo chủ đề | ✅ Có | `getTopTopics()` — Top chủ đề theo số từ |
| Thống kê theo user | ✅ Có | `getStreakDistribution()`, `getXpDistribution()`, User Detail |
| AI Features (Mobile) | ✅ Có | 6 tính năng AI (Gemini + OpenAI fallback) |
| Feature Flags | ✅ Có | Bật/tắt tính năng từ xa |

### ❌ Chưa có — Cần làm
| Hạng mục | Trạng thái | Gợi ý thầy |
|----------|-----------|------------|
| Hệ thống gói VIP | ❌ Chưa có | "Phân loại gói người dùng theo mức độ" |
| Thanh toán online | ❌ Chưa có | "Thanh toán online gói VIP" |
| Thống kê doanh thu | ❌ Chưa có | "Thống kê doanh thu trên admin" |
| AI Local LLM | ❌ Chưa có | Hiện dùng Gemini API + OpenAI API |

### AI hiện tại (`ai_service.dart`)
- **Primary:** Gemini Flash (`gemini-flash-latest`) — API key bên thứ 3
- **Fallback:** OpenAI GPT-3.5 Turbo — API key bên thứ 3
- **6 tính năng:** `generateExamples`, `explainSynonyms`, `explainUsage`, `evaluateSentence`, `generateStory`, `chat` (roleplay 7 scenario)
- **Rate limiting:** 8 requests/phút, cooldown 8 giây
- **Caching:** In-memory cache tránh gọi lại cùng prompt
- **Ollama:** Chưa cài model nào (`ollama list` trống), nhưng `env.example.dart` đã config sẵn endpoint Ollama

---

## 🎯 PHASE 1: HỆ THỐNG GÓI VIP + THANH TOÁN

### 1.1 Thiết kế gói người dùng

| Gói | Giá | Tính năng |
|-----|-----|-----------|
| **Free** | 0đ | 5 chủ đề, 50 từ/ngày, AI giới hạn 5 lần/ngày, có quảng cáo |
| **Plus** | 49.000đ/tháng | Tất cả chủ đề, không giới hạn từ, AI 30 lần/ngày, không quảng cáo |
| **Premium** | 99.000đ/tháng | Mọi thứ Plus + AI không giới hạn + Roleplay Chat + Story Generator + Offline mode |

### 1.2 Database Schema (Firestore)

```
users/{uid}
  ├── plan: "free" | "plus" | "premium"
  ├── planExpiresAt: Timestamp
  ├── planStartedAt: Timestamp
  └── totalSpent: number  (tổng tiền đã chi)

payments/{paymentId}
  ├── userId: string
  ├── userEmail: string
  ├── plan: "plus" | "premium"
  ├── amount: number (VNĐ)
  ├── method: "momo" | "vnpay" | "bank_transfer" | "demo"
  ├── status: "pending" | "completed" | "failed" | "refunded"
  ├── transactionId: string
  ├── createdAt: Timestamp
  └── expiresAt: Timestamp

plans/{planId}  (config gói)
  ├── name: string
  ├── price: number
  ├── duration: number (days)
  ├── features: array
  ├── isActive: boolean
  └── order: number
```

### 1.3 Các file cần tạo/sửa

#### Mobile (Flutter)
| File | Hành động | Mô tả |
|------|----------|-------|
| `lib/models/user_plan.dart` | 🆕 Tạo | Model gói người dùng |
| `lib/services/payment_service.dart` | 🆕 Tạo | Service xử lý thanh toán |
| `lib/screens/subscription_screen.dart` | 🆕 Tạo | Màn hình chọn gói + thanh toán |
| `lib/widgets/paywall_dialog.dart` | 🆕 Tạo | Dialog chặn tính năng VIP |
| `lib/services/ai_service.dart` | ✏️ Sửa | Thêm check plan trước khi gọi AI |
| `lib/providers/user_provider.dart` | ✏️ Sửa | Thêm field `plan`, `planExpiresAt` |

#### Web (Next.js Admin)
| File | Hành động | Mô tả |
|------|----------|-------|
| `src/app/(admin)/admin/revenue/page.js` | 🆕 Tạo | Trang thống kê doanh thu |
| `src/app/(admin)/admin/plans/page.js` | 🆕 Tạo | Quản lý gói VIP |
| `src/lib/adminService.js` | ✏️ Sửa | Thêm functions thống kê doanh thu |
| `src/components/admin/AdminSidebar.jsx` | ✏️ Sửa | Thêm menu Revenue + Plans |
| `src/lib/permissions.js` | ✏️ Sửa | Thêm quyền `revenue.view`, `plans.manage` |

> [!NOTE]
> **Về thanh toán online:** Vì đây là đồ án tốt nghiệp, có thể triển khai ở mức **demo/simulation** — tạo giao diện thanh toán đầy đủ nhưng dùng chế độ sandbox/test của MoMo hoặc VNPay, hoặc dùng nút "Demo Payment" để giả lập thanh toán thành công.

---

## 🎯 PHASE 2: BỔ SUNG THỐNG KÊ ADMIN

### 2.1 Thống kê theo chủ đề (Nâng cấp)

**Hiện có:** `getTopTopics()` — chỉ đếm số từ theo topic  
**Bổ sung:**
- 📊 Số user đang học mỗi chủ đề
- 📈 Tỉ lệ hoàn thành trung bình mỗi chủ đề
- 🏆 Chủ đề phổ biến nhất / ít được học nhất
- 📉 Biểu đồ so sánh performance giữa các chủ đề

### 2.2 Thống kê theo user (Nâng cấp)

**Hiện có:** `getStreakDistribution()`, `getXpDistribution()`, User Detail  
**Bổ sung:**
- 📊 Phân bổ người dùng theo gói (Free/Plus/Premium) — Pie Chart
- 📈 Tăng trưởng người dùng theo thời gian — Line Chart
- 🔄 Conversion rate: Free → Plus → Premium
- 📋 Cohort analysis — Retention theo tuần/tháng

### 2.3 Thống kê doanh thu (Mới hoàn toàn)

**Trang:** `/admin/revenue`

| Widget | Loại | Mô tả |
|--------|------|-------|
| Tổng doanh thu | StatCard | Tổng tiền đã thu được |
| Doanh thu tháng này | StatCard | So sánh với tháng trước (%) |
| Số giao dịch | StatCard | Tổng + thành công/thất bại |
| Active Subscriptions | StatCard | Số gói đang hoạt động |
| Doanh thu theo tháng | Line Chart | Trend 6-12 tháng gần nhất |
| Doanh thu theo gói | Pie Chart | Plus vs Premium |
| Phương thức thanh toán | Bar Chart | MoMo vs VNPay vs Bank |
| Giao dịch gần đây | DataTable | Danh sách payments mới nhất |

### 2.4 Các function cần thêm vào `adminService.js`

```javascript
// Thống kê doanh thu
getRevenueStats()           // Tổng doanh thu, tháng, so sánh
getRevenueByMonth(months)   // Trend theo tháng
getRevenueByPlan()          // Phân bổ theo gói
getPaymentHistory(filters)  // Danh sách giao dịch
getPlanDistribution()       // Phân bổ user theo gói

// Thống kê chủ đề nâng cao
getTopicLearningStats()     // Tỉ lệ hoàn thành, số user/topic
getTopicComparison()        // So sánh performance giữa topics

// Thống kê user nâng cao
getUserGrowth(months)       // Tăng trưởng user theo thời gian
getConversionFunnel()       // Free → Plus → Premium
```

---

## 🎯 PHASE 3: TÍCH HỢP AI LOCAL LLM (Ollama)

### 3.1 Hiện trạng AI

```
┌──────────────────┐    API Call     ┌─────────────────┐
│   Mobile App     │ ──────────────→ │  Gemini API     │ (Bên thứ 3)
│  (ai_service.dart│                 │  (Google Cloud)  │
│                  │ ── Fallback ──→ │  OpenAI API     │ (Bên thứ 3)
└──────────────────┘                 └─────────────────┘
     ⚠️ Cần API Key
     ⚠️ Giới hạn quota
     ⚠️ Phụ thuộc internet
     ⚠️ Tốn chi phí khi scale
```

### 3.2 Kiến trúc mới — Local LLM

```
┌──────────────────┐    HTTP Call     ┌─────────────────┐
│   Mobile App     │ ──────────────→ │  Ollama Server  │ (Máy local)
│  (ai_service.dart│   localhost      │  Qwen2.5:3b     │
│                  │                  │  Port 11434      │
└──────────────────┘                 └─────────────────┘
     ✅ Miễn phí hoàn toàn
     ✅ Không cần API key
     ✅ Không giới hạn quota
     ✅ Chạy offline (cùng mạng LAN)
     ✅ Bảo mật dữ liệu
```

### 3.3 Phần cứng hiện tại

| Thông số | Giá trị | Đánh giá |
|----------|---------|----------|
| GPU | RTX 3050 (4GB VRAM) | ✅ Đủ chạy model 3B |
| RAM | 16GB | ✅ Đủ |
| Ollama | v0.34.3 đã cài | ✅ Sẵn sàng |
| Models | Chưa tải | ❌ Cần `ollama pull qwen2.5:3b` |

### 3.4 Chọn model

| Model | Size | VRAM | Tốc độ | Chất lượng | Khuyến nghị |
|-------|------|------|--------|-----------|-------------|
| `qwen2.5:1.5b` | 1.0GB | ~2GB | ⚡ Rất nhanh | ⭐⭐ | Nếu cần nhanh, chấp nhận chất lượng thấp |
| **`qwen2.5:3b`** | **1.9GB** | **~3GB** | **⚡ Nhanh** | **⭐⭐⭐** | **✅ Khuyến nghị — cân bằng tốt nhất** |
| `qwen2.5:7b` | 4.4GB | ~5GB | 🐢 Chậm hơn | ⭐⭐⭐⭐ | Có thể không đủ VRAM 4GB |

### 3.5 Các bước triển khai

#### Bước 1: Tải model
```bash
ollama pull qwen2.5:3b
```

#### Bước 2: Test model
```bash
ollama run qwen2.5:3b "Create 3 example sentences using the word 'apple'"
```

#### Bước 3: Sửa `env.dart` (Mobile)
```dart
class Env {
  // Gemini API Key (giữ làm backup)
  static const String geminiApiKey = 'YOUR_KEY';
  
  // Local LLM (Ollama) — PRIMARY
  static const String openAiBaseUrl = 'http://10.0.2.2:11434/v1/chat/completions';  // Emulator
  // static const String openAiBaseUrl = 'http://192.168.x.x:11434/v1/chat/completions';  // Physical device
  static const String openAiApiKey = 'ollama';  // Ollama không cần key thật
  static const String openAiModel = 'qwen2.5:3b';
}
```

#### Bước 4: Sửa `ai_service.dart` — Đổi thứ tự ưu tiên

**Hiện tại:** Gemini (primary) → OpenAI (fallback)  
**Mới:** Ollama Local (primary) → Gemini (fallback)

```dart
// Thay đổi chính trong _callAI():
Future<String> _callAI(String prompt) async {
  // Check cache
  final cacheKey = prompt.hashCode.toString();
  if (_responseCache.containsKey(cacheKey)) return _responseCache[cacheKey]!;

  // 1. Thử Ollama Local trước (nhanh, miễn phí)
  try {
    final result = await _callOpenAI(prompt);  // OpenAI format, trỏ về Ollama
    if (result != null) {
      _responseCache[cacheKey] = result;
      return result;
    }
  } catch (e) {
    print('⚠️ Ollama error: $e, falling back to Gemini...');
  }

  // 2. Fallback sang Gemini (khi Ollama không chạy)
  try {
    final result = await _callGemini(prompt);
    _responseCache[cacheKey] = result;
    return result;
  } catch (e) {
    return _handleError('_callAI', e);
  }
}
```

**Thay đổi khác:**
- Bỏ hoặc giảm rate limiting (Ollama local không giới hạn)
- Điều chỉnh system prompt ngắn gọn hơn (model 3B cần prompt đơn giản)
- Giảm `max_tokens` từ 1500 → 800 (tối ưu tốc độ)
- Thêm timeout ngắn hơn cho Ollama (15s thay vì 30s)

#### Bước 5: API proxy cho Web (Next.js)
Tạo `/api/ai/route.js` để web portal cũng dùng được AI local:

```javascript
// src/app/api/ai/route.js
export async function POST(request) {
  const { prompt, model } = await request.json();
  const response = await fetch('http://localhost:11434/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: model || 'qwen2.5:3b',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.7,
      max_tokens: 800,
    }),
  });
  const data = await response.json();
  return Response.json(data);
}
```

---

## ⏰ TIMELINE ĐỀ XUẤT

| Tuần | Phase | Công việc | Ưu tiên |
|------|-------|----------|---------|
| **Tuần 1** | Phase 3 | Tải Ollama model + sửa `ai_service.dart` + test 6 tính năng AI | 🔴 Cao |
| **Tuần 1** | Phase 1 | Thiết kế DB schema gói VIP + tạo Firestore collections | 🔴 Cao |
| **Tuần 2** | Phase 1 | Mobile: Màn hình chọn gói + Paywall Dialog | 🔴 Cao |
| **Tuần 2** | Phase 1 | Mobile: Payment Service (demo mode) | 🟡 TB |
| **Tuần 3** | Phase 1 | Web: Trang quản lý gói `/admin/plans` | 🟡 TB |
| **Tuần 3** | Phase 2 | Web: Trang thống kê doanh thu `/admin/revenue` | 🟡 TB |
| **Tuần 4** | Phase 2 | Bổ sung thống kê nâng cao (topic, user growth, conversion) | 🟢 Thấp |
| **Tuần 4** | — | Test tổng thể + Fix bugs + Chuẩn bị demo | 🔴 Cao |

---

## ✅ CHECKLIST XÁC NHẬN

Trước khi bắt tay vào làm, hãy xác nhận:

- [ ] **Gói VIP:** Đồng ý 3 gói Free/Plus/Premium hay muốn điều chỉnh?
- [ ] **Thanh toán:** Demo mode (giả lập) hay tích hợp sandbox MoMo/VNPay thật?
- [ ] **AI Model:** Dùng `qwen2.5:3b` hay muốn thử model khác?
- [ ] **Thứ tự ưu tiên:** Làm AI trước hay VIP trước?
- [ ] **Timeline:** 4 tuần có khả thi không?
