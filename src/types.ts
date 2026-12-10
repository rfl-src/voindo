export type VoiceId = "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr" | "Bambang" | "Yoko" | "Ucan";

export type TtsEngine = "gemini-3.8-flash-lite-tts" | "gemini-3.8-flash-tts";

export type StudioMode = "single" | "dialogue";

export type ActiveTab = "studio" | "voices" | "history";

export interface VoiceProfile {
  id: VoiceId;
  name: string;
  genderLabel: string;
  timbre: string;
  character: string;
  bestFor: string;
  sampleLine: string;
}

export interface StylePreset {
  id: string;
  label: string;
  prompt: string;
}

export interface DialogueLine {
  id: string;
  speaker: string;
  text: string;
}

export interface SpeakerConfig {
  name: string;
  voiceName: VoiceId;
  style: string;
}

export interface ScriptTemplate {
  id: string;
  label: string;
  category: string;
  mode: StudioMode;
  recommendedVoice: VoiceId;
  styleDirection: string;
  singleScript?: string;
  speakerA?: SpeakerConfig;
  speakerB?: SpeakerConfig;
  dialogueLines?: Array<{ speaker: string; text: string }>;
}

export interface AudioTake {
  id: string;
  title: string;
  mode: StudioMode;
  voiceLabel: string;
  styleDirection: string;
  engine: TtsEngine;
  scriptPreview: string;
  fullScript: string;
  dialogueLines?: DialogueLine[];
  audioBase64: string;
  durationSec: number;
  createdAt: number;
}

export interface VideoSegment {
  startSec: number;
  endSec: number;
  visualCaption: string;
  transitionCue: string;
  suggestedVoiceover: string;
}

export interface VideoAnalysisResult {
  title: string;
  summary: string;
  detectedCaptions: string[];
  overallTempo: string;
  recommendedVoice: VoiceId;
  segments: VideoSegment[];
}
