import React, { useState } from "react";
import { MonitorDown, Share, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
      >
        <MonitorDown className="w-3.5 h-3.5 text-red-600" />
        <span>{isIOS ? "Pasang di iOS" : "Pasang Aplikasi"}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2
                id="pwa-install-guide-title"
                className="text-base font-semibold text-slate-900"
              >
                {isIOS ? "Pasang di iPhone / iPad" : "Pasang Swara Studio sebagai Aplikasi"}
              </h2>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Tutup panduan"
                className="w-9 h-9 inline-flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-sm text-slate-700 leading-relaxed">
              {isIOS ? (
                <ol className="space-y-2.5 list-decimal list-inside">
                  <li>
                    Ketuk tombol <span className="inline-flex items-center gap-1 font-semibold text-slate-900"><Share className="w-3.5 h-3.5" /> Bagikan (Share)</span> pada bilah browser Safari.
                  </li>
                  <li>
                    Gulir ke bawah lalu pilih <strong className="text-slate-900">Tambah ke Layar Utama (Add to Home Screen)</strong>.
                  </li>
                  <li>
                    Ketuk <strong className="text-slate-900">Tambah</strong> untuk menjalankan Swara Studio seperti aplikasi native.
                  </li>
                </ol>
              ) : (
                <ol className="space-y-2.5 list-decimal list-inside">
                  <li>
                    Pastikan Anda membuka Swara Studio langsung di tab penuh Chrome, Edge, atau browser Android (bukan di dalam jendela pratinjau tersemat).
                  </li>
                  <li>
                    Klik ikon <strong className="text-slate-900">Pasang Aplikasi</strong> di bilah alamat browser atau buka menu browser <strong className="text-slate-900">⋮ → Pasang Swara Studio</strong>.
                  </li>
                  <li>
                    Aplikasi akan terpasang di desktop atau layar beranda ponsel dan mendukung pemutaran riwayat rekaman saat luring.
                  </li>
                </ol>
              )}

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  Mengerti
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
