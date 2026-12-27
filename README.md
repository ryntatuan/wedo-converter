# WeDoConverter

Hệ thống tự động chuyển đổi tài liệu hướng dẫn **LEGO Education WeDo 2.0** (PDF & thư mục ảnh) trong `Docs/` thành các slide lắp ráp tương tác giống ứng dụng WeDo 2.0 gốc cho trẻ em.

## Kiến trúc
- **Build-time CLI (`tools/converter/`):** Quét `Docs/Wedo 2.0`, chuẩn hóa ASCII slug (loại `#`, `U+200B`, ký tự non-ASCII), tự nhận diện & tách bố cục (Kiểu A 1 bước/trang, Kiểu B 2 bước dọc, Kiểu C 2 cột lưới, thư mục ảnh + slide lập trình), che QR/watermark, nén WebP + thumbnail và xuất `qa-report.html`.
- **Kid App (`app/`):** Web App React + TypeScript + Vite + Tailwind CSS giao diện **Tiếng Việt**, đóng gói Android APK offline bằng **Capacitor** (`app/android/`) + **GitHub Actions CI**.

## Cài đặt lần đầu

```bash
# 1. Cài đặt thư viện Python cho công cụ chuyển đổi PDF
pip install -r tools/converter/requirements.txt

# 2. Cài đặt thư viện giao diện & Capacitor (npm)
npm run install:app
```

## Các câu lệnh vận hành

```bash
# 1. Chuyển đổi bộ mẫu đại diện (đủ 4 kiểu PDF + thư mục ảnh)
npm run generate:sample

# 2. Chuyển đổi toàn bộ tài liệu trong Docs/Wedo 2.0
npm run generate

# 3. Chạy thử Web App (mở trên trình duyệt máy tính hoặc tablet cùng mạng LAN)
npm run dev

# 4. Build bản Web tĩnh vào app/dist/ (tự động loại qa-report.html)
npm run build

# 5. Xem thử bản đã build
npm run preview
```

Tùy chọn CLI nâng cao:
```bash
# Chỉ chuyển đổi 1 khóa học cụ thể
python tools/converter/cli.py --course "Early Course"

# Dùng thư mục đầu vào khác
python tools/converter/cli.py --input "D:/path/to/pdfs"

# Bỏ qua cache và render lại từ đầu
python tools/converter/cli.py --profile sample --force
```

## Build Android APK (GitHub Actions CI & Local)

### Cách 1: Build tự động trên GitHub Actions (Khuyên dùng — không cần cài Android SDK)
1. **Chuẩn bị gói bài học (tùy chọn):**
   ```bash
   npm run pack:content
   ```
   Lệnh này đóng gói `app/public/content/` (loại `qa-report.html`) thành `release/wedo-content.zip`. Upload file zip đó lên **GitHub Release** (hoặc link tải trực tiếp).
2. Vào tab **Actions** trên GitHub → chọn **Build Android APK** → bấm **Run workflow**:
   - **Nếu có link zip bài học:** dán vào ô `content_zip_url`.
   - **Nếu để trống:** CI tự động tạo 1 bài Demo nhỏ để bạn kiểm thử bản APK ngay.
3. Chờ workflow chạy xong → tải artifact **`WeDoBuilder-android-apk`** về và cài lên tablet Android (100% offline).

### Cách 2: Build trực tiếp trên máy Windows (cần JDK 21 + Android SDK)
```bash
npm run build:apk      # Build APK từ dữ liệu đã gen sẵn
npm run release:apk    # Chạy nối tiếp generate -> build -> build:apk
```

## Kiểm duyệt kết quả & Tinh chỉnh thủ công
- Mở `app/public/content/qa-report.html` trên trình duyệt để xem thống kê, dung lượng WebP và ảnh xem trước từng bài học.
- Chỉnh vùng che QR/watermark hàng loạt tại `config/overrides/default-masks.json`.
- Chỉnh tên tiếng Việt, chế độ tách bước (`single` / `split-2-rows` / `split-2-cols`), ẩn trang thừa (`skipPages`) hoặc tọa độ cắt riêng (`cropBoxes`) tại `config/overrides/lesson-overrides.json`.
- Chạy lại `npm run generate` — hệ thống dùng **incremental cache** (`.converter-cache.json`) nên chỉ xử lý lại các file mới hoặc vừa đổi cấu hình.

## Đẩy code lên GitHub
> Thư mục `Docs/` (~2 GB), `app/public/content/`, `release/`, `node_modules/`, thư mục build Android tạm và `.converter-cache.json` đã được loại trong `.gitignore`.

```bash
git add .
git commit -m "feat: add Capacitor Android project and APK CI workflow"
git push
```

## Tài liệu kế hoạch
- [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md)
- [IMPLEMENTATION_PLAN.html](./IMPLEMENTATION_PLAN.html)
