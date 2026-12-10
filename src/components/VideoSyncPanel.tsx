import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Film,
  Loader2,
  Pause,
  Play,
  ScanText,
  Trash2,
  Upload,
} from "lucide-react";
import { AudioTake, VideoAnalysisResult, VoiceId } from "../types";
import { base64WavToBlobUrl, formatTimecode } from "../lib/audioDb";

interface VideoSyncPanelProps {
  currentTake: AudioTake | null;
  onApplyVideoScript: (payload: {
    title: string;
    script: string;
    styleDirection: string;
    recommendedVoice: VoiceId;
  }) => void;
}

const MAX_VIDEO_BYTES = 45 * 1024 * 1024;

export const VideoSyncPanel: React.FC<VideoSyncPanelProps> = ({
  currentTake,
  onApplyVideoScript,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const syncAudioRef = useRef<HTMLAudioElement | null>(null);
  const syncAudioUrlRef = useRef<string | null>(null);

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState<number>(0);
  const [videoTime, setVideoTime] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysis, setAnalysis] = useState<VideoAnalysisResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [appliedNotice, setAppliedNotice] = useState<boolean>(false);

  const [isSyncPlaying, setIsSyncPlaying] = useState<boolean>(false);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      if (syncAudioUrlRef.current) URL.revokeObjectURL(syncAudioUrlRef.current);
    };
  }, [videoUrl]);

  useEffect(() => {
    stopSyncPlayback();
    if (syncAudioUrlRef.current) {
      URL.revokeObjectURL(syncAudioUrlRef.current);
      syncAudioUrlRef.current = null;
    }
    if (currentTake) {
      syncAudioUrlRef.current = base64WavToBlobUrl(currentTake.audioBase64);
    }
  }, [currentTake]);

  const stopSyncPlayback = () => {
    if (syncAudioRef.current) {
      syncAudioRef.current.pause();
      syncAudioRef.current.currentTime = 0;
    }
    if (videoRef.current) {
      videoRef.current.pause();
    }
    setIsSyncPlaying(false);
  };

  const handleSelectFile = (file: File | undefined | null) => {
    if (!file) return;
    setErrorMsg(null);
    setAppliedNotice(false);

    if (!file.type.startsWith("video/")) {
      setErrorMsg("File yang dipilih bukan video. Gunakan format MP4, WebM, atau MOV.");
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setErrorMsg("Ukuran video melebihi batas maksimal 45 MB.");
      return;
    }

    stopSyncPlayback();
    if (videoUrl) URL.revokeObjectURL(videoUrl);

    const url = URL.createObjectURL(file);
    setVideoFile(file);
    setVideoUrl(url);
    setVideoDuration(0);
    setVideoTime(0);
    setAnalysis(null);
  };

  const handleClearVideo = () => {
    stopSyncPlayback();
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoFile(null);
    setVideoUrl(null);
    setVideoDuration(0);
    setVideoTime(0);
    setAnalysis(null);
    setErrorMsg(null);
    setAppliedNotice(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleAnalyzeVideo = async () => {
    if (!videoFile) return;
    setIsAnalyzing(true);
    setErrorMsg(null);
    setAppliedNotice(false);

    try {
      const response = await fetch("/api/video/analyze", {
        method: "POST",
        headers: {
          "Content-Type": videoFile.type || "video/mp4",
          "x-video-mime": videoFile.type || "video/mp4",
          "x-video-duration": videoDuration > 0 ? String(videoDuration) : "",
        },
        body: videoFile,
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Gagal mendeteksi caption dan tempo video.");
      }

      setAnalysis(data as VideoAnalysisResult);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menganalisis video.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleApplyToEditor = () => {
    if (!analysis) return;
    const combinedScript = analysis.segments
      .map((s) => s.suggestedVoiceover.trim())
      .filter(Boolean)
      .join(" ");

    onApplyVideoScript({
      title: analysis.title,
      script: combinedScript,
      styleDirection: analysis.overallTempo,
      recommendedVoice: analysis.recommendedVoice,
    });
    setAppliedNotice(true);
    setTimeout(() => setAppliedNotice(false), 3000);
  };

  const handleSeekSegment = (startSec: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.max(0, startSec);
    setVideoTime(startSec);
    if (isSyncPlaying && syncAudioRef.current) {
      syncAudioRef.current.currentTime = Math.max(0, startSec);
    }
  };

  const handleToggleSyncPlay = async () => {
    const video = videoRef.current;
    if (!video || !currentTake || !syncAudioUrlRef.current) return;

    if (isSyncPlaying) {
      stopSyncPlayback();
      return;
    }

    if (!syncAudioRef.current) {
      syncAudioRef.current = new Audio(syncAudioUrlRef.current);
    } else if (syncAudioRef.current.src !== syncAudioUrlRef.current) {
      syncAudioRef.current.src = syncAudioUrlRef.current;
    }

    const audio = syncAudioRef.current;
    video.muted = true;
    video.currentTime = 0;
    audio.currentTime = 0;

    audio.onended = () => {
      setIsSyncPlaying(false);
    };

    try {
      await Promise.all([video.play(), audio.play()]);
      setIsSyncPlaying(true);
    } catch {
      stopSyncPlayback();
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-100">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Sinkronisasi Video & Deteksi Caption
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Unggah video untuk mendeteksi teks layar, potongan transisi, dan menyusun naskah yang pas dengan tempo video.
          </p>
        </div>

        {videoFile && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              Ganti Video
            </button>
            <button
              type="button"
              onClick={handleClearVideo}
              aria-label="Hapus video"
              className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,video/*"
        onChange={(e) => handleSelectFile(e.target.files?.[0])}
        className="hidden"
      />

      {!videoFile ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleSelectFile(e.dataTransfer.files?.[0]);
          }}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`flex flex-col sm:flex-row items-center justify-between gap-4 p-5 border border-dashed rounded-lg transition-colors cursor-pointer ${
            isDragging
              ? "border-red-600 bg-red-50/40"
              : "border-slate-300 bg-slate-50/70 hover:border-slate-400 hover:bg-slate-50"
          }`}
        >
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 shrink-0">
              <Film className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Tarik & lepas file video atau klik untuk mengunggah
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Mendukung MP4, WebM, MOV (maksimal 45 MB) · Deteksi otomatis caption & tempo transisi
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg whitespace-nowrap shrink-0">
            <Upload className="w-3.5 h-3.5" />
            <span>Pilih Video</span>
          </span>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            <div className="md:col-span-6">
              {videoUrl && (
                <video
                  ref={videoRef}
                  src={videoUrl}
                  controls
                  onLoadedMetadata={(e) => {
                    const dur = e.currentTarget.duration;
                    if (Number.isFinite(dur)) setVideoDuration(dur);
                  }}
                  onTimeUpdate={(e) => setVideoTime(e.currentTarget.currentTime)}
                  onEnded={() => setIsSyncPlaying(false)}
                  className="w-full aspect-video bg-slate-950 rounded-lg object-contain border border-slate-200"
                />
              )}
            </div>

            <div className="md:col-span-6 flex flex-col justify-between gap-3 h-full">
              <div className="space-y-1.5">
                <p className="text-sm font-semibold text-slate-900 truncate" title={videoFile.name}>
                  {videoFile.name}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                  <span>Durasi {formatTimecode(videoDuration)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{(videoFile.size / (1024 * 1024)).toFixed(1)} MB</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed pt-1">
                  {analysis
                    ? analysis.summary
                    : "Klik tombol di bawah untuk memindai teks caption di layar dan menyusun draf narasi yang sesuai dengan tempo transisi video."}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleAnalyzeVideo}
                  disabled={isAnalyzing}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isAnalyzing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ScanText className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isAnalyzing ? "Mendeteksi Caption & Tempo..." : "Deteksi Caption & Tempo"}
                  </span>
                </button>

                {currentTake && (
                  <button
                    type="button"
                    onClick={handleToggleSyncPlay}
                    className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSyncPlaying
                        ? "bg-red-600 text-white border-red-600"
                        : "bg-white text-slate-800 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {isSyncPlaying ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>{isSyncPlaying ? "Hentikan Sinkron" : "Putar Video + Voice Over"}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {analysis && (
            <div className="pt-4 border-t border-slate-100 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <span className="font-semibold text-slate-900">Rekomendasi Suara: {analysis.recommendedVoice}</span>
                    <span aria-hidden="true">·</span>
                    <span>{analysis.segments.length} segmen transisi</span>
                  </div>
                  {analysis.detectedCaptions.length > 0 && (
                    <p className="text-xs text-slate-500">
                      Caption terdeteksi: {analysis.detectedCaptions.join(" · ")}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleApplyToEditor}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {appliedNotice ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Diterapkan ke Editor</span>
                    </>
                  ) : (
                    <span>Terapkan Naskah ke Editor</span>
                  )}
                </button>
              </div>

              {analysis.segments.length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                          <th className="py-2.5 px-3 whitespace-nowrap">Waktu</th>
                          <th className="py-2.5 px-3">Caption & Transisi Video</th>
                          <th className="py-2.5 px-3">Saran Naskah Voice Over</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {analysis.segments.map((seg, idx) => {
                          const isCurrent =
                            videoTime >= seg.startSec && videoTime <= seg.endSec && videoTime > 0;
                          return (
                            <tr
                              key={`${seg.startSec}-${idx}`}
                              onClick={() => handleSeekSegment(seg.startSec)}
                              className={`cursor-pointer transition-colors ${
                                isCurrent ? "bg-red-50/50" : "hover:bg-slate-50"
                              }`}
                            >
                              <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap align-top">
                                {formatTimecode(seg.startSec)} – {formatTimecode(seg.endSec)}
                              </td>
                              <td className="py-2.5 px-3 text-slate-600 align-top">
                                <div className="font-medium text-slate-800">{seg.visualCaption}</div>
                                <div className="text-slate-500 mt-0.5">{seg.transitionCue}</div>
                              </td>
                              <td className="py-2.5 px-3 text-slate-900 font-medium align-top leading-relaxed">
                                {seg.suggestedVoiceover}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}
    </section>
  );
};
