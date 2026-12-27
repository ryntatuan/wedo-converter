# Implementation Plan — WeDoConverter (CLI Lesson Generator + Kid App Web & Android APK)

Tài liệu này mô tả chi tiết kiến trúc, cấu trúc mã nguồn, luồng xử lý dữ liệu, hợp đồng schema, danh sách rủi ro kèm biện pháp phòng ngừa và lộ trình triển khai cho hệ thống **WeDoConverter**.

> [!IMPORTANT]
> **Nguyên tắc kiến trúc cốt lõi:**
> Toàn bộ việc đọc PDF, phân tích bố cục, tách bước, che QR/watermark và nén ảnh được thực hiện **ở máy tính (Build-time CLI Pipeline)** từ thư mục đầu vào `Docs/` (hoặc đường dẫn chỉ định qua `--input <folder>`) chỉ bằng **1 câu lệnh duy nhất**.
> Ứng dụng dành cho trẻ em (**Web App + Android APK**) không parse PDF ở client — app chỉ nạp tài nguyên tĩnh đã tối ưu (`WebP + catalog.json + manifest.json`) → **mở tức thì, không tốn RAM parse PDF, chạy mượt 100% offline trên tablet Android tầm trung**.

---

## 1. Tổng quan kiến trúc & Luồng vận hành 1 câu lệnh

```mermaid
flowchart LR
    A["Input Folder\nDocs/Wedo 2.0\n(hoặc --input path)"] --> B["CLI Python Pipeline\n(PyMuPDF + Pillow + NumPy)\n+ converter.config.json"]
    B --> C["Generated Static Assets\napp/public/content/\n- catalog.json\n- courses/*/lessons/*/manifest.json\n- slides/*.webp + thumbs/*.webp\n- qa-report.html"]
    C --> D["Web App Build\n(React + TypeScript + Vite)\napp/dist/"]
    D --> E["Web Deploy\n(Static Hosting / LAN)"]
    D --> F["Capacitor Android Sync\n+ Gradle Build"]
    F --> G["Android Tablet App\nWeDoBuilder.apk\n(100% Offline)"]
```

### Bộ câu lệnh vận hành đích
Toàn bộ pipeline được gói thành script ngắn gọn trong `package.json` ở thư mục gốc:

| Mục đích | Câu lệnh | Chức năng |
| :--- | :--- | :--- |
| **1. Sinh bài học (toàn bộ)** | `pnpm generate` | Quét `Docs/Wedo 2.0`, tự động nhận diện bố cục, tách bước, che QR, nén WebP, sinh `catalog.json`, `manifest.json` và báo cáo `qa-report.html`. Có **incremental cache** (file chưa đổi sẽ bỏ qua). |
| **1b. Sinh theo profile / khóa** | `pnpm generate -- --profile sample` | Chỉ chuyển đổi tập bài mẫu hoặc khóa chỉ định (`--course "Early Course"` / `--input <folder>`) để test nhanh và kiểm soát dung lượng APK. |
| **2. Chạy thử Web App** | `pnpm dev` | Mở Web App trên trình duyệt máy tính hoặc tablet cùng mạng LAN để kiểm tra giao diện & thao tác. |
| **3. Build Web App tĩnh** | `pnpm build` | Build toàn bộ Web App kèm dữ liệu `content/` vào `app/dist/`. |
| **4. Đóng gói Android APK** | `pnpm build:apk` | Tự động chạy `build` → `cap sync android` → build file `.apk` (local Gradle hoặc GitHub Actions). |
| **5. Trọn gói 1 lệnh (PDF → APK)** | `pnpm release:apk` | Chạy nối tiếp `generate` → `build` → `build:apk`. |

---

## 2. Hiện trạng dữ liệu thực tế `Docs/Wedo 2.0` & Môi trường máy

### 2.1. Thống kê tập dữ liệu `Docs/Wedo 2.0`
Kết quả khảo sát trực tiếp bằng script trên thư mục dự án:

- **Quy mô tổng thể:** **13 thư mục khóa học**, tổng dung lượng **~2.0 GB**:
  - **55 file `.pdf`** — tổng **2,759 trang**, **0 file lỗi** khi mở bằng `PyMuPDF`.
  - **154 file ảnh** (142 `.jpg`, 12 `.png`) — các khóa học dạng thư mục ảnh từng bước (`02-wedo2.0 ppt 45 sections`, `wedo2.0_Self-developed course - 13 lessons`, v.v.).
  - **30 video** (29 `.mp4`, 1 `.avi`, tập trung ở `wedo2.0 48 sections (with program)` với dung lượng **~1.1 GB**).
  - **21 file `.lxf`** (LEGO Digital Designer) + tài liệu phụ (`.doc`, `.docx`, `.wav`, `.rar`).
- **Các file PDF dài nhất (cần tối ưu RAM & lazy-load trên tablet):**

| Số trang | File | Khóa học |
| :---: | :--- | :--- |
| 152 | `Meganeura - Page 152.pdf` | `wedo2.0_Dinosaur Series-12 Lessons` |
| 142 | `Parasaurolophus - Page 142.pdf` | `wedo2.0_Dinosaur Series-12 Lessons` |
| 142 | `20. Parasaurolophus.pdf` | `wedo2.0_Advanced Course - 100 Lessons` |
| 141 | `无齿翼龙.pdf` | `wedo2.0_Advanced Course - 100 Lessons` (`71. Pteranodon`) |
| 135 | `Stegosaurus - Page 135.pdf` | `wedo2.0_Dinosaur Series-12 Lessons` |
| 134 | `Plesiosaur - Page 134.pdf` | `wedo2.0_Dinosaur Series-12 Lessons` |
| 126 | `T-Rex.pdf` | `wedo2.0_Advanced Course - 100 Lessons` |
| 111 | `conver.pdf` | `Wedo2.0 Early Course 12` |

- **4 kiểu bố cục PDF thực tế đã xác nhận khi mở xem trực tiếp:**

| Kiểu | Mô tả bố cục | File đại diện trong `Docs/` | Chiến lược xử lý |
| :--- | :--- | :--- | :--- |
| **A** | **1 bước / trang** (có bìa ở đầu) | `conver.pdf`, `Crocodile.pdf` | Giữ nguyên 1 trang = 1 slide, auto-trim viền trắng. |
| **B** | **2 bước / trang xếp dọc** (trên–dưới) | `American Course/6.pdf`, `Ferris Wheel Lesson 7.pdf` | Tìm dải trắng ngang giữa 2 bước và cắt thành 2 slide riêng biệt. |
| **C** | **2 cột lưới (4–7 bước/trang) + callout** | `#1-pata.pdf` | Chia 2 cột theo đường kẻ dọc giữa trang, sau đó tách từng bước theo khoảng trắng ngang trong từng cột. |
| **D** | **Slide bài giảng hỗn hợp** (kiến thức + lắp ráp + cột QR) | `bird.pdf` | Gắn nhãn `intro` cho slide kiến thức, `step` cho bước lắp ráp; che vùng QR/cột quảng cáo cố định. |

- **Các vấn đề dữ liệu thực tế cần chặn từ đầu (tránh bug ẩn về sau):**
  - Tên file chứa dấu `#`: `#1-pata.pdf` (trình duyệt & Android WebView hiểu `#` là URL fragment → lỗi 404).
  - Tên thư mục chứa ký tự ẩn **zero-width space `U+200B`**: `Speed ​​controllable rotating flying chair`.
  - Tên file/thư mục chứa ký tự tiếng Trung: `程序图.JPG`, `无齿翼龙.pdf`.
  - QR code / watermark lặp lại cố định ở góc (`legogbc.com`, QR WeChat góc phải trên / trái dưới / cột phải).
  - Video `.mp4` nặng ~1.1 GB không được phép đóng gói mặc định vào APK.

### 2.2. Môi trường máy hiện tại
- **Đã cài sẵn:** `Node.js v24.22.2`, `pnpm 10.34.9`, `Python 3.12.10`.
- **Thư viện Python đã có sẵn:** `PyMuPDF` (`import pymupdf` — lưu ý `fitz` đã deprecated), `Pillow (PIL)`, `numpy`, `pdfplumber` (chưa có `cv2`/`opencv` và `pypdf`, nhưng `PyMuPDF + NumPy + Pillow` là đủ mạnh và nhẹ để xử lý toàn bộ pipeline).
- **Chưa cài trên máy:** `JDK (javac)` và `Android SDK` (`ANDROID_HOME`, `ANDROID_SDK_ROOT`, `JAVA_HOME` đều trống) → cần chọn 1 trong 2 phương án build APK (cài SDK local hoặc dùng GitHub Actions).

---

## 3. Cấu trúc thư mục dự án (Monorepo)

```text
14.WeDoConverter/
├── Docs/                                   # [INPUT MẶC ĐỊNH] Tài liệu gốc (chỉ đọc, không sửa đổi)
├── config/
│   ├── converter.config.json               # Cấu hình chung: inputDir, outputDir, profiles, WebP quality, split defaults
│   └── overrides/
│       ├── default-masks.json              # Preset tọa độ che QR/watermark theo nguồn/khóa học
│       └── lesson-overrides.json           # Ghi đè splitMode, tọa độ crop, ẩn trang thừa, đặt tên tiếng Việt
├── tools/
│   └── converter/                          # Pipeline Python CLI (chạy ở máy tính)
│       ├── cli.py                          # Entry point: parse CLI args, chạy profile, quản lý incremental cache
│       ├── scanner.py                      # Quét Docs, chuẩn hóa ASCII slug, phân loại PDF/Image/Video/Program
│       ├── layout_detector.py              # Phân loại bố cục từng trang PDF (Kiểu A / B / C / D) + confidence
│       ├── splitter.py                     # Cắt bước: single, split-2-rows, split-2-cols, custom boxes
│       ├── masker.py                       # Che QR/watermark theo vùng chuẩn hóa [x1, y1, x2, y2]
│       ├── image_processor.py              # Render PyMuPDF → trim viền trắng + padding 4% → nén WebP + Thumbnail
│       ├── manifest_builder.py             # Sinh catalog.json + manifest.json + kiểm tra schema đầu ra
│       └── qa_reporter.py                  # Xuất qa-report.html trực quan để duyệt kết quả cắt & cảnh báo
├── app/                                    # Ứng dụng Web + Android (React + TypeScript + Vite + Tailwind)
│   ├── public/
│   │   └── content/                        # [OUTPUT CLI] Bài học đã gen (gitignore ảnh nặng)
│   │       ├── catalog.json                # Danh mục khóa học & bài học (nạp ngay khi mở app)
│   │       ├── qa-report.html              # Trang kiểm duyệt trực quan (chỉ dùng dev, loại khỏi bản build APK)
│   │       └── courses/<course-slug>/<lesson-slug>/
│   │           ├── manifest.json           # Chi tiết slide, kích thước, nhãn kind, caption
│   │           ├── cover.webp              # Ảnh đại diện bài học
│   │           ├── slides/001.webp ...     # Slide chất lượng cao (max width 1600px, WebP q=80)
│   │           └── thumbs/001.webp ...     # Thumbnail thanh trượt (width 320px, WebP q=70)
│   ├── src/
│   │   ├── types/
│   │   │   └── content.ts                  # TypeScript interface khớp 100% với manifest_builder.py
│   │   ├── services/
│   │   │   ├── contentService.ts           # Fetch catalog/manifest tương thích cả Web & Capacitor local
│   │   │   ├── progressStore.ts            # Lưu bước đang lắp, bài hoàn thành, sao (IndexedDB/localStorage)
│   │   │   └── soundService.ts             # Hiệu ứng âm thanh offline (Web Audio API / MP3 nội bộ)
│   │   ├── components/
│   │   │   ├── CourseCard.tsx              # Thẻ khóa học phong cách LEGO Education
│   │   │   ├── LessonCard.tsx              # Thẻ bài học kèm thanh tiến độ & huy hiệu hoàn thành
│   │   │   ├── SlideStage.tsx              # Khung slide: pinch-to-zoom (1x–3.5x), pan, swipe, double-tap reset
│   │   │   ├── StepControls.tsx            # Nút ◀/▶ lớn (64–72px), Progress Bar, Thumbnail Strip drawer
│   │   │   ├── CelebrationModal.tsx        # Màn hình chúc mừng hoàn thành mô hình + pháo giấy + sao
│   │   │   └── ParentGateModal.tsx         # Khóa trẻ em (nhấn giữ 3 giây / phép tính) vào Cài đặt
│   │   ├── pages/
│   │   │   ├── HomePage.tsx                # Thư viện khóa học + tìm kiếm + lọc
│   │   │   ├── CoursePage.tsx              # Danh sách bài học trong 1 khóa
│   │   │   └── PlayerPage.tsx              # Trình chiếu lắp ráp toàn màn hình chuẩn WeDo 2.0
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── android/                            # Project Android do Capacitor tạo ra (Phase 3)
│   ├── capacitor.config.ts
│   ├── vite.config.ts
│   └── package.json
├── .github/
│   └── workflows/
│       └── build-apk.yml                   # GitHub Actions CI tự động build file .apk
├── .converter-cache.json                   # Cache sha256 tăng tốc chạy lại pnpm generate (gitignore)
├── package.json                            # Root scripts: generate, dev, build, build:apk, release:apk
└── README.md                               # Hướng dẫn vận hành 1 lệnh & thêm PDF mới
```

---

## 4. Thiết kế kỹ thuật chi tiết từng phân hệ

### 4.1. Pipeline CLI Chuyển đổi (`tools/converter/`)

#### A. Quét nguồn & Chuẩn hóa Slug (`scanner.py`)
- Duyệt đệ quy từ `inputDir` (mặc định `Docs/Wedo 2.0`):
  - Cấp thư mục con đầu tiên = **Course**.
  - Mỗi file `.pdf` = 1 **Lesson**; ở Phase 2, mỗi thư mục chỉ chứa bộ ảnh `.jpg/.png` từng bước cũng được nhận là 1 **Lesson**.
- **Quy tắc chuẩn hóa ASCII Slug (bắt buộc):**
  1. Chuẩn hóa Unicode (`NFKC`) và xóa toàn bộ ký tự ẩn (`U+200B`, `U+FEFF`, control chars).
  2. Loại bỏ ký tự nguy hiểm cho URL/WebView (`#`, `?`, `%`, `&`, `(`, `)`, khoảng trắng thừa).
  3. Chuyển về chữ thường, dấu `-` nối từ. Với tên thuần tiếng Trung (vd: `无齿翼龙.pdf`), ưu tiên lấy tên thư mục cha tiếng Anh (vd: `71. Pteranodon` → `71-pteranodon`), hoặc fallback sang mã băm ngắn ổn định nếu không có ký tự ASCII.
  4. Lưu tên hiển thị đẹp (`title`) trong `manifest.json`; hỗ trợ ghi đè tên tiếng Việt qua `lesson-overrides.json`.
- **Phân loại tài nguyên phụ:**
  - Ảnh có tên chứa `程序`, `code`, hoặc `program` → gắn nhãn `kind: "program"`, xếp ở cuối danh sách slide của bài học.
  - Video `.mp4`/`.avi` (~1.1 GB): mặc định **bỏ qua** khi đóng gói; chỉ sao chép/ghi metadata nếu bật cờ `--include-videos`.
  - File `.lxf`, `.doc`, `.docx`, `.wav`, `.rar`: ghi log bỏ qua nhẹ nhàng, không làm dừng pipeline.

#### B. Phát hiện bố cục & Tách bước (`layout_detector.py` & `splitter.py`)
Sử dụng kết hợp `PyMuPDF` (`import pymupdf`) — gồm **Text-layer + Vector drawings (`page.get_drawings()`) + Pixel projection (`NumPy`)**:
1. **Nhận diện trang bìa & trang mở đầu:**
   - Trang 1 không có số bước `1`/`2` hoặc có hình mô hình lớn chiếm trung tâm → gắn `kind: "cover"`, trích xuất làm `cover.webp`.
   - Slide kiến thức/văn bản nhiều chữ không có hộp linh kiện (như các trang đầu `bird.pdf`) → gắn `kind: "intro"`.
2. **Phân loại 3 chế độ tách chính (kèm ghi đè thủ công):**
   - `single` (**Kiểu A — 1 bước/trang**): Áp dụng khi trang chỉ có 1 cụm số bước hoặc 1 hình lắp ráp chính.
   - `split-2-rows` (**Kiểu B — 2 bước xếp dọc**): Phát hiện 2 số bước liên tiếp (`n`, `n+1`) ở nửa trên & nửa dưới trang + tìm **dải khoảng trắng ngang (horizontal projection valley)** nằm giữa 2 vùng để cắt sạch sẽ mà không chạm mảnh LEGO.
   - `split-2-cols` (**Kiểu C — 2 cột nhiều bước**): Phát hiện đường kẻ dọc dài giữa trang (qua `page.get_drawings()` hoặc cột pixel tối/liên tục) → tách cột trái & cột phải → trong mỗi cột tiếp tục tìm các dải trắng ngang ngăn cách giữa từng số bước (`1, 2, 3, 4` bên trái; `5, 6, 7` bên phải) → cắt thành các slide đơn theo đúng thứ tự số bước.
3. **Cơ chế an toàn (Confidence Fallback):**
   - Nếu `confidence < 0.75` (ví dụ: có hộp callout lồng nhau phức tạp đè qua dải trắng như một số trang `#1-pata.pdf`), thuật toán **giữ nguyên nửa cột hoặc nguyên trang** (tuyệt đối không cắt rách hình lắp ráp) và đánh dấu `needsReview: true` để hiện nổi bật trong `qa-report.html`.
   - Giáo viên có thể sửa lại riêng từng bài/trang trong `config/overrides/lesson-overrides.json` (khai báo `splitMode`, `skipPages`, hoặc `cropBoxes` theo tọa độ chuẩn hóa `[x1, y1, x2, y2]`) mà **không phải sửa code**.

#### C. Che QR / Watermark & Tối ưu ảnh (`masker.py` & `image_processor.py`)
- **Che vùng QR / Watermark cố định (`masker.py`):**
  - Đọc preset tọa độ chuẩn hóa `[x1, y1, x2, y2]` từ `config/overrides/default-masks.json` (áp dụng hàng loạt theo khóa học hoặc bài học, vd: góc phải trên của `American Course`, góc trái dưới của `Early Course`, cột phải của `Nature Engineers`).
  - Tự động lấy mẫu màu nền (median pixel quanh mép vùng che) để phủ kín tự nhiên, không tạo ô vuông lệch màu.
- **Render & Nén WebP chuẩn tablet (`image_processor.py`):**
  - Render từ `PyMuPDF` đảm bảo chiều ngang tối đa **1600px** (đủ sắc nét để soi từng nút gai LEGO khi phóng to 2x–3.5x).
  - Auto-trim viền trắng thừa (giữ margin an toàn **4%**) để hình mô hình luôn cân đối ở trung tâm màn hình.
  - Xuất 2 bản cho mỗi slide:
    - Slide chính: `WebP quality=80` (~45–75 KB/slide).
    - Thumbnail: chiều ngang `320px`, `WebP quality=70` (~6–12 KB/thumb).
- **Incremental Cache (`.converter-cache.json`):**
  - Lưu `sha256` của file nguồn + hash cấu hình (`config + overrides liên quan`). Khi thêm PDF mới hoặc sửa override của 1 bài, lệnh `pnpm generate` chỉ render lại đúng bài bị đổi trong vài giây.

#### D. Báo cáo kiểm duyệt (`qa_reporter.py`)
- Xuất `app/public/content/qa-report.html` (chỉ dùng kiểm duyệt trên máy dev, **tự động loại khỏi bundle khi build APK**):
  - Thống kê số khóa học, số bài, tổng slide, tổng dung lượng dự kiến (MB) cho Web và APK.
  - Liệt kê các file lỗi/bỏ qua và danh sách trang gắn cờ `needsReview` kèm ảnh preview để rà soát nhanh trước khi đóng gói APK.

---

### 4.2. Hợp đồng dữ liệu (JSON Schema chính thức)

Các trường dưới đây là hợp đồng cứng giữa `tools/converter/manifest_builder.py` và `app/src/types/content.ts`.

#### `catalog.json` (Nạp ngay khi mở ứng dụng)
```json
{
  "version": "1.0.0",
  "generatedAt": "2026-12-27T19:30:00+07:00",
  "stats": {
    "courses": 13,
    "lessons": 55,
    "slides": 3120,
    "totalSizeMB": 182.4
  },
  "courses": [
    {
      "id": "wedo2-0-early-course-12",
      "title": "WeDo 2.0 Early Course",
      "cover": "courses/wedo2-0-early-course-12/conver/cover.webp",
      "lessonCount": 4,
      "lessons": [
        {
          "id": "conver",
          "title": "Conveyor",
          "cover": "courses/wedo2-0-early-course-12/conver/cover.webp",
          "slideCount": 111,
          "hasProgramSlide": false,
          "manifest": "courses/wedo2-0-early-course-12/conver/manifest.json"
        }
      ]
    }
  ]
}
```

#### `manifest.json` (Nạp lazy khi trẻ chọn bài học)
```json
{
  "id": "1-pata",
  "courseId": "wedo2-0-latest-official-course",
  "title": "Pata Pata",
  "sourceFile": "#1-pata.pdf",
  "splitMode": "split-2-cols",
  "needsReview": false,
  "slides": [
    {
      "index": 1,
      "stepNumber": 0,
      "kind": "cover",
      "image": "slides/001.webp",
      "thumb": "thumbs/001.webp",
      "width": 1600,
      "height": 1131,
      "caption": ""
    },
    {
      "index": 2,
      "stepNumber": 1,
      "kind": "step",
      "image": "slides/002.webp",
      "thumb": "thumbs/002.webp",
      "width": 1600,
      "height": 960,
      "caption": ""
    }
  ]
}
```
> Giá trị hợp lệ của `kind`: `"cover" | "intro" | "step" | "program"`.

---

### 4.3. Ứng dụng cho trẻ em (`app/` — Web App & Android APK)

#### Nguyên tắc UI/UX chuẩn LEGO Education WeDo 2.0
- **Định hướng màn hình:** **Landscape-first** (tối ưu cho tablet 8"–11" đặt ngang trước bàn lắp ráp), đồng thời hiển thị gọn gàng trên màn hình dọc và máy tính.
- **Màn hình Thư viện (`HomePage` & `CoursePage`):**
  - Giao diện sáng, sạch, thẻ bo tròn lớn với ảnh mô hình nổi bật, hạn chế chữ rườm rà.
  - Hiển thị tiến độ lắp dở trên từng thẻ bài (`Bước 14 / 30`) hoặc huy hiệu **Ngôi sao vàng** khi đã hoàn thành.
  - Thanh tìm kiếm nhanh & bộ lọc khóa học.
- **Màn hình Trình chiếu Lắp ráp (`PlayerPage` — trọng tâm của ứng dụng):**
  - **>85% diện tích màn hình** dành cho ảnh bước lắp ráp nằm chính giữa trên nền trắng/xám rất nhẹ.
  - **Điều khiển tối ưu cho tay trẻ nhỏ:**
    - Nút **◀ Lùi** và **▶ Tiếp** kích thước lớn (`64x64px` – `72x72px`), vùng chạm rộng đặt ở 2 cạnh trái/phải.
    - Thanh tiến độ (**Progress Bar**) và chỉ số bước rõ ràng (vd: `Bước 5 / 24`). Bấm vào chỉ số bước sẽ mở **Thumbnail Strip drawer** trượt từ đáy lên (virtualized) để nhảy nhanh tới bất kỳ bước nào.
    - Cử chỉ cảm ứng mượt & không xung đột:
      - **Vuốt trái/phải (Swipe)** để chuyển bước — **chỉ kích hoạt khi `scale === 1`**.
      - **Chụm 2 ngón phóng to (Pinch-to-zoom `1x` → `3.5x`)** + kéo xem chi tiết (Pan) khi `scale > 1`.
      - **Chạm đúp (Double-tap)** để phóng to hoặc thu nhanh về `1x`.
      - Phím tắt trên Web: `←`, `→`, `Space`, `Esc`.
  - **Tối ưu hiệu năng & bộ nhớ (chống giật/crash):**
    - Chỉ mount tối đa **3 slide** (`N-1`, `N`, `N+1`) và preload ảnh kế tiếp → chuyển bước tức thì (`0ms`), an toàn tuyệt đối với bài 140–152 bước trên tablet RAM 2–3 GB.
  - **Phản hồi & khích lệ trẻ:**
    - Âm thanh vui tai offline khi chuyển bước (kèm nút bật/tắt tiếng ở góc trên).
    - Khi đến bước cuối: bật **`CelebrationModal`** (pháo giấy, âm thanh chúc mừng, lưu huy hiệu sao, nút "Xem lập trình" nếu có slide `program` hoặc "Về thư viện").
  - **Chế độ Khóa trẻ em (Kid Mode):** Ẩn thao tác reset tiến độ/cài đặt phía sau **`ParentGateModal`** (nhấn giữ nút 3 giây).

---

### 4.4. Đóng gói Android APK (Capacitor) & Kiểm soát dung lượng

- **Cấu hình `capacitor.config.ts`:**
  - `appId`: `com.wedoconverter.app`, `appName`: `WeDo Builder`.
  - `webDir`: `dist` (nhớ exclude `qa-report.html` khi build bản phát hành).
- **Plugins native tối thiểu, ổn định:**
  - `@capacitor/status-bar`: ẩn thanh trạng thái Android (Immersive Fullscreen) trong lúc trẻ lắp ráp.
  - `@capacitor/screen-orientation`: khóa xoay ngang khi vào `PlayerPage`.
  - `@capacitor/app`: bắt nút **Back** cứng trên Android theo thứ tự an toàn (thu zoom về `1x` → đóng Thumbnail drawer → quay về danh sách bài thay vì thoát đột ngột app).
- **Chiến lược kiểm soát dung lượng APK (Profile trong `config/converter.config.json`):**
  - `sample`: 4 bài PDF đại diện đủ 4 kiểu bố cục (A/B/C/D), ~10 MB → dùng phát triển & kiểm thử siêu nhanh.
  - `all-pdfs`: toàn bộ 55 PDF (2,759 trang → ~3,200 slide WebP), ước tính **~160–220 MB** → cài offline đầy đủ trên tablet.
  - `custom`: chọn danh sách khóa học riêng cho từng lớp (VD: APK Cơ bản, APK Nâng cao).
- **2 phương án build `.apk`:**
  1. **Local Windows:** Cài `JDK 17` + `Android Command-line Tools` (hoặc Android Studio) rồi chạy `pnpm build:apk`.
  2. **GitHub Actions CI (`.github/workflows/build-apk.yml`):** Tự động build APK trên runner Ubuntu và trả về artifact `WeDoBuilder-debug.apk` / `release.apk` — không cần cài công cụ nặng trên máy hiện tại.

---

## 5. Danh sách Rủi ro kỹ thuật & Biện pháp phòng ngừa (Risk Register)

| # | Rủi ro tiềm ẩn | Tác động nếu không xử lý | Biện pháp phòng ngừa ngay từ thiết kế |
| :--- | :--- | :--- | :--- |
| 1 | Tên file chứa `#` (`#1-pata.pdf`), ký tự ẩn `U+200B`, hoặc tiếng Trung | Lỗi 404 / không load được ảnh trên WebView Android | `scanner.py` bắt buộc sinh ASCII slug sạch cho mọi thư mục & tên file output; tên gốc chỉ lưu trong JSON `title`. |
| 2 | APK phình quá nặng (>1 GB) → lỗi Gradle OOM / không cài được | Không build hoặc không chép được lên tablet | Mặc định bỏ qua video `.mp4` (1.1 GB), nén slide sang WebP (giảm 80–90% dung lượng), loại `qa-report.html` khi build APK, hỗ trợ `profiles`. |
| 3 | Tách nhầm hoặc cắt phạm vào mảnh LEGO ở PDF bố cục phức tạp | Trẻ nhìn thiếu linh kiện hoặc hình bị mất góc | Kết hợp vector lines + text-layer + projection valley kèm ngưỡng `confidence < 0.75` fallback an toàn + xuất `qa-report.html` + hỗ trợ `lesson-overrides.json`. |
| 4 | Xung đột cử chỉ Vuốt (Swipe) và Kéo xem ảnh (Pan) khi đang phóng to | Trẻ zoom lên soi mảnh LEGO nhưng bị nhảy nhầm sang bước khác | `SlideStage.tsx` khóa swipe chuyển bước khi `scale > 1`; chỉ vuốt chuyển trang khi `scale === 1`. |
| 5 | Giật/lag hoặc tràn RAM trên tablet Android giá rẻ (bài 140–152 bước) | App bị Android đóng đột ngột giữa chừng | Chỉ mount cửa sổ 3 slide (`N-1, N, N+1`), virtualized thumbnail strip, lazy-load từng `manifest.json`. |
| 6 | Mất tiến độ học của trẻ khi thêm bài học mới và rebuild app | Trẻ phải đánh dấu lại từ đầu | Lưu tiến độ trong `localStorage/IndexedDB` theo key ổn định `courseId/lessonId` tách biệt hoàn toàn với thư mục `content/`. |
| 7 | Thời gian chạy lại `pnpm generate` lâu khi chỉ thêm 1 file PDF mới | Giảm trải nghiệm vận hành | Incremental cache (`.converter-cache.json`) dùng `sha256` của file nguồn + hash config: chỉ xử lý lại bài thay đổi. |

---

## 6. Lộ trình triển khai 4 Giai đoạn & Tiêu chí kiểm chứng

### Giai đoạn 1 — Nền tảng CLI (Kiểu A & B) + Web App Player (MVP đề xuất)
- **Hạng mục:**
  - Khởi tạo monorepo (`package.json`, `config/converter.config.json`, `tools/converter/`, `app/`).
  - Xây dựng CLI `pnpm generate`: `scanner.py`, `layout_detector.py` + `splitter.py` (hỗ trợ Kiểu A 1 bước/trang & Kiểu B 2 bước dọc), `image_processor.py` (WebP + thumbnail + cache `sha256`), `manifest_builder.py`, `qa_reporter.py`.
  - Xây dựng Web App (`HomePage`, `CoursePage`, `PlayerPage`, `SlideStage`, `StepControls`, `CelebrationModal`, `progressStore`, `soundService`) chuẩn UX WeDo 2.0.
- **Tiêu chí kiểm chứng:**
  - Chạy `pnpm generate -- --profile sample` trên tập PDF mẫu đại diện → 0 lỗi, tạo đủ `catalog.json`, `manifest.json`, `slides/*.webp`, `thumbs/*.webp`, `qa-report.html`.
  - Kiểm tra `qa-report.html`: slug không còn `#`/`U+200B`, ảnh sắc nét, dung lượng trung bình 45–75 KB/slide, Kiểu B cắt đúng giữa 2 bước không phạm hình.
  - Chạy `pnpm dev` và test trên trình duyệt desktop + chế độ tablet ngang: chuyển bước mượt, zoom/pan không xung đột swipe, tải lại trang vẫn giữ đúng bước đang lắp, hoàn thành bài hiện màn hình chúc mừng.

### Giai đoạn 2 — Tách lưới nâng cao (Kiểu C), Che QR & Thư mục ảnh
- **Hạng mục:**
  - Nâng cấp `layout_detector.py` & `splitter.py` xử lý **Kiểu C (2 cột 4–7 bước/trang như `#1-pata.pdf`)**.
  - Hoàn thiện `masker.py` + `config/overrides/default-masks.json` để che sạch QR/watermark hàng loạt cho `Early Course`, `American Course`, `Nature Engineers`.
  - Mở rộng `scanner.py` nhận cả các khóa dạng **thư mục ảnh `.jpg/.png`** và tự động phân loại ảnh `program` (`程序`, `code`, `program`).
  - Hỗ trợ đầy đủ `config/overrides/lesson-overrides.json` (đổi tên tiếng Việt, `skipPages`, `cropBoxes`).
- **Tiêu chí kiểm chứng:**
  - Chạy `pnpm generate` trên `#1-pata.pdf`, `6.pdf`, `conver.pdf`, `bird.pdf` và 1 khóa ảnh → kiểm tra `qa-report.html` các bước tách theo đúng thứ tự, QR bị che tự nhiên, không mất mảnh ghép.

### Giai đoạn 3 — Đóng gói Android APK (Capacitor)
- **Hạng mục:**
  - Cài Capacitor trong `app/`, tạo project `android/`, cấu hình `@capacitor/status-bar`, `@capacitor/screen-orientation`, `@capacitor/app`.
  - Loại trừ `qa-report.html` khỏi bản build đóng gói APK.
  - Thiết lập script `pnpm build:apk` và workflow `.github/workflows/build-apk.yml`.
- **Tiêu chí kiểm chứng:**
  - Build thành công file `.apk`, kiểm tra dung lượng nằm trong ngưỡng mục tiêu (`sample` ~10 MB / `all-pdfs` ~160–220 MB).
  - Cài trên tablet Android (hoặc emulator) **tắt Wi-Fi 100% offline**: mở app mượt, khóa ngang ở Player, nút Back quay về đúng cấp, thử bài dài 100+ bước (`conver.pdf` / `Meganeura`) không lag/crash.

### Giai đoạn 4 — Hoàn thiện vận hành (Polish)
- **Hạng mục:**
  - Hoàn thiện **Kid Mode** với `ParentGateModal` (nhấn giữ 3 giây).
  - Chạy `pnpm generate` cho toàn bộ 13 khóa học trong `Docs/Wedo 2.0`, rà soát `qa-report.html` và tinh chỉnh `lesson-overrides.json` cho các trang `needsReview`.
  - Viết `README.md` ngắn gọn hướng dẫn cách thả thêm PDF mới vào `Docs/` và chạy lại 1 câu lệnh để cập nhật Web/APK.
- **Tiêu chí kiểm chứng:**
  - Toàn bộ 55 PDF chạy qua CLI 0 lỗi; lần chạy lại thứ 2 (không sửa file) kết thúc trong vài giây nhờ cache `sha256`.

---

## 7. Quyết định cần bạn chốt để bắt đầu code MVP

1. **Phạm vi MVP bắt đầu trước:**
   - **Phương án 1 (Khuyên dùng):** Làm **Giai đoạn 1** trước (CLI cơ bản Kiểu A/B + Web App Player chuẩn WeDo 2.0, kiểm thử ngay trên PDF thật trong `Docs/`).
   - **Phương án 2:** Gộp **Giai đoạn 1 + Giai đoạn 2** ngay từ đầu (xử lý đủ Kiểu A/B/C + che QR + thư mục ảnh ngay trong bản đầu).
   - **Phương án 3:** Gộp **Giai đoạn 1 + Giai đoạn 3** (có sẵn khung Capacitor + workflow build APK ngay từ bản đầu).
2. **Ngôn ngữ hiển thị trên App cho trẻ:** Tiếng Việt (mặc định, VD: *"Bước 3 / 24"*, *"Tuyệt vời! Con đã lắp xong!"*) hay Song ngữ Việt–Anh?
3. **Phương án build Android APK:** Cài `JDK 17 + Android SDK` ngay trên máy Windows này, hay dùng **GitHub Actions** để tự động xuất file `.apk`?
