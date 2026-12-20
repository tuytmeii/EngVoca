# Runbook demo Phase 3 - Local AI (Ollama)

Tai lieu nay huong dan chuan bi va chay demo tinh nang AI chay local (Ollama) cua EngVoca.

## 1. Tong quan

- App Flutter goi **proxy Next.js** `/api/ai`, proxy goi **Ollama** tren may (model `qwen2.5:3b`).
- Thu tu nguon AI: **Ollama -> Gemini -> OpenAI** (tất cả đi qua Next.js proxy; key cloud chỉ nằm ở `.env.local` server).
- **Luu y:** Gemini đã cấu hình ở server `.env.local`; OpenAI đang để trống. Khi Ollama lỗi, proxy sẽ fallback sang Gemini. Nếu Gemini cũng không khả dụng, app hiện thông báo lỗi rõ ràng.
- Model 3B manh o dinh dang, **yeu o noi dung ngu phap tinh** (xem muc 6).

## 2. Yeu cau truoc khi demo

| Muc | Gia tri |
|---|---|
| May | GPU RTX 3050 Laptop 4GB, nen con trong >= 3GB VRAM |
| Ollama | Da cai, model `qwen2.5:3b` da pull |
| Web | `engvoca-web-main`, chay o cong 3000 |
| App | Flutter, dang nhap bang tai khoan co Firebase ID token hop le |
| Co `ollama_enabled` | Bat trong Admin -> Flags (banner Local AI o dau trang) |
| Dong bot app nang | Dong trinh duyet/IDE khong can thiet de giu RAM va VRAM |

## 3. Khoi dong (moi lan demo)

1. Chay script chuan bi:
   ```
   powershell -ExecutionPolicy Bypass -File scripts/start-demo.ps1
   ```
   Script kiem tra Ollama, model, warm-up (`keep_alive` 30 phut), `ollama ps` (mong doi `100% GPU`), cong 3000, va in URL proxy theo noi chay app.
2. Chay web (neu cong 3000 chua co gi):
   ```
   cd engvoca-web-main
   npm run dev
   ```
3. Chay app Flutter theo noi demo:

| Noi chay | Lenh |
|---|---|
| Web (Chrome/Edge) | `flutter run -d chrome` |
| Android emulator | `flutter run -d emulator-5554` |
| Dien thoai cung Wi-Fi | `flutter run --dart-define=AI_PROXY_URL=http://<IP LAN>:3000/api/ai` va web chay bang `npx next dev -H 0.0.0.0`, mo firewall cong 3000 |
| Dien thoai khac mang | `scripts/start-demo.ps1 -Tunnel` (can `winget install Cloudflare.cloudflared`), roi `--dart-define=AI_PROXY_URL=https://xxxx.trycloudflare.com/api/ai` |
## 4. Kich ban demo (goi y ~10 phut)

| # | Buoc | Dieu can thay |
|---|---|---|
| 1 | Mo flashcard, bam **Vi du** cho mot tu (vd `adopt`) | Co 3 cau, kem dich tieng Viet, dung dinh dang. Lan dau ~3-8s |
| 2 | Bam lai **cung tu** | Tra ve gan nhu tuc thi (cache), **khong tru luot AI** |
| 3 | Bam **Dong nghia** | Co so sanh co chinh tu do. Neu ra loi, bam thu lai |
| 4 | Viet cau o tinh nang **Danh gia cau** | Co Danh gia / Nhan xet / Cau hoan chinh, ~2s |
| 5 | Mo **AI Chat**, hoi dap vai luot | Tra loi tieng Anh 2-4 cau; chat chi gui ~8 tin gan nhat |
| 6 | Mo **Truyen** voi 3-5 tu | Truyen ngan co in dam cac tu va danh sach nghia |
| 7 | Mo **Admin -> Dashboard** | Widget Local AI hien ty le Ollama/cache/loi, do tre TB, request theo tinh nang |
| 8 | Mo **Admin -> Flags**, tat `ollama_enabled` roi dung AI lai | App bo qua Ollama ngay (se bao loi vi khong con cloud) |

### Kịch bản phụ: tắt Ollama giữa chừng

1. Tắt Ollama: `Stop-Process -Name ollama* -Force` hoặc thoát từ khay hệ thống.
2. Dùng một tính năng AI trong app.
3. Kết quả mong đợi: proxy thử Gemini server-side. Nếu Gemini không khả dụng (hoặc key hết quota), app hiện thông báo lỗi rõ ràng; lượt AI chỉ bị tính nếu có kết quả thành công.
4. Bật lại: chạy `scripts/start-demo.ps1`, thử lại.

### Kịch bản phụ: fallback Gemini khi tắt Ollama

1. Đảm bảo `GEMINI_API_KEY` đã có trong `engvoca-web-main/.env.local` và restart Next.js.
2. Tắt flag `ollama_enabled` trong Admin → Flags (hoặc dừng Ollama).
3. Gọi một tính năng AI; kỳ vọng proxy trả `source=gemini`, quota vẫn chỉ tăng 1 lượt.
4. Nếu thấy `not_configured`/`cloud_error`, kiểm tra `.env.local`, model và log server; không thêm key vào Flutter.
5. Bật lại Ollama/flag trước demo Local AI.


| Ly do (proxy) | Thong bao nguoi dung thay |
|---|---|
| `bad_output` | AI noi bo tra ket qua chua hop le, hay bam thu lai |
| `ollama_down` | Ollama không phản hồi; proxy thử Gemini tiếp, nếu cloud cũng lỗi thì app báo không có nguồn AI khả dụng |
| `rate_limited` | Gui qua nhanh, doi mot chut |
| `timeout` | AI phan hoi qua lau |
| khac | Khong co nguon AI nao kha dung luc nay |

## 6. Gioi han da biet (noi that voi nguoi xem)

- Model `qwen2.5:3b` **dung dinh dang** nhung **noi dung ngu phap co the sai**, dac biet tinh nang **Cach dung (usage)**: vd tu `happy` co the ra cau truc sai. Khong nen trinh bay day la nguon kien thuc dang tin cay tuyet doi.
- Tinh nang **Dong nghia** co the khong nhac tu goc; khi do proxy tra `bad_output` va app bao loi, bam thu lai.
- Thu `qwen2.5:7b` da duoc danh gia: tot hon o `usage` nhung cham gap 2-3 lan (55% CPU / 45% GPU do 4GB VRAM), co nguy co qua thoi gian cho 18s. **Chua dung.**
- Hang doi toi da 2 request dong thoi va toi da 6 request cho; vuot qua se bi tu choi. Tai song song chua duoc kiem thu.
- `firestore.rules` cho `ai_logs` / `ai_cache` **chua deploy** len Firebase: widget admin se bi chan doc cho den khi deploy.

## 7. Su co thuong gap

| Hien tuong | Cach xu ly |
|---|---|
| Lan goi dau cham (~7s) | Chay `scripts/start-demo.ps1` truoc de warm-up |
| `ollama ps` khong phai 100% GPU | Dong app dung nhieu VRAM/RAM; kiem tra `nvidia-smi` |
| Emulator khong goi duoc proxy | Dung `10.0.2.2:3000`, ban debug da bat cleartext |
| App bao `ollama_down` | `ollama serve`, hoac chay lai `scripts/start-demo.ps1` |
| Runtime proxy test | Script `scripts/test-ai-proxy.mjs` đã lấy được Firebase ID token và nhận `source=ollama`; chưa xác nhận `source=gemini` vì chưa được tắt flag trong môi trường test |
| 401 tu proxy | Dang nhap lai de lay ID token moi |
| 429 | Doi 1 phut (gioi han 10 request/phut/nguoi dung) |
| Dien thoai that khong goi duoc | Kiem tra firewall cong 3000, dung `-H 0.0.0.0` hoac tunnel |
| Admin dashboard bao loi quyen khi doc `ai_logs` | Deploy `firestore.rules` |

## 8. Sau demo

- Giai phong VRAM: `ollama stop qwen2.5:3b`.
- Tat tunnel (Ctrl+C) neu da bat.