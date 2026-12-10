import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  Download,
  Loader2,
  Mic,
  Pause,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Volume2,
  Wand2,
} from "lucide-react";
import {
  SCRIPT_TEMPLATES,
  STYLE_PRESETS,
  VOCAL_CUES,
  VOICE_PROFILES,
} from "./data/presets";
import {
  base64WavToBlobUrl,
  downloadWavFile,
  formatTimecode,
  loadTakes,
  measureWavDurationAndPeaks,
  removeTake,
  saveTake,
} from "./lib/audioDb";
import {
  ActiveTab,
  AudioTake,
  DialogueLine,
  SpeakerConfig,
  StudioMode,
  TtsEngine,
  VoiceId,
} from "./types";
import { WaveformPlayer } from "./components/WaveformPlayer";
import { ScriptAssistantModal } from "./components/ScriptAssistantModal";
import { PWAInstallButton } from "./components/PWAInstallButton";
import { OfflineIndicator } from "./components/OfflineIndicator";
import { VideoSyncPanel } from "./components/VideoSyncPanel";

function createLineId(): string {
  return `line_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export default function App() {
  const defaultTemplate = SCRIPT_TEMPLATES[0];

  const [activeTab, setActiveTab] = useState<ActiveTab>("studio");
  const [mode, setMode] = useState<StudioMode>("single");
  const [projectTitle, setProjectTitle] = useState<string>(defaultTemplate.label);

  // Single-speaker state
  const [singleScript, setSingleScript] = useState<string>(defaultTemplate.singleScript || "");
  const [selectedVoice, setSelectedVoice] = useState<VoiceId>(defaultTemplate.recommendedVoice);
  const [styleDirection, setStyleDirection] = useState<string>(defaultTemplate.styleDirection);
  const [engine, setEngine] = useState<TtsEngine>("gemini-3.8-flash-lite-tts");

  // Dialogue state
  const dialogueDefault = SCRIPT_TEMPLATES.find((t) => t.mode === "dialogue")!;
  const [speakerA, setSpeakerA] = useState<SpeakerConfig>(
    dialogueDefault.speakerA || {
      name: "Raka",
      voiceName: "Puck",
      style: "Curious, lively podcast host",
    }
  );
  const [speakerB, setSpeakerB] = useState<SpeakerConfig>(
    dialogueDefault.speakerB || {
      name: "Nadia",
      voiceName: "Kore",
      style: "Thoughtful, warm creative director",
    }
  );
  const [dialogueLines, setDialogueLines] = useState<DialogueLine[]>(() =>
    (dialogueDefault.dialogueLines || []).map((l) => ({
      id: createLineId(),
      speaker: l.speaker,
      text: l.text,
    }))
  );
  const [activeDialogueLineId, setActiveDialogueLineId] = useState<string | null>(null);

  // Generation & playback state
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isPolishing, setIsPolishing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [currentTake, setCurrentTake] = useState<AudioTake | null>(null);
  const [takes, setTakes] = useState<AudioTake[]>([]);

  // Voice preview playback state
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const [loadingPreviewVoice, setLoadingPreviewVoice] = useState<VoiceId | null>(null);
  const [playingPreviewVoice, setPlayingPreviewVoice] = useState<VoiceId | null>(null);

  // History view state
  const [historySearch, setHistorySearch] = useState<string>("");
  const [historyFilter, setHistoryFilter] = useState<"all" | StudioMode>("all");
  const historyAudioRef = useRef<HTMLAudioElement | null>(null);
  const historyUrlRef = useRef<string | null>(null);
  const [playingHistoryId, setPlayingHistoryId] = useState<string | null>(null);

  // Script Assistant modal state
  const [isAssistantOpen, setIsAssistantOpen] = useState<boolean>(false);

  useEffect(() => {
    loadTakes().then((stored) => {
      setTakes(stored);
      if (stored.length > 0) {
        setCurrentTake(stored[0]);
      }
    });

    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      if (historyUrlRef.current) URL.revokeObjectURL(historyUrlRef.current);
    };
  }, []);

  const scriptMetrics = useMemo(() => {
    const text =
      mode === "single"
        ? singleScript.trim()
        : dialogueLines.map((l) => l.text.trim()).join(" ").trim();
    const chars = text.length;
    const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
    const estSeconds = words > 0 ? Math.max(1, Math.round(words / 2.35)) : 0;
    return { chars, words, estSeconds };
  }, [mode, singleScript, dialogueLines]);

  const filteredTakes = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return takes.filter((t) => {
      if (historyFilter !== "all" && t.mode !== historyFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.voiceLabel.toLowerCase().includes(q) ||
        t.scriptPreview.toLowerCase().includes(q)
      );
    });
  }, [takes, historySearch, historyFilter]);

  const stopPreviewAudio = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPlayingPreviewVoice(null);
  };

  const handlePreviewVoice = async (voiceId: VoiceId) => {
    if (playingPreviewVoice === voiceId) {
      stopPreviewAudio();
      return;
    }

    stopPreviewAudio();
    setLoadingPreviewVoice(voiceId);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/tts/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ voiceName: voiceId }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Gagal memutar pratinjau suara.");
      }

      const url = base64WavToBlobUrl(data.audioBase64);
      previewUrlRef.current = url;
      const audio = new Audio(url);
      previewAudioRef.current = audio;

      audio.onended = () => {
        setPlayingPreviewVoice(null);
      };
      await audio.play();
      setPlayingPreviewVoice(voiceId);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Gagal memutar pratinjau suara.");
    } finally {
      setLoadingPreviewVoice(null);
    }
  };

  const handleApplyTemplate = (templateId: string) => {
    const tpl = SCRIPT_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    setErrorMessage(null);
    setProjectTitle(tpl.label);
    setMode(tpl.mode);
    setStyleDirection(tpl.styleDirection);

    if (tpl.mode === "single") {
      setSingleScript(tpl.singleScript || "");
      setSelectedVoice(tpl.recommendedVoice);
    } else {
      if (tpl.speakerA) setSpeakerA(tpl.speakerA);
      if (tpl.speakerB) setSpeakerB(tpl.speakerB);
      setDialogueLines(
        (tpl.dialogueLines || []).map((l) => ({
          id: createLineId(),
          speaker: l.speaker,
          text: l.text,
        }))
      );
    }
  };

  const handlePolishScript = async () => {
    if (!singleScript.trim()) {
      setErrorMessage("Tuliskan naskah terlebih dahulu sebelum dirapikan.");
      return;
    }
    setIsPolishing(true);
    setErrorMessage(null);
    try {
      const response = await fetch("/api/script/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "polish",
          format: "single",
          tone: styleDirection || "Natural dan profesional",
          existingText: singleScript,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Gagal merapikan naskah.");
      }
      if (data.singleScript) {
        setSingleScript(data.singleScript);
      }
      if (data.styleDirection) {
        setStyleDirection(data.styleDirection);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Gagal merapikan naskah.");
    } finally {
      setIsPolishing(false);
    }
  };

  const handleGenerateVoiceOver = async () => {
    setErrorMessage(null);

    if (mode === "single" && !singleScript.trim()) {
      setErrorMessage("Masukkan naskah voice over sebelum memulai proses audio.");
      return;
    }

    if (mode === "dialogue") {
      const filledLines = dialogueLines.filter((l) => l.text.trim().length > 0);
      if (filledLines.length === 0) {
        setErrorMessage("Tambahkan minimal satu baris dialog yang terisi.");
        return;
      }
      if (!speakerA.name.trim() || !speakerB.name.trim()) {
        setErrorMessage("Nama kedua pembicara harus diisi.");
        return;
      }
      if (speakerA.name.trim().toLowerCase() === speakerB.name.trim().toLowerCase()) {
        setErrorMessage("Nama Pembicara 1 dan Pembicara 2 tidak boleh sama.");
        return;
      }
    }

    stopPreviewAudio();
    setIsGenerating(true);

    try {
      let response: Response;
      if (mode === "single") {
        response = await fetch("/api/tts/single", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: singleScript,
            voiceName: selectedVoice,
            style: styleDirection,
            engine,
          }),
        });
      } else {
        response = await fetch("/api/tts/dialogue", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lines: dialogueLines
              .filter((l) => l.text.trim().length > 0)
              .map((l) => ({
                speaker: l.speaker === speakerA.name ? speakerA.name : speakerB.name,
                text: l.text.trim(),
              })),
            speakerA,
            speakerB,
          }),
        });
      }

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Gagal membuat audio voice over.");
      }

      const measured = await measureWavDurationAndPeaks(data.audioBase64, 96);
      const rawScript =
        mode === "single"
          ? singleScript.trim()
          : dialogueLines.map((l) => `${l.speaker}: ${l.text}`).join("\n");

      const newTake: AudioTake = {
        id: `take_${Date.now()}`,
        title: projectTitle.trim() || "Rekaman Voice Over",
        mode,
        voiceLabel:
          mode === "single"
            ? selectedVoice
            : `${speakerA.name} (${speakerA.voiceName}) & ${speakerB.name} (${speakerB.voiceName})`,
        styleDirection:
          mode === "single"
            ? styleDirection
            : `${speakerA.style} / ${speakerB.style}`,
        engine: mode === "single" ? engine : "gemini-3.8-flash-tts",
        scriptPreview: rawScript.slice(0, 120),
        fullScript: rawScript,
        dialogueLines: mode === "dialogue" ? dialogueLines : undefined,
        audioBase64: data.audioBase64,
        durationSec: measured.durationSec,
        createdAt: Date.now(),
      };

      setCurrentTake(newTake);
      setTakes((prev) => [newTake, ...prev]);
      await saveTake(newTake);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Terjadi kesalahan saat membuat audio.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleInsertCue = (token: string) => {
    if (mode === "single") {
      setSingleScript((prev) => `${prev.trimEnd()} ${token} `);
      return;
    }

    const targetId = activeDialogueLineId || dialogueLines[dialogueLines.length - 1]?.id;
    if (!targetId) return;
    setDialogueLines((prev) =>
      prev.map((line) =>
        line.id === targetId ? { ...line, text: `${line.text.trimEnd()} ${token} ` } : line
      )
    );
  };

  const handleSpeakerNameChange = (which: "A" | "B", newName: string) => {
    const oldName = which === "A" ? speakerA.name : speakerB.name;
    if (which === "A") {
      setSpeakerA((prev) => ({ ...prev, name: newName }));
    } else {
      setSpeakerB((prev) => ({ ...prev, name: newName }));
    }
    setDialogueLines((prev) =>
      prev.map((line) => (line.speaker === oldName ? { ...line, speaker: newName } : line))
    );
  };

  const handleToggleHistoryPlay = async (take: AudioTake) => {
    if (playingHistoryId === take.id) {
      if (historyAudioRef.current) {
        historyAudioRef.current.pause();
        historyAudioRef.current = null;
      }
      setPlayingHistoryId(null);
      return;
    }

    if (historyAudioRef.current) {
      historyAudioRef.current.pause();
    }
    if (historyUrlRef.current) {
      URL.revokeObjectURL(historyUrlRef.current);
    }

    const url = base64WavToBlobUrl(take.audioBase64);
    historyUrlRef.current = url;
    const audio = new Audio(url);
    historyAudioRef.current = audio;
    audio.onended = () => setPlayingHistoryId(null);
    await audio.play();
    setPlayingHistoryId(take.id);
  };

  const handleLoadTakeIntoStudio = (take: AudioTake) => {
    setProjectTitle(take.title);
    setMode(take.mode);
    setCurrentTake(take);
    if (take.mode === "single") {
      setSingleScript(take.fullScript);
      if (VOICE_PROFILES.some((v) => v.id === take.voiceLabel)) {
        setSelectedVoice(take.voiceLabel as VoiceId);
      }
      setStyleDirection(take.styleDirection);
      setEngine(take.engine);
    } else if (take.dialogueLines) {
      setDialogueLines(take.dialogueLines);
    }
    setActiveTab("studio");
  };

  const handleDeleteTake = async (id: string) => {
    if (playingHistoryId === id && historyAudioRef.current) {
      historyAudioRef.current.pause();
      setPlayingHistoryId(null);
    }
    setTakes((prev) => prev.filter((t) => t.id !== id));
    if (currentTake?.id === id) {
      setCurrentTake(null);
    }
    await removeTake(id);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab("studio")}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-red-600"
          >
            Swara Studio
          </button>

          {/* Zone 2: Clean single-line text nav links */}
          <nav className="flex items-center gap-5 sm:gap-7 text-sm font-medium" aria-label="Navigasi utama">
            <button
              type="button"
              onClick={() => setActiveTab("studio")}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === "studio"
                  ? "border-red-600 text-slate-900 font-semibold"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              Studio
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("voices")}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === "voices"
                  ? "border-red-600 text-slate-900 font-semibold"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              Pustaka Suara
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("history")}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === "history"
                  ? "border-red-600 text-slate-900 font-semibold"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              Riwayat{takes.length > 0 ? ` (${takes.length})` : ""}
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setIsAssistantOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>Asisten Naskah</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {activeTab === "studio" && (
          <div className="space-y-6">
            {/* Workspace Control Strip */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                  Studio Produksi Voice Over
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Tulis naskah narasi atau dialog dua pembicara, arahkan gaya suara, lalu ekspor ke WAV 24 kHz.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg" role="group" aria-label="Format produksi">
                  <button
                    type="button"
                    onClick={() => setMode("single")}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      mode === "single"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Narasi Tunggal
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("dialogue")}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      mode === "dialogue"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Dialog Dua Suara
                  </button>
                </div>

                <select
                  aria-label="Pilih contoh naskah"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      handleApplyTemplate(e.target.value);
                      e.target.value = "";
                    }
                  }}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:border-slate-300 focus:outline-none focus:border-red-600 cursor-pointer"
                >
                  <option value="" disabled>
                    Muat Contoh Naskah...
                  </option>
                  {SCRIPT_TEMPLATES.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.label} — {tpl.category}
                    </option>
                  ))}
                </select>

                <PWAInstallButton />
              </div>
            </div>

            {/* Primary 2-Column Studio Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Video Sync + Script Editor + Waveform Monitor */}
              <div className="lg:col-span-7 xl:col-span-8 space-y-6">
                <VideoSyncPanel
                  currentTake={currentTake}
                  onApplyVideoScript={({
                    title,
                    script,
                    styleDirection: tempoStyle,
                    recommendedVoice,
                  }) => {
                    setProjectTitle(title);
                    setMode("single");
                    setSingleScript(script);
                    setStyleDirection(tempoStyle);
                    setSelectedVoice(recommendedVoice);
                    if (["Bambang", "Yoko", "Ucan"].includes(recommendedVoice)) {
                      setEngine("gemini-3.8-flash-tts");
                    }
                  }}
                />

                <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-100">
                    <div className="flex-1 min-w-[200px]">
                      <label htmlFor="project-title" className="sr-only">
                        Judul Proyek
                      </label>
                      <input
                        id="project-title"
                        type="text"
                        value={projectTitle}
                        onChange={(e) => setProjectTitle(e.target.value)}
                        placeholder="Judul Proyek Voice Over"
                        className="w-full text-base font-semibold text-slate-900 bg-transparent border-0 p-0 focus:outline-none focus:ring-0 placeholder:text-slate-400"
                      />
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {mode === "single" && (
                        <button
                          type="button"
                          onClick={handlePolishScript}
                          disabled={isPolishing || !singleScript.trim()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {isPolishing ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                          <span>{isPolishing ? "Merapikan..." : "Rapikan Naskah"}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (mode === "single") {
                            setSingleScript("");
                          } else {
                            setDialogueLines([
                              { id: createLineId(), speaker: speakerA.name, text: "" },
                              { id: createLineId(), speaker: speakerB.name, text: "" },
                            ]);
                          }
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Bersihkan
                      </button>
                    </div>
                  </div>

                  {mode === "single" ? (
                    <div>
                      <label htmlFor="single-script-editor" className="sr-only">
                        Naskah Voice Over
                      </label>
                      <textarea
                        id="single-script-editor"
                        rows={9}
                        value={singleScript}
                        onChange={(e) => setSingleScript(e.target.value)}
                        placeholder="Tulis atau tempel naskah voice over Anda di sini. Gunakan tanda koma dan titik untuk mengatur jeda napas yang alami..."
                        className="w-full text-[15px] leading-relaxed text-slate-900 bg-slate-50/70 border border-slate-200 rounded-lg p-4 focus:outline-none focus:bg-white focus:border-red-600 focus:ring-2 focus:ring-red-600/15 resize-y min-h-[220px]"
                      />
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {/* Dual Speaker Setup Row */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-slate-50 border border-slate-200/80 rounded-lg">
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-700">Pembicara 1</span>
                            <select
                              aria-label="Suara Pembicara 1"
                              value={speakerA.voiceName}
                              onChange={(e) =>
                                setSpeakerA((prev) => ({
                                  ...prev,
                                  voiceName: e.target.value as VoiceId,
                                }))
                              }
                              className="px-2.5 py-1 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-red-600"
                            >
                              {VOICE_PROFILES.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.name} ({v.genderLabel})
                                </option>
                              ))}
                            </select>
                          </div>
                          <input
                            type="text"
                            value={speakerA.name}
                            onChange={(e) => handleSpeakerNameChange("A", e.target.value)}
                            placeholder="Nama Pembicara 1"
                            className="w-full px-3 py-1.5 text-sm font-medium text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-red-600"
                          />
                          <input
                            type="text"
                            value={speakerA.style}
                            onChange={(e) =>
                              setSpeakerA((prev) => ({ ...prev, style: e.target.value }))
                            }
                            placeholder="Gaya bicara (mis. ceria, antusias)"
                            className="w-full px-3 py-1.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-red-600"
                          />
                        </div>

                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-700">Pembicara 2</span>
                            <select
                              aria-label="Suara Pembicara 2"
                              value={speakerB.voiceName}
                              onChange={(e) =>
                                setSpeakerB((prev) => ({
                                  ...prev,
                                  voiceName: e.target.value as VoiceId,
                                }))
                              }
                              className="px-2.5 py-1 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-red-600"
                            >
                              {VOICE_PROFILES.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.name} ({v.genderLabel})
                                </option>
                              ))}
                            </select>
                          </div>
                          <input
                            type="text"
                            value={speakerB.name}
                            onChange={(e) => handleSpeakerNameChange("B", e.target.value)}
                            placeholder="Nama Pembicara 2"
                            className="w-full px-3 py-1.5 text-sm font-medium text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-red-600"
                          />
                          <input
                            type="text"
                            value={speakerB.style}
                            onChange={(e) =>
                              setSpeakerB((prev) => ({ ...prev, style: e.target.value }))
                            }
                            placeholder="Gaya bicara (mis. hangat, tenang)"
                            className="w-full px-3 py-1.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-red-600"
                          />
                        </div>
                      </div>

                      {/* Dialogue Lines */}
                      <div className="space-y-3">
                        {dialogueLines.map((line, index) => (
                          <div
                            key={line.id}
                            className="flex items-start gap-3 p-3 bg-slate-50/70 border border-slate-200 rounded-lg"
                          >
                            <div className="w-32 shrink-0 space-y-1">
                              <span className="block font-mono text-[11px] text-slate-400 tabular-nums">
                                Baris {String(index + 1).padStart(2, "0")}
                              </span>
                              <select
                                aria-label={`Pilih pembicara baris ${index + 1}`}
                                value={line.speaker}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setDialogueLines((prev) =>
                                    prev.map((item) =>
                                      item.id === line.id ? { ...item, speaker: val } : item
                                    )
                                  );
                                }}
                                className="w-full px-2.5 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-red-600"
                              >
                                <option value={speakerA.name}>{speakerA.name || "Pembicara 1"}</option>
                                <option value={speakerB.name}>{speakerB.name || "Pembicara 2"}</option>
                              </select>
                            </div>

                            <textarea
                              rows={2}
                              value={line.text}
                              onFocus={() => setActiveDialogueLineId(line.id)}
                              onChange={(e) => {
                                const val = e.target.value;
                                setDialogueLines((prev) =>
                                  prev.map((item) =>
                                    item.id === line.id ? { ...item, text: val } : item
                                  )
                                );
                              }}
                              placeholder="Tulis dialog pembicara..."
                              className="flex-1 text-sm text-slate-900 bg-white border border-slate-200 rounded-md px-3 py-2 focus:outline-none focus:border-red-600 resize-none"
                            />

                            <button
                              type="button"
                              disabled={dialogueLines.length <= 1}
                              onClick={() =>
                                setDialogueLines((prev) => prev.filter((item) => item.id !== line.id))
                              }
                              aria-label="Hapus baris dialog"
                              className="p-2 text-slate-400 hover:text-red-600 disabled:opacity-30 rounded-md transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const lastSpeaker = dialogueLines[dialogueLines.length - 1]?.speaker;
                          const nextSpeaker =
                            lastSpeaker === speakerA.name ? speakerB.name : speakerA.name;
                          const id = createLineId();
                          setDialogueLines((prev) => [
                            ...prev,
                            { id, speaker: nextSpeaker, text: "" },
                          ]);
                          setActiveDialogueLineId(id);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tambah Baris Dialog</span>
                      </button>
                    </div>
                  )}

                  {/* Expression Token Bar (when expressive engine or dialogue mode is active) + Unboxed Metrics */}
                  <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    {(mode === "dialogue" || engine === "gemini-3.8-flash-tts") ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-slate-500 mr-1">Sisipkan ekspresi:</span>
                        {VOCAL_CUES.map((cue) => (
                          <button
                            key={cue.token}
                            type="button"
                            onClick={() => handleInsertCue(cue.token)}
                            className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            title={`Sisipkan ${cue.token}`}
                          >
                            {cue.label}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-500">
                        Tips: Gunakan koma untuk jeda singkat dan tanda seru untuk penekanan.
                      </span>
                    )}

                    <div className="flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap shrink-0">
                      <span>{scriptMetrics.chars} kar</span>
                      <span aria-hidden="true">·</span>
                      <span>{scriptMetrics.words} kata</span>
                      <span aria-hidden="true">·</span>
                      <span>Est. {formatTimecode(scriptMetrics.estSeconds)}</span>
                    </div>
                  </div>
                </section>

                {/* Waveform Monitor */}
                <WaveformPlayer
                  take={currentTake}
                  isGenerating={isGenerating}
                  onDownload={(take) =>
                    downloadWavFile(
                      take.audioBase64,
                      take.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "voice-over"
                    )
                  }
                />
              </div>

              {/* Right Column: Voice Talent & Acoustic Direction Rack */}
              <aside className="lg:col-span-5 xl:col-span-4 space-y-6">
                <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
                  {mode === "single" ? (
                    <>
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <h2 className="text-sm font-semibold text-slate-900">Pengisi Suara</h2>
                          <button
                            type="button"
                            onClick={() => setActiveTab("voices")}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            <span>Detail Karakter</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="space-y-2">
                          {VOICE_PROFILES.map((voice) => {
                            const isSelected = selectedVoice === voice.id;
                            const isPreviewPlaying = playingPreviewVoice === voice.id;
                            const isPreviewLoading = loadingPreviewVoice === voice.id;

                            return (
                              <div
                                key={voice.id}
                                onClick={() => {
                                  setSelectedVoice(voice.id);
                                  if (["Bambang", "Yoko", "Ucan"].includes(voice.id)) {
                                    setEngine("gemini-3.8-flash-tts");
                                  }
                                }}
                                role="radio"
                                aria-checked={isSelected}
                                tabIndex={0}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    setSelectedVoice(voice.id);
                                    if (["Bambang", "Yoko", "Ucan"].includes(voice.id)) {
                                      setEngine("gemini-3.8-flash-tts");
                                    }
                                  }
                                }}
                                className={`flex items-center justify-between gap-3 p-3 rounded-lg border transition-colors cursor-pointer ${
                                  isSelected
                                    ? "bg-red-50/40 border-red-600"
                                    : "bg-white border-slate-200 hover:border-slate-300"
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="text-sm font-semibold text-slate-900">
                                      {voice.name}
                                    </span>
                                    <span className="text-xs text-slate-500">
                                      · {voice.genderLabel}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-500 truncate mt-0.5">
                                    {voice.timbre}
                                  </p>
                                </div>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handlePreviewVoice(voice.id);
                                  }}
                                  aria-label={`Dengar contoh suara ${voice.name}`}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                    isPreviewPlaying
                                      ? "bg-red-600 text-white"
                                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                                  }`}
                                >
                                  {isPreviewLoading ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : isPreviewPlaying ? (
                                    <Pause className="w-3.5 h-3.5" />
                                  ) : (
                                    <Volume2 className="w-3.5 h-3.5" />
                                  )}
                                  <span>{isPreviewPlaying ? "Berhenti" : "Dengar"}</span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="pt-4 border-t border-slate-100 space-y-3">
                        <h2 className="text-sm font-semibold text-slate-900">Arahan Gaya & Intonasi</h2>
                        <div className="flex flex-wrap gap-1.5">
                          {STYLE_PRESETS.map((preset) => {
                            const active = styleDirection === preset.prompt;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => setStyleDirection(preset.prompt)}
                                className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                  active
                                    ? "bg-slate-900 text-white border-slate-900"
                                    : "bg-white text-slate-700 border-slate-200 hover:border-slate-300"
                                }`}
                              >
                                {preset.label}
                              </button>
                            );
                          })}
                        </div>

                        <div>
                          <label htmlFor="custom-style" className="block text-xs text-slate-600 mb-1">
                            Arahan Gaya Kustom
                          </label>
                          <input
                            id="custom-style"
                            type="text"
                            value={styleDirection}
                            onChange={(e) => setStyleDirection(e.target.value)}
                            placeholder="Mis. Hangat, tenang, artikulasi jelas"
                            className="w-full px-3 py-2 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-red-600"
                          />
                        </div>
                      </div>

                      <div className="pt-4 border-t border-slate-100 space-y-2.5">
                        <span className="block text-sm font-semibold text-slate-900">
                          Mesin Pemrosesan Suara
                        </span>
                        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                          <button
                            type="button"
                            onClick={() => setEngine("gemini-3.8-flash-lite-tts")}
                            className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                              engine === "gemini-3.8-flash-lite-tts"
                                ? "bg-white text-slate-900 shadow-xs"
                                : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            Standar Cepat
                          </button>
                          <button
                            type="button"
                            onClick={() => setEngine("gemini-3.8-flash-tts")}
                            className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                              engine === "gemini-3.8-flash-tts"
                                ? "bg-white text-slate-900 shadow-xs"
                                : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            Ekspresif & Desain
                          </button>
                        </div>
                        <p className="text-xs text-slate-500">
                          {engine === "gemini-3.8-flash-lite-tts"
                            ? "Respons rendah latensi untuk narasi artikel, video, dan iklan."
                            : "Mendukung arahan vokal mendalam serta sisipan napas dan tawa."}
                        </p>
                      </div>
                    </>
                  ) : (
                    <div className="space-y-4">
                      <div>
                        <h2 className="text-sm font-semibold text-slate-900">
                          Produksi Dialog Dua Pembicara
                        </h2>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          Mode ini menggunakan mesin ekspresif dua suara untuk menghasilkan percakapan alami lengkap dengan pergantian giliran, jeda napas, dan reaksi spontan.
                        </p>
                      </div>

                      <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-800">{speakerA.name || "Pembicara 1"}</span>
                          <div className="flex items-center gap-2">
                            <span className="text-slate-500">{speakerA.voiceName}</span>
                            <button
                              type="button"
                              onClick={() => handlePreviewVoice(speakerA.voiceName)}
                              className="px-2 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded cursor-pointer"
                            >
                              {playingPreviewVoice === speakerA.voiceName ? "Stop" : "Dengar"}
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-200/70">
                          <span className="font-semibold text-slate-800">{speakerB.name || "Pembicara 2"}</span>
                          <div className="flex items-center gap-2">
                            <span className="text-slate-500">{speakerB.voiceName}</span>
                            <button
                              type="button"
                              onClick={() => handlePreviewVoice(speakerB.voiceName)}
                              className="px-2 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded cursor-pointer"
                            >
                              {playingPreviewVoice === speakerB.voiceName ? "Stop" : "Dengar"}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {errorMessage && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800"
                    >
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span>{errorMessage}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleGenerateVoiceOver}
                    disabled={isGenerating}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Memproses Voice Over...</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-4 h-4" />
                        <span>Buat Voice Over</span>
                      </>
                    )}
                  </button>
                </section>
              </aside>
            </div>
          </div>
        )}

        {activeTab === "voices" && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Pustaka Pengisi Suara
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Dengarkan karakter setiap pengisi suara studio dan pilih yang paling sesuai dengan nuansa naskah Anda.
              </p>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {VOICE_PROFILES.map((voice) => {
                const isPlaying = playingPreviewVoice === voice.id;
                const isLoading = loadingPreviewVoice === voice.id;

                return (
                  <article
                    key={voice.id}
                    className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5"
                  >
                    <div className="space-y-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <h2 className="text-lg font-bold text-slate-900">{voice.name}</h2>
                        <span className="text-xs font-medium text-slate-500">
                          {voice.genderLabel}
                        </span>
                      </div>

                      <p className="text-xs font-medium text-slate-600">{voice.timbre}</p>

                      <p className="text-sm text-slate-700 leading-relaxed">{voice.character}</p>

                      <div className="pt-2 border-t border-slate-100">
                        <span className="block text-xs font-semibold text-slate-800">
                          Cocok untuk
                        </span>
                        <p className="text-xs text-slate-600 mt-1">{voice.bestFor}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => handlePreviewVoice(voice.id)}
                        className={`flex-1 min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                          isPlaying
                            ? "bg-red-600 text-white"
                            : "bg-slate-100 text-slate-800 hover:bg-slate-200"
                        }`}
                      >
                        {isLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : isPlaying ? (
                          <Pause className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                        <span>{isPlaying ? "Hentikan" : "Putar Sampel"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedVoice(voice.id);
                          if (["Bambang", "Yoko", "Ucan"].includes(voice.id)) {
                            setEngine("gemini-3.8-flash-tts");
                          }
                          setMode("single");
                          setActiveTab("studio");
                        }}
                        className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Pakai Suara
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === "history" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                  Riwayat Rekaman
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Semua hasil rekaman tersimpan secara lokal di peramban Anda untuk diputar ulang atau diunduh kapan saja.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Cari judul atau suara..."
                    className="pl-8 pr-3.5 py-2 text-xs text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-red-600 w-56"
                  />
                </div>

                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                  {(
                    [
                      { id: "all", label: "Semua" },
                      { id: "single", label: "Narasi" },
                      { id: "dialogue", label: "Dialog" },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setHistoryFilter(item.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        historyFilter === item.id
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {takes.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-4">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-slate-900">
                    Belum ada rekaman voice over
                  </h2>
                  <p className="text-sm text-slate-500 max-w-md mx-auto">
                    Audio yang Anda buat di studio akan otomatis tersimpan di sini lengkap dengan naskah dan file WAV.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("studio")}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors cursor-pointer"
                >
                  <Mic className="w-4 h-4" />
                  <span>Buat Voice Over Pertama</span>
                </button>
              </div>
            ) : filteredTakes.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
                <p className="text-sm text-slate-600">
                  Tidak ada rekaman yang cocok dengan filter pencarian Anda.
                </p>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">Proyek & Cuplikan Naskah</th>
                        <th className="py-3 px-4 whitespace-nowrap">Pengisi Suara</th>
                        <th className="py-3 px-4 whitespace-nowrap">Format</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">Durasi</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">Waktu</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredTakes.map((take) => {
                        const isPlaying = playingHistoryId === take.id;
                        return (
                          <tr key={take.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-3 px-4 max-w-md">
                              <div className="font-semibold text-slate-900 truncate">
                                {take.title}
                              </div>
                              <div className="text-xs text-slate-500 truncate mt-0.5">
                                {take.scriptPreview}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                              {take.voiceLabel}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                              {take.mode === "dialogue" ? "Dialog 2 Suara" : "Narasi Tunggal"}
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                              {formatTimecode(take.durationSec)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                              {new Date(take.createdAt).toLocaleTimeString("id-ID", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleToggleHistoryPlay(take)}
                                  title={isPlaying ? "Hentikan" : "Putar"}
                                  aria-label={isPlaying ? "Hentikan audio" : "Putar audio"}
                                  className={`p-2 rounded-md transition-colors cursor-pointer ${
                                    isPlaying
                                      ? "bg-red-600 text-white"
                                      : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                                  }`}
                                >
                                  {isPlaying ? (
                                    <Pause className="w-3.5 h-3.5" />
                                  ) : (
                                    <Play className="w-3.5 h-3.5" />
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleLoadTakeIntoStudio(take)}
                                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                                >
                                  Muat
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    downloadWavFile(
                                      take.audioBase64,
                                      take.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") ||
                                        "voice-over"
                                    )
                                  }
                                  title="Unduh WAV"
                                  aria-label="Unduh file WAV"
                                  className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleDeleteTake(take.id)}
                                  title="Hapus rekaman"
                                  aria-label="Hapus rekaman"
                                  className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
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
      </main>

      <footer className="border-t border-slate-200 bg-white py-4">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>Swara Studio — Produksi Narasi & Voice Over</span>
          <span>Format ekspor WAV 24 kHz 16-bit mono</span>
        </div>
      </footer>

      <ScriptAssistantModal
        isOpen={isAssistantOpen}
        initialMode={mode}
        onClose={() => setIsAssistantOpen(false)}
        onApplyScript={(res) => {
          setProjectTitle(res.title);
          setMode(res.mode);
          if (res.styleDirection) setStyleDirection(res.styleDirection);
          if (res.mode === "single" && res.singleScript) {
            setSingleScript(res.singleScript);
          } else if (res.mode === "dialogue" && res.dialogueLines?.length) {
            setDialogueLines(
              res.dialogueLines.map((l) => ({
                id: createLineId(),
                speaker: l.speaker,
                text: l.text,
              }))
            );
          }
          setActiveTab("studio");
        }}
      />

      <OfflineIndicator />
    </div>
  );
}
