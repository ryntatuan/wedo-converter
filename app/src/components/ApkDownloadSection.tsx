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
    <section className="mt-10 rounded-3xl bg-white border-2 border-[#006cb7]/20 shadow-sm p-5 sm:p-7 flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[#e0f0fb] text-[#006cb7] flex items-center justify-center shrink-0">
          <Smartphone className="w-6 h-6 sm:w-7 sm:h-7" />
        </div>
        <div>
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-100 text-emerald-800 mb-1.5">
            Dành cho máy tính bảng Android · 100% Offline
          </span>
          <h3 className="text-lg sm:text-xl font-black text-slate-900 leading-snug">
            Tải ứng dụng WeDo Builder (.apk)
          </h3>
          <p className="text-sm text-slate-600 mt-1 max-w-xl">
            Cài đặt trực tiếp lên tablet Android để bé xem hướng dẫn lắp ráp mượt mà ngay cả khi không có Wi-Fi.
          </p>
          <p className="text-xs text-slate-400 mt-1.5">
            Lưu ý: Nếu Android hỏi bảo mật khi mở file .apk lần đầu, chọn cho phép cài đặt từ nguồn này.
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row md:flex-col items-stretch sm:items-center md:items-end gap-2.5 w-full md:w-auto shrink-0">
        <a
          href={apkUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="h-12 px-6 rounded-2xl bg-[#006cb7] hover:bg-[#00528c] text-white font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-md active:scale-[0.98] transition"
        >
          <Download className="w-5 h-5" />
          Tải file APK mới nhất
        </a>
        <a
          href={RELEASES_PAGE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 text-xs font-bold text-slate-500 hover:text-[#006cb7] py-1 transition"
        >
          <span>Xem trang phát hành GitHub</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </section>
  );
}
