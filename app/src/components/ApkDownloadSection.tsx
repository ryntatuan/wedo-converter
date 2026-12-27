import { Download, ExternalLink, Smartphone } from 'lucide-react';
import { isNativeApp } from '../services/nativeBridge';

const DEFAULT_APK_URL =
  'https://github.com/ryntatuan/wedo-converter/releases/latest/download/WeDoBuilder.apk';
const RELEASES_PAGE_URL = 'https://github.com/ryntatuan/wedo-converter/releases';

export function ApkDownloadSection() {
  // Chỉ hiển thị trên trình duyệt Web; ẩn hoàn toàn khi đang chạy trong app Android APK
  if (isNativeApp()) {
    return null;
  }

  const apkUrl = import.meta.env.VITE_APK_DOWNLOAD_URL || DEFAULT_APK_URL;

  return (
    <section
      aria-labelledby="apk-download-heading"
      className="mt-10 rounded-[26px] bg-white border-[3px] border-[#bae6fd] shadow-sm p-5 sm:p-7 flex flex-col md:flex-row items-start md:items-center justify-between gap-5"
    >
      <div className="flex items-start gap-4">
        <div className="w-14 h-14 rounded-2xl bg-[#e0f0fb] border-2 border-[#7dd3fc] text-[#006cb7] flex items-center justify-center shrink-0">
          <Smartphone className="w-7 h-7" aria-hidden="true" />
        </div>
        <div>
          <span className="inline-block px-3 py-0.5 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-900 mb-1.5">
            Dành cho máy tính bảng Android · 100% Offline
          </span>
          <h3 id="apk-download-heading" className="font-display text-xl font-extrabold text-slate-900 leading-snug">
            Tải ứng dụng WeDo Builder (.apk)
          </h3>
          <p className="text-sm font-semibold text-slate-600 mt-1 max-w-xl">
            Cài đặt trực tiếp lên tablet Android để bé xem hướng dẫn lắp ráp mượt mà ngay cả khi không có Wi-Fi.
          </p>
          <p className="text-xs font-semibold text-slate-500 mt-1.5">
            Lưu ý: Nếu Android hỏi bảo mật khi mở file .apk lần đầu, chọn cho phép cài đặt từ nguồn này.
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row md:flex-col items-stretch sm:items-center md:items-end gap-2.5 w-full md:w-auto shrink-0">
        <a
          href={apkUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="brick-btn min-h-[48px] px-6 rounded-2xl bg-[#006cb7] hover:bg-[#00589b] border-b-4 border-[#004274] text-white font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
        >
          <Download className="w-5 h-5" aria-hidden="true" />
          Tải file APK mới nhất
        </a>
        <a
          href={RELEASES_PAGE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[36px] inline-flex items-center justify-center gap-1.5 text-xs font-extrabold text-slate-600 hover:text-[#006cb7] px-2 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#006cb7]"
        >
          <span>Xem trang phát hành GitHub</span>
          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
