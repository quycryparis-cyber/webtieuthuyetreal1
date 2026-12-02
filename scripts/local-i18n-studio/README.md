# 🌐 Local i18n Dev Studio — Bi Novel Studio

Công cụ cục bộ **riêng trên máy tác giả** giúp:
1. **Dò tự động 100% chỗ chưa dịch** trên toàn bộ `index.html`, `danglovepdf.html`, `miscFunHub.js`, `mod01`→`mod54` và `modules/**/*.js` bằng AST parser (`acorn`) + trình phân tích HTML, đối chiếu chuẩn với cả 5 tệp `i18n_lang_*.js` (`exact`, `promptExact`, `patterns`, `promptPatterns`) và luật động trong `mod30`.
2. **Phát hiện đủ 3 loại vấn đề** với `franc` + kiểm tra tập ký tự (`Việt / Hanzi / Hangul / Kana`) + `opencc-js`:
   - Chuỗi tiếng Việt chưa có bản dịch (kèm đúng tên tệp + số dòng).
   - Lệch khóa giữa 5 tệp `EN / zh-CN / zh-TW / KO / JA`.
   - Bản dịch nghi ngờ sai ngôn ngữ, sót tiếng Việt hoặc sót chữ Giản thể trong `zh-TW`.
3. **Dịch thô Offline 100% miễn phí trọn đời với 2 lõi tích hợp:**
   - **Lõi 1 (Ưu tiên cao nhất khi máy có Ollama):** Ollama Local LLM (`qwen2.5:7b` / `qwen2.5:3b` / `gemma3`, Apache-2.0) — dịch theo lô kèm ngữ cảnh nút UI và từ điển thuật ngữ cố định của Bi Novel Studio.
   - **Lõi 2 (Thuần Node.js — không cần cài Ollama/Python):** `@huggingface/transformers` chạy mô hình `Xenova/nllb-200-distilled-600M` (ONNX cục bộ trong `.cache/`).
   - **Hậu xử lý chuẩn Đài Loan:** `opencc-js` (`cn` → `twp` & `t` → `twp`) tự đổi từ vựng & chữ Phồn thể Đài Loan chuẩn (VD: `软件`→`軟體`, `网络`→`網路`, `文件`→`檔案`).
   - **Lá chắn Token:** Bảo vệ nguyên vẹn emoji, biến `$1` / `${...}`, thẻ HTML và tên thương hiệu (`Bi`, `ĐăngLovePDF`, `ĐăngScammer`, `ĐăngLườiChépTay`, `Mai Hải Đăng`, `VietQR`...).
4. **An toàn tuyệt đối & 0 KB vào app người dùng:**
   - Nằm trong `scripts/local-i18n-studio/` nên `node scripts/prepare-dist.mjs` loại trừ 100% (tăng **0 KB** cho `dist-app/`).
   - Thư mục `node_modules/`, `.cache/`, `.backups/` được loại trừ khỏi cả Git (`.gitignore`) và Google Drive Sync (`scripts/sync-to-gdrive.mjs`).
   - Mỗi lần bấm **💾 Ghi vào 5 tệp**, công cụ tự sao lưu cả 5 tệp gốc vào `.backups/<timestamp>/` và tự chạy `node --check` 5/5 tệp; nếu bất kỳ tệp nào lỗi cú pháp sẽ tự động khôi phục ngay lập tức.

---

## 🚀 Cách Mở Nhanh

### Cách 1 (1 cú bấm đúp trên Windows)
Bấm đúp vào tệp **`Mo_Cong_Cu_Dich_Local.bat`** (đặt sẵn tại `Code/Code true/Mo_Cong_Cu_Dich_Local.bat` hoặc `Code/Code true/scripts/local-i18n-studio/Mo_Cong_Cu_Dich_Local.bat`). Trình duyệt sẽ tự mở tại:
```text
http://127.0.0.1:4199
```

### Cách 2 (Chạy bằng dòng lệnh)
```bash
node "Code/Code true/scripts/local-i18n-studio/server.mjs"
```

### Quét nhanh qua Terminal (không cần mở trình duyệt)
```bash
node "Code/Code true/scripts/local-i18n-studio/scanner.mjs"
```

---

## 🧠 Tùy Chọn Bật Lõi 1 (Ollama Qwen2.5 — Chất Lượng Bản Xứ Cao Nhất)

Mặc định không cần cài gì thêm bạn vẫn chạy được ngay **Lõi 2 (NLLB-200 ONNX)**. Nếu máy bạn có RAM ≥ 8 GB và muốn dịch tự nhiên sát văn phong bản xứ nhất bằng **Lõi 1 (Ollama)**:

1. Tải và cài đặt Ollama miễn phí tại https://ollama.com
2. Mở Terminal / PowerShell và tải 1 trong các mô hình gọn nhẹ:
   ```bash
   ollama pull qwen2.5:7b    # Khuyên dùng (RAM 16GB+)
   # hoặc bản nhẹ hơn cho laptop RAM 8GB:
   ollama pull qwen2.5:3b
   ```
3. Mở lại Local i18n Dev Studio — thanh trên cùng sẽ tự động sáng xanh **🟢 Lõi 1 Ollama** và ưu tiên sử dụng ngay!
