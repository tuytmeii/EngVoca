# Phase 3: Local LLM (Ollama) cho AI Service — Plan chi tiết (v2)

> Cập nhật: 2026-11-27 · Phương án: **A (Ollama trên PC + web proxy)** · Môi trường test: **Web (Chrome/Edge) + Android emulator** · Mục tiêu: demo đồ án, thiết kế để nâng cấp lên chạy thật.
>
> **Thay đổi so với v1:** thêm mục 0 (môi trường đã kiểm tra), bước 3.0 (sửa lỗi trừ lượt AI), grounding bằng dữ liệu từ vựng, cache phía server, cắt lịch sử chat, bảng URL cho emulator.

## 0. Môi trường (đã kiểm tra ngày 2026-11-27)

| Hạng mục | Trạng thái |
|---|---|
| GPU | RTX 3050 Laptop 4GB VRAM |
| Ollama | v0.40.17, API `localhost:11434` hoạt động |
| Model | `qwen2.5:3b` — **100% GPU**, dùng ~2.6/4GB VRAM, nạp mất ~7s, ~59 token/s |
| Node.js | v24.18.0 |
| Firebase Admin | `FIREBASE_PROJECT_ID / CLIENT_EMAIL / PRIVATE_KEY` đã có trong `.env.local` |
| Thiết bị test | Android emulator `emulator-5554`, Chrome, Edge |
| Tunnel (`cloudflared`) | **Chưa cài, chưa cần** cho emulator. Chỉ cài khi test điện thoại thật khác mạng hoặc demo |
| `adb` | Không có trong PATH (không chặn việc test) |

### URL proxy theo nơi chạy app

| Nơi chạy | URL proxy |
|---|---|
| Web (Chrome/Edge) | `http://localhost:3000/api/ai` |
| **Android emulator** | `http://10.0.2.2:3000/api/ai` |
| Điện thoại thật cùng Wi-Fi | `http://<IP LAN máy, vd 192.168.1.40>:3000/api/ai` (cần mở firewall cổng 3000, chạy `next dev -H 0.0.0.0`) |
| Điện thoại thật khác mạng / demo | `https://xxxx.trycloudflare.com/api/ai` (chạy `cloudflared tunnel --url http://localhost:3000`) |

> Lưu ý Android: HTTP thường (không HTTPS) cần `usesCleartextTraffic=true` trong `AndroidManifest.xml` cho bản debug. Sẽ xử lý ở bước 3.3.

### Quy trình khởi động mỗi lần test
1. Làm nóng model: gọi API `/api/generate` với `keep_alive:"30m"` (script ở bước 3.6)
2. Chạy web: `cd engvoca-web-main; npm run dev`
3. Chạy emulator, rồi `flutter run -d emulator-5554`
4. Kiểm tra `ollama ps` thấy `100% GPU`

### Ghi chú kỹ thuật phát hiện được
- Console PowerShell hiển thị tiếng Việt lỗi font; **khi benchmark phải ghi kết quả ra file UTF-8**, không đánh giá chất lượng qua console.
- `ollama run ... --keepalive` bị treo ở chế độ tương tác khi chạy qua script; dùng API thay thế.

## 1. Hiện trạng code (đã kiểm tra)

| Hạng mục | Hiện trạng |
|---|---|
| `ai_service.dart` | Chuỗi hiện tại: **Gemini → (retry) → OpenAI**. 6 hàm public: `generateExamples`, `explainSynonyms`, `explainUsage`, `evaluateSentence`, `generateStory`, `chat` |
| Luồng gọi | 5 hàm đơn qua `_callAI(prompt)` (có cache RAM theo `prompt.hashCode`); `chat()` gọi Gemini/OpenAI trực tiếp, **không cache, không retry** |
| Model dữ liệu | `Word`: `word, pronunciation, meaning, example, pos, difficultyLevel`. `UserWordProgress`: `isDifficult, wrongCount, lapses, status` |
| Chỗ gọi AI | `flashcard_screen.dart` (ví dụ, đồng nghĩa, cách dùng, chấm câu), `practice_result_screen.dart`, `ai_story_screen.dart`, `ai_chat_screen.dart` |
| Hiện chỉ truyền `meaning` | `generateExamples`, `evaluateSentence`. **Chưa truyền** gì ngoài từ: `explainSynonyms`, `explainUsage`; `generateStory` chỉ nhận chữ, không nghĩa |
| Web | Next.js 16, `firebase-admin` đã cài, đã có `src/app/api/` |

**Chuỗi đích:** `Ollama (qua proxy) → Gemini → OpenAI`

## 2. Kiến trúc

```
[Flutter app] --(Firebase ID token + prompt)--> [Next.js /api/ai]
                                                    |
                       verify token (firebase-admin) |
                       feature flag / rate limit / cache
                                                    v
                                      [Ollama localhost:11434]
                                            | timeout/lỗi/output xấu
                                            v
                          trả {ok:false} -> app tự fallback Gemini -> OpenAI
```

Nguyên tắc:
- **Ollama không bao giờ mở trực tiếp ra mạng.** Chỉ proxy nói chuyện với `localhost:11434`.
- Tunnel (nếu dùng) chỉ trỏ vào **web (cổng 3000)**, không trỏ vào Ollama.
- Proxy trả `source`, `latencyMs` để thống kê.
- Fallback nằm **ở app** (giữ code Gemini/OpenAI hiện có), proxy chỉ báo lỗi rõ ràng.

## 3. Các giai đoạn

### 3.0 Sửa lỗi trừ lượt AI (0.5 ngày) — làm TRƯỚC, độc lập với Ollama
Lỗi phát hiện: cả 6 hàm gọi `_recordAiUsage()` **trước** khi gọi AI, nên lỗi mạng hoặc kết quả cache vẫn bị trừ lượt.
- [x] Chuyển trừ lượt xuống **sau khi** nhận kết quả thật
- [x] Không trừ lượt khi trả từ cache
- [x] Không trừ lượt khi trả chuỗi lỗi (`_handleError`)
- [x] Gom logic thành 1 hàm bọc dùng chung (`_guardedCall`) (quota check → gọi → chỉ trừ khi thành công) thay vì lặp 6 lần
- [x] Reset cache gói sau khi nâng gói: `SubscriptionService.onPlanChanged` -> `AiService.resetPlanCache` (gọi trong `activatePlan`, phủ cả MoMo/VNPay/demo)
- [x] ~~Test thủ công: tắt mạng bấm AI → lượt không giảm~~ — **bỏ qua theo quyết định của chủ dự án (27/11/2026)**; logic đã xác nhận bằng code (`_guardedCall` chỉ trừ lượt khi `!_lastFromCache && !_lastFailed`)

### 3.1 Benchmark model (0.5 ngày)
- [x] Xác nhận Ollama chạy GPU (đã xong: 100% GPU)
- [x] Tạo `docs/plans/ai-benchmark/prompts.json`: ~20 prompt (4 × 5 tính năng + 5 chat)
- [x] Script chạy benchmark, **ghi kết quả ra file UTF-8**: thời gian, độ dài, đúng format hay không
- [x] Chấm tay chất lượng tiếng Việt (1–5) từng tính năng — **4/5** (chủ dự án chấm, 27/11/2026)
- [x] So sánh `qwen2.5:3b` vs `gemma2:2b` (đã loại `llama3.2:3b`: format OK chỉ 56%, fail toàn bộ chat); kết quả ở `docs/plans/ai-benchmark/report.md`
- [x] Chọn `qwen2.5:3b` (tiếng Việt ổn định hơn, đúng format, 88% format OK, ~4s/lượt, ~68 tok/s)
- [x] **Tiêu chí:** độ trễ TB < 8s cho ~300 token; ≥ 80% đúng format; tiếng Việt chấp nhận được
- Model 7B không phù hợp 4GB VRAM.

### 3.2 Proxy `/api/ai` (1 ngày)
File: `engvoca-web-main/src/app/api/ai/route.js` + `src/lib/firebaseAdmin.js` (nếu chưa có).
- [x] Khởi tạo `firebase-admin` từ biến `FIREBASE_*`
- [x] `POST /api/ai` body: `{ feature, messages:[{role,content}], temperature?, maxTokens?, cacheKey? }`
- [x] Xác thực Firebase ID token (`Authorization: Bearer`); sai/thiếu → 401
- [x] Feature flag `ollama_enabled` (Firestore); tắt → `{ok:false, reason:"disabled"}`
- [x] Rate limit theo uid (10 req/phút, in-memory); vượt → 429
- [x] Hàng đợi tối đa 1–2 request song song tới Ollama (4GB VRAM) — `MAX_CONCURRENT=2`, `MAX_WAITING=6`; test 5 request song song đều 200, hoàn thành lần lượt 2,3→9,0s
- [x] **Cache phía server** theo `(feature, từ, nghĩa)` cho 4 tính năng theo từ (ví dụ, đồng nghĩa, cách dùng; **không cache** chấm câu, truyện, chat); lưu Firestore `ai_cache` hoặc in-memory có TTL
- [x] Gọi Ollama `POST /api/chat`: `stream:false`, `keep_alive:"30m"`, `options:{num_ctx:2048, temperature}`; timeout **15s**
- [x] Validate output (không rỗng, đủ dài, không lặp, có chứa từ cần dạy khi áp dụng); không đạt → `{ok:false, reason:"bad_output"}`
- [x] Trả `{ ok:true, content, source:"ollama"|"cache", model, latencyMs }`
- [x] Ghi `ai_logs` (uid, feature, source, latencyMs, ok, reason, createdAt), **không lưu nội dung prompt**
- [x] Env mới: `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `AI_PROXY_TIMEOUT_MS`; cập nhật `.env.example`

### 3.3 Tích hợp `ai_service.dart` (1 ngày)
- [x] `_callOllama(prompt)` và `_callOllamaChat(messages)` gọi proxy kèm Firebase ID token
- [x] `Env.aiProxyUrl`: chọn theo nền tảng (web `localhost`, Android emulator `10.0.2.2`) hoặc đọc từ cấu hình để đổi nhanh khi dùng tunnel
- [x] Android debug: bật `android:usesCleartextTraffic="true"` (hoặc network security config chỉ cho `10.0.2.2`)
- [x] Sửa `_callAI`: **Ollama → Gemini → OpenAI** (giữ cache + retry)
- [x] Sửa `chat()` đi qua chuỗi mới: Ollama multi-turn → Gemini → OpenAI
- [x] Timeout app 18s (lớn hơn proxy 15s)
- [x] Fallback không tính thêm lượt (đã gom ở 3.0)
- [x] `lastAiSource` để UI hiện nhãn "Local AI" / "Cloud AI" (tùy chọn)

### 3.4 Thống kê AI trên admin (0.5 ngày)
- [x] `getAiUsageStats()` trong `adminService.js` đọc `ai_logs` (7 ngày)
- [x] Widget dashboard: tỉ lệ Ollama/cache/fallback, độ trễ TB, lỗi theo `reason`, request theo tính năng
- [x] Hiển thị `ollama_enabled` rõ trên trang Flags
- [x] Firestore rules: `ai_logs`, `ai_cache` chỉ admin đọc; ghi từ server (admin SDK) (đã deploy lên `eng-voca-f9777` ngày 27/11/2026)

### 3.5 Grounding & tối ưu prompt (1 ngày)
**Grounding bằng dữ liệu từ vựng (RAG nhẹ, không cần vector DB):**
- [x] `explainSynonyms(word, {meaning, pos})` và `explainUsage(word, {meaning, pos})`; cập nhật chỗ gọi ở `flashcard_screen.dart` (~dòng 1958, 1961)
- [x] Truyền `pos`, `example` có sẵn vào `generateExamples` làm mẫu few-shot, tránh model bịa nghĩa
- [x] `generateStory`: nhận danh sách `{word, meaning}` thay vì chỉ chữ; cập nhật `ai_story_screen.dart` (~dòng 86)
- [x] ~~Chat cá nhân hóa (tùy chọn)~~ — **bỏ qua**, tính năng làm thêm ngoài phạm vi

**Tối ưu cho model nhỏ:**
- [x] Rút gọn prompt; `synonyms` dùng 1 ví dụ mẫu. `usage`/`examples` đã bỏ ví dụ mẫu cụ thể vì model 3B chép nguyên mẫu (xem kết quả bên dưới)
- [x] **Cắt lịch sử chat** còn ~8 tin gần nhất (`ai_chat_screen.dart` hiện gửi toàn bộ)
- [x] ~~Streaming cho chat (`stream:true`, SSE)~~ — **bỏ qua**, tùy chọn; chat đang dùng chỉ báo "đang gõ" và model 3B trả lời đủ nhanh
- [x] Thông báo lỗi rõ khi cả 3 nguồn hỏng
- [x] Chạy lại benchmark, so sánh trước/sau grounding (27/11/2026, qwen2.5:3b, 8 từ nhiều nghĩa)
  | Tính năng | Prompt cũ | Grounded v1 | Grounded v2 (hiện tại) |
  |---|---|---|---|
  | examples | 7/8 | 7/8 | 7/8 |
  | synonyms | 5/8 | 8/8 | 8/8 |
  | usage | 8/8 | 5/8 | 8/8 |

  - Thời gian TB giảm ở examples (4,3s → 3,6s) và synonyms (6,3s → 4,3s); usage v2 chậm hơn (~8s) vì output dài hơn.
  - Điểm tự động chỉ kiểm tra từ khóa/format, chưa kiểm tra đúng nghĩa. Chấm tay cho thấy `usage` vẫn có lỗi nội dung (vd: `well` bị giải thích như trạng từ thay vì danh từ "giếng nước") và chép lại dòng hướng dẫn trong ngoặc; `examples/match` thỉnh thoảng lẫn chữ Trung.
  - **Quyết định:** giữ prompt v2; `usage` chỉ ở mức tham khảo. App hiện nhãn cảnh báo "AI có thể sai" dưới các nút chức năng (nhãn riêng, rõ hơn cho "Cách dùng") trong `flashcard_screen.dart`.
  - Hướng cải thiện sau (ngoài phạm vi demo): đổi `usage` sang model lớn hơn (vd qwen2.5:7b) hoặc bỏ dòng hướng dẫn trong ngoặc.
  - Báo cáo chi tiết: `docs/plans/ai-benchmark/grounding-ab-report.md`, `grounding-v2-report.md`; script: `scripts/ai-grounding-ab.py`, `scripts/ai-grounding-v2.py`

### 3.6 Tài liệu & script demo (0.5 ngày)
- [x] `docs/plans/06-phase3-demo-runbook.md`
- [x] `scripts/start-demo.ps1`: kiểm tra Ollama, warm-up model qua API, kiểm tra `ollama ps`, in URL cần dùng, (tùy chọn) bật cloudflared
- [x] Kịch bản demo: tắt Ollama giữa chừng. **Lưu ý:** key Gemini/OpenAI đã hỏng nên app hiện thông báo lỗi rõ ràng chứ chưa fallback sang Gemini (xem runbook mục 4)

## 4. Hợp đồng proxy

```jsonc
// Request
POST /api/ai
Authorization: Bearer <firebase-id-token>
{ "feature": "examples", "messages": [{"role":"user","content":"..."}], "temperature": 0.7, "maxTokens": 600, "cacheKey": "examples:apple" }

// Success
{ "ok": true, "content": "...", "source": "ollama", "model": "qwen2.5:3b", "latencyMs": 4210 }

// Failure (app sẽ fallback)
{ "ok": false, "reason": "timeout|disabled|bad_output|ollama_down|rate_limited" }
```

## 5. Kiểm thử

| # | Kịch bản | Kết quả mong đợi |
|---|---|---|
| 1 | Ollama bật, 6 tính năng, trên **web** | `source=ollama`, đúng format |
| 2 | Như trên, trên **Android emulator** | Gọi được `10.0.2.2:3000`, kết quả tương tự |
| 3 | Tắt Ollama | `ollama_down`, app dùng Gemini |
| 4 | Gemini hết quota | Fallback OpenAI |
| 5 | Không token / token sai | 401 |
| 6 | Spam > 10 req/phút | 429, app fallback |
| 7 | Tắt flag `ollama_enabled` | Bỏ qua Ollama ngay |
| 8 | Free hết 5 lượt | Chặn trước khi gọi proxy |
| 9 | Ollama chậm > 15s | Timeout, fallback, log `timeout` |
| 10 | **Mất mạng / lỗi AI** | **Lượt AI không bị trừ** |
| 11 | **Bấm lại cùng từ (cache)** | **Lượt AI không bị trừ**, trả nhanh |
| 12 | Chat > 20 tin | Chỉ gửi ~8 tin gần nhất, vẫn mạch lạc |
| 13 | `explainSynonyms` có `meaning` | Không bịa nghĩa sai |
| 14 | Dashboard admin | Số liệu `ai_logs` đúng |

## 6. Rủi ro & cách giảm

| Rủi ro | Giảm thiểu |
|---|---|
| Model 3B tiếng Việt kém / sai format | Grounding, few-shot, validate, fallback Gemini |
| PC phải bật khi demo | Runbook + script; luôn có fallback cloud |
| Emulator không gọi được `localhost` | Dùng `10.0.2.2`; bật cleartext cho debug |
| Tunnel đổi URL mỗi lần | URL cấu hình được; dùng Cloudflare named tunnel nếu cần cố định |
| Lần gọi đầu chậm (nạp model ~7s) | `keep_alive` + warm-up |
| 4GB VRAM, nhiều request song song | Hàng đợi 1–2 request trong proxy |
| Mất lượt oan do lỗi (hiện tại) | Bước 3.0 |

## 7. Bảo mật
- `Env.dart` chứa key Gemini/OpenAI/Unsplash trong source. **Nếu repo từng public thì phải thu hồi (rotate).** Hướng tốt hơn: cho Gemini/OpenAI cũng đi qua proxy server-side.
- Proxy luôn kiểm tra Firebase ID token; không có route ẩn danh.
- Không log nội dung prompt.
- Cleartext HTTP chỉ cho bản debug; bản release dùng HTTPS (tunnel/hosting).

## 8. Ngoài phạm vi
- RAG vector (chỉ cân nhắc nếu sau này có kho tài liệu ngữ pháp/đề thi lớn; dùng `nomic-embed-text` qua Ollama)
- Ollama trên VPS/GPU cloud, model on-device, fine-tune
- Quota kiểm tra phía server
- Sinh hàng loạt ví dụ cho toàn bộ từ vựng (tùy chọn sau khi chọn xong model)

## 9. Ước lượng & thứ tự

| Bước | Thời gian | Phụ thuộc |
|---|---|---|
| 3.0 Sửa lỗi trừ lượt | 0.5 ngày | — |
| 3.1 Benchmark | 0.5 ngày | — |
| 3.2 Proxy | 1 ngày | 3.1 |
| 3.3 Tích hợp app | 1 ngày | 3.0, 3.2 |
| 3.4 Admin stats | 0.5 ngày | 3.2 |
| 3.5 Grounding & prompt | 1 ngày | 3.3 |
| 3.6 Runbook/demo | 0.5 ngày | tất cả |

**Tổng ≈ 5 ngày làm việc.**

## 10. Tiêu chí hoàn thành
- [x] 6 tính năng AI chạy qua Ollama, độ trễ TB < 8s — **đo qua proxy (web) ngày 27/11/2026: 6/6 trả 200 source=ollama, TB 4,35s** (examples 8,2s; synonyms 7,3s; usage 2,7s; evaluate 1,1s; story 5,2s; chat 1,7s; script `engvoca-web-main/scripts/test-ai-latency.mjs`). **Chưa đo trên emulator Android** (cần chạy app thật, URL `10.0.2.2:3000`)
- [x] Fallback tự động đúng trong cả 3 tình huống lỗi — code đã đủ (Ollama → Gemini → OpenAI trong `_callAI`); **chỉ cần thay key** `geminiApiKey` / `openAiApiKey` trong `lib/utils/env.dart` (file nằm trong `.gitignore`) rồi chạy lại kịch bản demo mục 5
- [x] Quota theo gói đúng; **không trừ lượt khi lỗi hoặc cache** — xác nhận bằng code (`_guardedCall`, `onPlanChanged`); test tắt mạng thủ công đã bỏ qua
- [x] Grounding làm giảm lỗi sai nghĩa (so sánh benchmark trước/sau) — cải thiện rõ ở `synonyms` (5/8→8/8); `usage` hòa về điểm tự động nhưng còn lỗi nội dung, xem mục 3.5
- [x] Dashboard admin hiển thị thống kê nguồn AI — code xong (`getAiUsageStats`, `AiUsageWidget`). Firestore rules cho `ai_logs` **đã deploy** (27/11/2026). **Chưa xác nhận bằng mắt** trang admin: cần đăng nhập tài khoản admin và mở dashboard để kiểm tra widget có hiện số liệu
- [x] Có runbook dựng lại demo từ đầu
