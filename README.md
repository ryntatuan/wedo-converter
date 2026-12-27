# WeDoConverter

Hệ thống tự động chuyển đổi tài liệu hướng dẫn **LEGO Education WeDo 2.0** (PDF & thư mục ảnh) trong `Docs/` thành các slide lắp ráp tương tác giống ứng dụng WeDo 2.0 gốc cho trẻ em.

## Kiến trúc
- **Build-time CLI (`tools/converter/`):** Quét `Docs/Wedo 2.0`, chuẩn hóa ASCII slug (loại `#`, `U+200B`, ký tự non-ASCII), tự nhận diện & tách bố cục (Kiểu A 1 bước/trang, Kiểu B 2 bước dọc, Kiểu C 2 cột lưới, thư mục ảnh + slide lập trình), che QR/watermark, nén WebP + thumbnail và xuất `qa-report.html`.
- **Kid App (`app/`):** Web App React + TypeScript + Vite + Tailwind CSS giao diện **Tiếng Việt**, đóng gói Android APK offline bằng **Capacitor** (`app/android/`) + **GitHub Actions CI**.
  - Khi mở trên **Web**, trang chủ hiển thị thêm mục **Tải ứng dụng WeDo Builder (.apk)**.
  - Khi mở trong **app Android APK**, mục tải APK tự động ẩn đi.

## Cài đặt lần đầu

```bash
# 1. Cài đặt thư viện Python cho công cụ chuyển đổi PDF
pip install -r tools/converter/requirements.txt

# 2. Cài đặt thư viện giao diện & Capacitor (npm)
npm run install:app
```

## Quy trình làm việc hàng ngày (Từ PDF → Web + APK tự động)

```bash
# 1. Chuyển đổi bộ mẫu hoặc toàn bộ PDF trong Docs/Wedo 2.0
npm run generate:sample   # hoặc: npm run generate

# 2. Kiểm tra nhanh trên máy tính / tablet cùng Wi-Fi
npm run dev

# 3. Đẩy bài học đã chuyển đổi lên GitHub
git add .
git commit -m "chore: update lessons"
git push
```

Ngay sau khi `git push` lên nhánh `main`:
- **GitHub Actions ([build-apk.yml](.github/workflows/build-apk.yml))** tự động build file **`WeDoBuilder.apk`** và cập nhật lên **GitHub Releases (Latest)** — không cần dán link thủ công.
- **Vercel** (nếu đã kết nối repo với Root Directory = `app`) tự động build lại trang Web kèm toàn bộ bài học mới và nút tải APK trỏ về bản Release mới nhất.

*(Thư mục `Docs/` gốc ~2 GB và file `qa-report.html` luôn được loại trừ khỏi Git nhờ `.gitignore`.)*

## Tùy chọn CLI nâng cao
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

## Tài liệu kế hoạch
- [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md)
- [IMPLEMENTATION_PLAN.html](./IMPLEMENTATION_PLAN.html)
