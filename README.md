# WeDoConverter

Hệ thống tự động chuyển đổi tài liệu hướng dẫn **LEGO Education WeDo 2.0** (PDF & thư mục ảnh) trong `Docs/` thành các slide lắp ráp tương tác giống ứng dụng WeDo 2.0 gốc cho trẻ em.

## Kiến trúc
- **Build-time CLI (`tools/converter/`):** Quét `Docs/Wedo 2.0`, chuẩn hóa ASCII slug (loại `#`, `U+200B`, ký tự non-ASCII), tự nhận diện & tách bố cục (Kiểu A 1 bước/trang, Kiểu B 2 bước dọc, Kiểu C 2 cột lưới, thư mục ảnh + slide lập trình), che QR/watermark, nén WebP + thumbnail và xuất `qa-report.html`.
- **Kid App (`app/`):** Web App React + TypeScript + Vite + Tailwind CSS giao diện **Tiếng Việt** (sẵn sàng đóng gói Android APK bằng Capacitor + GitHub Actions CI ở Giai đoạn 3).

## Cài đặt lần đầu

```bash
# 1. Cài đặt thư viện Python cho công cụ chuyển đổi PDF
pip install -r tools/converter/requirements.txt

# 2. Cài đặt thư viện giao diện (npm)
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

# 4. Build bản Web tĩnh vào app/dist/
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

## Kiểm duyệt kết quả & Tinh chỉnh thủ công
- Mở `app/public/content/qa-report.html` trên trình duyệt để xem thống kê, dung lượng WebP và ảnh xem trước từng bài học.
- Chỉnh vùng che QR/watermark hàng loạt tại `config/overrides/default-masks.json`.
- Chỉnh tên tiếng Việt, chế độ tách bước (`single` / `split-2-rows` / `split-2-cols`), ẩn trang thừa (`skipPages`) hoặc tọa độ cắt riêng (`cropBoxes`) tại `config/overrides/lesson-overrides.json`.
- Chạy lại `npm run generate` — hệ thống dùng **incremental cache** (`.converter-cache.json`) nên chỉ xử lý lại các file mới hoặc vừa đổi cấu hình.

## Đẩy code lên GitHub
> Thư mục `Docs/` (~2 GB), `app/public/content/`, `node_modules/` và `.converter-cache.json` đã được loại trong `.gitignore` để tránh vượt giới hạn dung lượng của GitHub.

```bash
git init -b main
git add .
git commit -m "feat: initial WeDoConverter CLI and Vietnamese web app"
git remote add origin https://github.com/<tai-khoan>/<ten-repo>.git
git push -u origin main
```

Sau khi push lên nhánh `main`, workflow [ci.yml](.github/workflows/ci.yml) sẽ tự động kiểm tra build Web App và cú pháp Python.

## Tài liệu kế hoạch
- [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md)
- [IMPLEMENTATION_PLAN.html](./IMPLEMENTATION_PLAN.html)
