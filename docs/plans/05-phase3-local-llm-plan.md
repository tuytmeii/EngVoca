# Phase 3: Local LLM (Ollama) cho AI Service — Plan chi tiết

> Cập nhật: 2026-11-27 · Phương án triển khai: **A (Ollama trên PC + web proxy)** · Mục tiêu: demo đồ án, thiết kế để nâng cấp lên chạy thật sau này.

## 1. Hiện trạng (đã kiểm tra)

| Hạng mục | Hiện trạng |
|---|---|
| Phần cứng | RTX 3050 Laptop 4GB VRAM, RAM 16GB |
| Ollama | Đã cài (v0.40.17), đã pull `qwen2.5:3b` (1.9GB) |
| `ai_service.dart` | Chuỗi gọi hiện tại: **Gemini → (retry) → OpenAI**. 6 hàm public (`generateExamples`, `explainSynonyms`, `explainUsage`, `evaluateSentence`, `generateStory`, `chat`) |
| Điểm gọi AI | `_callAI(prompt)` cho 5 hàm đơn; `chat()` có luồng riêng (multi-turn, `_callOpenAIChat`) |
| Quota theo gói | Đã làm ở Phase 1 (`_checkAiQuota`, `_recordAiUsage`), kiểm tra **ở client** |
| Web | Next.js 16, đã có `firebase-admin` trong dependencies, `.env.local`; đã có thư mục `src/app/api/` |
| Bảo mật hiện tại | `Env.dart` chứa API key trực tiếp trong app (cần xử lý, xem mục 7) |

**Chuỗi mới (đích):** `Ollama (qua proxy) → Gemini → OpenAI`

## 2. Kiến trúc

```
[Flutter app] --(Firebase ID token + prompt)--> [Next.js /api/ai]
                                                    |
                       verify token (firebase-admin) |
                       check feature flag / rate limit
                                                    v
                                      [Ollama localhost:11434]
                                            | timeout/lỗi/output xấu
                                            v
                          trả {ok:false} -> app tự fallback Gemini -> OpenAI
```

Nguyên tắc:
- **Ollama không bao giờ mở trực tiếp ra internet.** Chỉ proxy Next.js nói chuyện với `localhost:11434`.
- Điện thoại truy cập proxy qua **tunnel** (Cloudflare Tunnel hoặc ngrok) hoặc cùng mạng LAN khi demo.
- Proxy trả về cả `source`, `latencyMs`, để app/admin thống kê.
- Fallback nằm **ở app** (giữ nguyên code Gemini/OpenAI hiện có), proxy chỉ cần báo lỗi rõ ràng → ít thay đổi, ít rủi ro.

## 3. Các giai đoạn

### 3.1 Benchmark model (0.5 ngày)
- [ ] Xác nhận Ollama chạy GPU: `ollama run qwen2.5:3b` rồi `ollama ps` (cột PROCESSOR phải là GPU)
- [ ] Tạo bộ test `docs/plans/ai-benchmark/prompts.json`: ~20 prompt (4 prompt × 5 tính năng + 5 prompt chat)
- [ ] Script chạy benchmark, ghi: thời gian tới token đầu, tổng thời gian, độ dài, có đúng format không
- [ ] Chấm tay chất lượng tiếng Việt (1–5) cho từng tính năng
- [ ] So sánh thêm: `qwen2.5:3b` vs `gemma2:2b` vs `llama3.2:3b` (cùng bộ test), chọn 1 model
- [ ] **Tiêu chí chọn:** độ trễ trung bình < 8s với câu trả lời ~300 token; ≥ 80% output đúng format; tiếng Việt chấp nhận được
- Lưu ý: 4GB VRAM chỉ vừa model 3B (quantized). Model 7B sẽ tràn sang RAM và chậm; **không khuyến nghị**.

### 3.2 Proxy `/api/ai` (1 ngày)
File: `engvoca-web-main/src/app/api/ai/route.js` + `src/lib/firebaseAdmin.js` (nếu chưa có).

- [ ] Khởi tạo `firebase-admin` (dùng biến `FIREBASE_*` trong `.env.local`)
- [ ] `POST /api/ai` body: `{ messages: [{role, content}], temperature?, maxTokens?, feature }`
- [ ] Xác thực: header `Authorization: Bearer <Firebase ID token>`; sai/thiếu → 401
- [ ] Đọc feature flag `ollama_enabled` từ Firestore (đã có trang Feature Flags); tắt → trả `{ok:false, reason:"disabled"}`
- [ ] Rate limit theo uid (vd 10 req/phút) lưu in-memory; vượt → 429
- [ ] Gọi Ollama `POST http://localhost:11434/api/chat` với `stream:false`, `options:{num_ctx:2048, temperature}`; timeout **15s** (AbortController)
- [ ] Validate output cơ bản (không rỗng, độ dài tối thiểu, không lặp vô hạn); không đạt → `{ok:false, reason:"bad_output"}`
- [ ] Trả `{ ok:true, content, source:"ollama", model, latencyMs }`
- [ ] Ghi log mỗi request vào Firestore `ai_logs` (uid, feature, source, latencyMs, ok, reason, createdAt) — **không lưu nội dung prompt**
- [ ] Biến môi trường mới: `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `AI_PROXY_TIMEOUT_MS`
- [ ] Thêm `.env.example` các biến trên

### 3.3 Tích hợp `ai_service.dart` (1 ngày)
- [ ] Thêm `_callOllama(prompt)` và `_callOllamaChat(messages)` gọi proxy, kèm Firebase ID token (`FirebaseAuth.instance.currentUser.getIdToken()`)
- [ ] Cấu hình URL proxy trong `Env` (`aiProxyUrl`), có thể đổi khi đổi tunnel
- [ ] Sửa `_callAI`: **Ollama → Gemini → OpenAI** (giữ cache + retry hiện có)
- [ ] Sửa `chat()`: Ollama multi-turn → Gemini → OpenAI
- [ ] Timeout phía app 18s (lớn hơn proxy 15s một chút)
- [ ] Quy tắc quota: **fallback không tính thêm lượt** — chỉ trừ 1 lượt/yêu cầu người dùng
- [ ] Lưu `lastAiSource` để UI hiển thị nhãn nhỏ ("Local AI" / "Cloud AI") — tùy chọn
- [ ] Cache khoá theo prompt (đã có) giữ nguyên

### 3.4 Thống kê AI trên admin (0.5 ngày)
- [ ] `getAiUsageStats()` trong `adminService.js` đọc `ai_logs` (7 ngày)
- [ ] Widget dashboard: tỉ lệ Ollama vs fallback, độ trễ trung bình, số lỗi theo `reason`, số request theo tính năng
- [ ] Feature flag `ollama_enabled` hiển thị rõ trên trang Flags
- [ ] Firestore rules: `ai_logs` chỉ admin đọc; ghi từ server (admin SDK)

### 3.5 Tối ưu prompt & hoàn thiện (1 ngày)
- [ ] Rút gọn prompt cho model nhỏ, thêm 1 ví dụ mẫu (few-shot) cho tính năng cần format chặt (ví dụ, in đậm `**từ**`)
- [ ] Tuỳ chọn: streaming cho chat (`stream:true`, SSE) để giảm cảm giác chờ
- [ ] Giữ model nóng trong VRAM: `keep_alive: "30m"` để tránh load lại lần đầu
- [ ] Thông báo lỗi rõ khi cả 3 nguồn đều hỏng
- [ ] Chạy lại benchmark với prompt mới, ghi kết quả so sánh

### 3.6 Tài liệu & demo (0.5 ngày)
- [ ] `docs/plans/06-phase3-demo-runbook.md`: các bước bật demo (Ollama, `npm run dev`/build, tunnel, cập nhật `aiProxyUrl`)
- [ ] Script `scripts/start-demo.ps1`: kiểm tra Ollama, warm-up model, chạy tunnel
- [ ] Kịch bản demo: tắt Ollama giữa chừng để thấy fallback Gemini hoạt động

## 4. Giao diện hợp đồng proxy

```jsonc
// Request
POST /api/ai
Authorization: Bearer <firebase-id-token>
{ "feature": "examples", "messages": [{"role":"user","content":"..."}], "temperature": 0.7, "maxTokens": 600 }

// Success
{ "ok": true, "content": "...", "source": "ollama", "model": "qwen2.5:3b", "latencyMs": 4210 }

// Failure (app sẽ fallback)
{ "ok": false, "reason": "timeout|disabled|bad_output|ollama_down|rate_limited" }
```

## 5. Kiểm thử (chạy trong checklist cuối phase)

| # | Kịch bản | Kết quả mong đợi |
|---|---|---|
| 1 | Ollama bật, gọi 6 tính năng | `source=ollama`, đúng format |
| 2 | Tắt Ollama | Proxy trả `ollama_down`, app dùng Gemini |
| 3 | Gemini hết quota | App fallback OpenAI |
| 4 | Không có token / token sai | 401 |
| 5 | Spam > 10 req/phút | 429, app fallback |
| 6 | Tắt feature flag `ollama_enabled` | Bỏ qua Ollama ngay, không chờ timeout |
| 7 | Free hết 5 lượt | Chặn trước khi gọi proxy |
| 8 | Ollama chậm > 15s | Timeout, fallback, ghi log `timeout` |
| 9 | Mất mạng điện thoại | Thông báo lỗi mạng rõ ràng |
| 10 | Dashboard admin | Số liệu `ai_logs` hiển thị đúng |

## 6. Rủi ro & cách giảm

| Rủi ro | Giảm thiểu |
|---|---|
| Model 3B trả tiếng Việt kém / sai format | Few-shot, validate output, fallback Gemini |
| PC phải bật suốt khi demo | Runbook + script kiểm tra trước giờ demo; luôn có fallback cloud |
| Tunnel đổi URL mỗi lần chạy (ngrok free) | Dùng Cloudflare Tunnel có tên cố định, hoặc cập nhật `aiProxyUrl` qua Remote Config/Firestore |
| Lần gọi đầu chậm do load model | `keep_alive` + warm-up trong script demo |
| 4GB VRAM thiếu khi chạy đồng thời nhiều request | Giới hạn 1–2 request song song trong proxy (hàng đợi) |

## 7. Việc bảo mật cần xử lý (liên quan)
- `Env.dart` đang chứa key Gemini/OpenAI/Unsplash trong source. **Nếu repo đã/sẽ public thì phải thu hồi (rotate) các key này.** Hướng tốt hơn: để Gemini/OpenAI cũng đi qua proxy server-side, app không giữ key.
- Proxy phải luôn kiểm tra Firebase ID token, không có route nào cho gọi ẩn danh.
- Không log nội dung prompt của người dùng.

## 8. Ngoài phạm vi (làm sau nếu chạy thật)
- Chạy Ollama trên VPS/GPU cloud (phương án B), autoscaling, giám sát
- Model chạy on-device (phương án C)
- Quota kiểm tra phía server thay vì client
- Fine-tune/tối ưu model riêng cho từ vựng

## 9. Ước lượng & thứ tự

| Bước | Thời gian | Phụ thuộc |
|---|---|---|
| 3.1 Benchmark | 0.5 ngày | — |
| 3.2 Proxy | 1 ngày | 3.1 (chọn model) |
| 3.3 Tích hợp app | 1 ngày | 3.2 |
| 3.4 Admin stats | 0.5 ngày | 3.2 |
| 3.5 Tối ưu prompt | 1 ngày | 3.3 |
| 3.6 Runbook/demo | 0.5 ngày | tất cả |

**Tổng ≈ 4.5 ngày làm việc.**

## 10. Tiêu chí hoàn thành
- [ ] 6 tính năng AI chạy được qua Ollama với độ trễ trung bình < 8s
- [ ] Fallback tự động hoạt động trong cả 3 tình huống lỗi
- [ ] Quota theo gói vẫn đúng
- [ ] Dashboard admin hiển thị thống kê nguồn AI
- [ ] Có runbook để dựng lại demo từ đầu
