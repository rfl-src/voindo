import React, { useState } from "react";
import { Loader2, X } from "lucide-react";
import { StudioMode } from "../types";

interface ScriptAssistantModalProps {
  isOpen: boolean;
  initialMode: StudioMode;
  onClose: () => void;
  onApplyScript: (result: {
    mode: StudioMode;
    title: string;
    styleDirection: string;
    singleScript?: string;
    dialogueLines?: Array<{ speaker: string; text: string }>;
  }) => void;
}

const DURATION_OPTIONS = [15, 30, 45, 60];
const TONE_OPTIONS = [
  "Hangat & Persuasif",
  "Profesional & Informatif",
  "Enerjik & Ceria",
  "Sinematik & Berwibawa",
  "Santai ala Podcast",
];

export const ScriptAssistantModal: React.FC<ScriptAssistantModalProps> = ({
  isOpen,
  initialMode,
  onClose,
  onApplyScript,
}) => {
  const [topic, setTopic] = useState("");
  const [format, setFormat] = useState<StudioMode>(initialMode);
  const [tone, setTone] = useState(TONE_OPTIONS[0]);
  const [durationSec, setDurationSec] = useState(30);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) {
      setErrorMsg("Tuliskan topik atau brief singkat terlebih dahulu.");
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    try {
      const response = await fetch("/api/script/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "draft",
          topic: topic.trim(),
          format,
          tone,
          durationSec,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Gagal membuat naskah.");
      }

      onApplyScript({
        mode: format,
        title: data.title || "Proyek Voice Over Baru",
        styleDirection: data.styleDirection || "",
        singleScript: data.singleScript,
        dialogueLines: data.dialogueLines,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Terjadi kesalahan saat menyusun naskah.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="script-assistant-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="script-assistant-title" className="text-base font-semibold text-slate-900">
              Asisten Penulis Naskah
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Susun naskah voice over siap rekam sesuai durasi dan format produksi.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela"
            className="w-9 h-9 inline-flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <label htmlFor="brief-topic" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Topik atau Brief Iklan / Konten
            </label>
            <textarea
              id="brief-topic"
              rows={3}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Contoh: Promo pembukaan kafe kopi artisan di Jakarta Selatan dengan diskon 30% akhir pekan ini."
              className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-red-600 focus:ring-2 focus:ring-red-600/15 resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">Format Naskah</span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setFormat("single")}
                  className={`py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    format === "single"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Narasi Tunggal
                </button>
                <button
                  type="button"
                  onClick={() => setFormat("dialogue")}
                  className={`py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    format === "dialogue"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Dialog 2 Suara
                </button>
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">Target Durasi</span>
              <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg">
                {DURATION_OPTIONS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setDurationSec(sec)}
                    className={`py-2 text-xs font-mono tabular-nums rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      durationSec === sec
                        ? "bg-white text-slate-900 font-semibold shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {sec}d
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="tone-select" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nada Bicara Utama
            </label>
            <select
              id="tone-select"
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-red-600 focus:ring-2 focus:ring-red-600/15"
            >
              {TONE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isLoading ? "Menyusun Naskah..." : "Terapkan ke Editor"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
