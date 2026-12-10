import React, { useEffect, useRef, useState, useCallback } from "react";
import { Download, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { AudioTake } from "../types";
import {
  base64WavToBlobUrl,
  formatTimecode,
  measureWavDurationAndPeaks,
} from "../lib/audioDb";

interface WaveformPlayerProps {
  take: AudioTake | null;
  isGenerating: boolean;
  onDownload: (take: AudioTake) => void;
}

const PLAYBACK_RATES = [0.85, 1, 1.15, 1.25];

export const WaveformPlayer: React.FC<WaveformPlayerProps> = ({
  take,
  isGenerating,
  onDownload,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [duration, setDuration] = useState<number>(0);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [hoverProgress, setHoverProgress] = useState<number | null>(null);

  useEffect(() => {
    if (!take) {
      setAudioUrl(null);
      setPeaks([]);
      setDuration(0);
      setCurrentTime(0);
      setIsPlaying(false);
      return;
    }

    const url = base64WavToBlobUrl(take.audioBase64);
    setAudioUrl(url);
    setCurrentTime(0);
    setIsPlaying(false);

    let cancelled = false;
    measureWavDurationAndPeaks(take.audioBase64, 96).then((res) => {
      if (!cancelled) {
        setPeaks(res.peaks);
        setDuration(res.durationSec || take.durationSec);
      }
    });

    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [take]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = playbackRate;
  }, [playbackRate, audioUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = isMuted;
  }, [isMuted, audioUrl]);

  const drawWaveform = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;

    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const bars = peaks.length > 0 ? peaks : Array.from({ length: 96 }, () => 0.14);
    const barCount = bars.length;
    const gap = 3;
    const barWidth = Math.max(2, (width - gap * (barCount - 1)) / barCount);
    const progress = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;

    for (let i = 0; i < barCount; i++) {
      const ratio = i / barCount;
      const amplitude = bars[i];
      const barHeight = Math.max(4, amplitude * (height - 10));
      const x = i * (barWidth + gap);
      const y = (height - barHeight) / 2;

      if (ratio <= progress) {
        ctx.fillStyle = "#dc2626";
      } else if (hoverProgress !== null && ratio <= hoverProgress) {
        ctx.fillStyle = "#94a3b8";
      } else {
        ctx.fillStyle = "#cbd5e1";
      }

      ctx.beginPath();
      ctx.roundRect(x, y, barWidth, barHeight, 1.5);
      ctx.fill();
    }

    if (duration > 0) {
      const playheadX = Math.min(width - 1.5, Math.max(0, progress * width));
      ctx.fillStyle = "#991b1b";
      ctx.fillRect(playheadX, 2, 1.5, height - 4);
    }

    ctx.restore();
  }, [peaks, duration, currentTime, hoverProgress]);

  useEffect(() => {
    drawWaveform();
  }, [drawWaveform]);

  useEffect(() => {
    const handleResize = () => drawWaveform();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [drawWaveform]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const handleRestart = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    setCurrentTime(0);
  };

  const handleSeekClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const audio = audioRef.current;
    if (!canvas || !audio || duration <= 0) return;

    const rect = canvas.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const targetTime = ratio * duration;
    audio.currentTime = targetTime;
    setCurrentTime(targetTime);
  };

  const handleCanvasMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || duration <= 0) return;
    const rect = canvas.getBoundingClientRect();
    setHoverProgress(Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)));
  };

  if (isGenerating) {
    return (
      <section className="bg-white border border-slate-200 rounded-xl p-5" aria-live="polite">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div className="space-y-1.5">
            <div className="h-4 w-48 bg-slate-200 rounded animate-pulse" />
            <div className="h-3 w-64 bg-slate-100 rounded animate-pulse" />
          </div>
          <div className="h-9 w-28 bg-slate-100 rounded-lg animate-pulse" />
        </div>
        <div className="h-20 w-full bg-slate-50 border border-slate-100 rounded-lg flex items-center justify-center">
          <span className="text-sm text-slate-500 font-medium">
            Sedang merender gelombang audio studio 24 kHz...
          </span>
        </div>
      </section>
    );
  }

  if (!take) {
    return (
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Monitor Audio Studio</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Hasil rekaman WAV 24 kHz dan bentuk gelombang interaktif akan muncul di sini setelah Anda menekan Buat Voice Over.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap shrink-0">
            00:00 / 00:00
          </span>
        </div>
        <div className="h-16 w-full bg-slate-50 border border-dashed border-slate-200 rounded-lg flex items-center justify-center px-4">
          <span className="text-xs text-slate-400">Belum ada audio aktif di monitor</span>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5">
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => {
            if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
              setDuration(e.currentTarget.duration);
            }
          }}
          onEnded={() => setIsPlaying(false)}
        />
      )}

      <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-900 truncate">{take.title}</h2>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
            <span>{take.voiceLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{take.mode === "dialogue" ? "Dialog Dua Suara" : "Narasi Tunggal"}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">WAV 24 kHz</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onDownload(take)}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Unduh WAV</span>
        </button>
      </div>

      <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2.5 mb-4">
        <canvas
          ref={canvasRef}
          onClick={handleSeekClick}
          onMouseMove={handleCanvasMove}
          onMouseLeave={() => setHoverProgress(null)}
          className="w-full h-16 block cursor-pointer"
          aria-label="Gelombang audio interaktif untuk menggeser posisi putar"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={togglePlay}
            className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? "Jeda" : "Putar Audio"}</span>
          </button>

          <button
            type="button"
            onClick={handleRestart}
            title="Ulangi dari awal"
            aria-label="Ulangi dari awal"
            className="inline-flex items-center justify-center w-10 h-10 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsMuted((m) => !m)}
            title={isMuted ? "Aktifkan suara" : "Bisukan suara"}
            aria-label={isMuted ? "Aktifkan suara" : "Bisukan suara"}
            className="inline-flex items-center justify-center w-10 h-10 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg" role="group" aria-label="Kecepatan putar">
            {PLAYBACK_RATES.map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => setPlaybackRate(rate)}
                className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  playbackRate === rate
                    ? "bg-white text-slate-900 font-semibold shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {rate}x
              </button>
            ))}
          </div>

          <div className="font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap shrink-0">
            {formatTimecode(currentTime)} / {formatTimecode(duration)}
          </div>
        </div>
      </div>
    </section>
  );
};
