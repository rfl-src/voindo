import "dotenv/config";
import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_VOICES = new Set(["Kore", "Puck", "Charon", "Fenrir", "Zephyr", "Bambang", "Yoko", "Ucan"]);
const ALLOWED_ENGINES = new Set(["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"]);

const BAMBANG_PERSONA_STYLE =
  "Mature, resonant middle-aged Indonesian male narrator with a calm, deliberate pace, ideal for corporate presentations, documentary narrations, and instructional content";

const YOKO_PERSONA_STYLE =
  "Warm, clear, calm, friendly young Indonesian female voice with a natural Javanese-Indonesian accent, steady easy-to-follow pace, personal and authentic storyteller for advertisements and narration";

const UCAN_PERSONA_STYLE =
  "Young Indonesian male voice with a warm, relaxed, conversational tone and natural Jakarta-style delivery, engaging and authentic for social media videos, vlogs, and casual storytelling";

const DESIGNED_VOICE_CONFIG: Record<string, { prebuiltVoice: string; personaStyle: string }> = {
  Bambang: { prebuiltVoice: "Charon", personaStyle: BAMBANG_PERSONA_STYLE },
  Yoko: { prebuiltVoice: "Kore", personaStyle: YOKO_PERSONA_STYLE },
  Ucan: { prebuiltVoice: "Puck", personaStyle: UCAN_PERSONA_STYLE },
};

function resolveVoiceSettings(
  voiceId: string | undefined,
  userStyle: string,
  requestedEngine: string
): {
  displayVoice: string;
  prebuiltVoice: string;
  engine: string;
  combinedStyle: string;
} {
  const displayVoice = voiceId && ALLOWED_VOICES.has(voiceId) ? voiceId : "Kore";
  const designed = DESIGNED_VOICE_CONFIG[displayVoice];
  if (designed) {
    const combinedStyle = userStyle
      ? `${designed.personaStyle}. Delivery note: ${userStyle}`
      : designed.personaStyle;
    return {
      displayVoice,
      prebuiltVoice: designed.prebuiltVoice,
      engine: "gemini-3.8-flash-tts",
      combinedStyle: combinedStyle.slice(0, 340),
    };
  }
  return {
    displayVoice,
    prebuiltVoice: displayVoice,
    engine: requestedEngine,
    combinedStyle: userStyle,
  };
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// speechMetadata and speechConfig require v1beta on @google/genai >= 3.0.0
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const previewCache = new Map<string, string>();

const VOICE_PREVIEW_SCRIPTS: Record<string, { text: string; style: string }> = {
  Kore: {
    text: "Halo, saya Kore. Suara saya dirancang hangat dan jernih untuk narasi berita, edukasi, maupun konten merek Anda.",
    style: "Warm, articulate Indonesian studio narrator",
  },
  Puck: {
    text: "Hai! Saya Puck. Siap membawa energi segar, ceria, dan penuh semangat untuk iklan maupun video kreatif Anda.",
    style: "Energetic, bright, expressive commercial host",
  },
  Charon: {
    text: "Selamat datang. Saya Charon, menghadirkan karakter suara berat yang tenang dan berwibawa untuk dokumenter maupun trailer.",
    style: "Deep, authoritative, composed documentary narrator",
  },
  Fenrir: {
    text: "Saya Fenrir. Tegas, cepat, dan dinamis—pilihan tepat untuk promo olahraga, teknologi, dan narasi berintensitas tinggi.",
    style: "Bold, punchy, dynamic promo announcer",
  },
  Zephyr: {
    text: "Halo, bersama saya Zephyr. Dengan intonasi yang lembut dan menenangkan, cocok untuk panduan meditasi maupun cerita malam.",
    style: "Calm, gentle, soothing storytelling voice",
  },
  Bambang: {
    text: "Selamat pagi rekan-rekan sekalian. Saya Bambang. Dengan artikulasi yang tenang, matang, dan terukur, siap menyampaikan presentasi korporat maupun kisah dokumenter Anda.",
    style: BAMBANG_PERSONA_STYLE,
  },
  Yoko: {
    text: "Halo, salam hangat dari saya, Yoko. Dengan pembawaan yang ramah, jernih, dan menenangkan, saya siap menemani iklan, cerita rakyat, maupun materi belajar Anda.",
    style: YOKO_PERSONA_STYLE,
  },
  Ucan: {
    text: "Halo guys, kenalin gue Ucan. Suara santai khas anak muda Jakarta, pas banget buat nemenin vlog, konten media sosial, sampai cerita kasual lo sehari-hari.",
    style: UCAN_PERSONA_STYLE,
  },
};

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 500,
      message: "Kunci API Gemini belum dikonfigurasi pada panel Settings > Secrets.",
    };
  }
  if (raw.includes("API_KEY_INVALID") || raw.includes("PERMISSION_DENIED") || raw.includes("403")) {
    return {
      status: 403,
      message: "Kunci API Gemini tidak valid atau belum memiliki izin. Periksa Settings > Secrets.",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return {
      status: 429,
      message: "Batas kuota API sementara tercapai. Silakan coba beberapa saat lagi.",
    };
  }
  return {
    status: 500,
    message: `Gagal memproses permintaan audio: ${raw}`,
  };
}

interface DialogueLineInput {
  speaker: string;
  text: string;
}

interface SpeakerConfigInput {
  name: string;
  voiceName: string;
  style?: string;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  // Single-speaker voice-over generation
  app.post("/api/tts/single", async (req, res) => {
    try {
      const { text, voiceName, style, engine } = req.body as {
        text?: string;
        voiceName?: string;
        style?: string;
        engine?: string;
      };

      const cleanText = typeof text === "string" ? text.trim() : "";
      if (!cleanText) {
        res.status(400).json({ error: "Naskah voice over tidak boleh kosong." });
        return;
      }
      if (cleanText.length > 5000) {
        res.status(400).json({ error: "Naskah melebihi batas maksimal 5.000 karakter." });
        return;
      }

      const requestedEngine =
        engine && ALLOWED_ENGINES.has(engine) ? engine : "gemini-3.8-flash-lite-tts";
      const cleanStyle = typeof style === "string" ? style.trim().slice(0, 240) : "";
      const resolved = resolveVoiceSettings(voiceName, cleanStyle, requestedEngine);

      const part: { text: string; speechMetadata?: { style: string } } = {
        text: cleanText,
      };
      if (resolved.combinedStyle) {
        part.speechMetadata = { style: resolved.combinedStyle };
      }

      const response = await ttsAi.models.generateContent({
        model: resolved.engine,
        contents: [
          {
            role: "user",
            parts: [part],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: resolved.prebuiltVoice },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: "Model tidak mengembalikan data audio. Coba ubah naskah Anda." });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: "audio/wav",
        voiceName: resolved.displayVoice,
        engine: resolved.engine,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Dual-speaker dialogue / screenplay voice-over generation
  app.post("/api/tts/dialogue", async (req, res) => {
    try {
      const { lines, speakerA, speakerB } = req.body as {
        lines?: DialogueLineInput[];
        speakerA?: SpeakerConfigInput;
        speakerB?: SpeakerConfigInput;
      };

      if (!Array.isArray(lines) || lines.length === 0) {
        res.status(400).json({ error: "Tambahkan minimal satu baris dialog." });
        return;
      }

      const nameA = (speakerA?.name || "Pembicara 1").trim().slice(0, 40);
      const nameB = (speakerB?.name || "Pembicara 2").trim().slice(0, 40);
      if (!nameA || !nameB || nameA.toLowerCase() === nameB.toLowerCase()) {
        res.status(400).json({ error: "Nama kedua pembicara harus terisi dan berbeda." });
        return;
      }

      const resolvedA = resolveVoiceSettings(
        speakerA?.voiceName || "Puck",
        (speakerA?.style || "Natural, expressive studio host").trim().slice(0, 200),
        "gemini-3.8-flash-tts"
      );
      const resolvedB = resolveVoiceSettings(
        speakerB?.voiceName || "Kore",
        (speakerB?.style || "Warm, articulate co-host").trim().slice(0, 200),
        "gemini-3.8-flash-tts"
      );

      const validLines = lines
        .map((line) => ({
          speaker: (line.speaker || "").trim(),
          text: (line.text || "").trim(),
        }))
        .filter((line) => line.text.length > 0);

      if (validLines.length === 0) {
        res.status(400).json({ error: "Isi teks dialog tidak boleh kosong." });
        return;
      }

      const totalChars = validLines.reduce((sum, l) => sum + l.text.length, 0);
      if (totalChars > 5000) {
        res.status(400).json({ error: "Total naskah dialog melebihi 5.000 karakter." });
        return;
      }

      const parts = validLines.map((line) => {
        const isA = line.speaker === nameA;
        const resolvedSpeaker = isA ? nameA : nameB;
        const resolvedStyle = isA ? resolvedA.combinedStyle : resolvedB.combinedStyle;
        return {
          text: `${resolvedSpeaker}: ${line.text}`,
          speechMetadata: {
            speaker: resolvedSpeaker,
            style: resolvedStyle,
          },
        };
      });

      const response = await ttsAi.models.generateContent({
        model: "gemini-3.8-flash-tts",
        contents: [
          {
            role: "user",
            parts,
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            multiSpeakerVoiceConfig: {
              speakerVoiceConfigs: [
                {
                  speaker: nameA,
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: resolvedA.prebuiltVoice },
                  },
                },
                {
                  speaker: nameB,
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: resolvedB.prebuiltVoice },
                  },
                },
              ],
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: "Model gagal membuat audio dialog. Periksa kembali format naskah." });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: "audio/wav",
        engine: "gemini-3.8-flash-tts",
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Voice sample preview with in-memory server cache
  app.post("/api/tts/preview", async (req, res) => {
    try {
      const { voiceName } = req.body as { voiceName?: string };
      const selectedVoice = voiceName && ALLOWED_VOICES.has(voiceName) ? voiceName : "Kore";

      const cached = previewCache.get(selectedVoice);
      if (cached) {
        res.json({ audioBase64: cached, mimeType: "audio/wav", voiceName: selectedVoice });
        return;
      }

      const sample = VOICE_PREVIEW_SCRIPTS[selectedVoice];
      const resolved = resolveVoiceSettings(selectedVoice, sample.style, "gemini-3.8-flash-lite-tts");
      const response = await ttsAi.models.generateContent({
        model: resolved.engine,
        contents: [
          {
            role: "user",
            parts: [
              {
                text: sample.text,
                speechMetadata: {
                  style: sample.style,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: resolved.prebuiltVoice },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: "Gagal memuat pratinjau suara." });
        return;
      }

      previewCache.set(selectedVoice, base64Audio);
      res.json({ audioBase64: base64Audio, mimeType: "audio/wav", voiceName: selectedVoice });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // AI Script Drafter & Polisher using gemini-4-hydrogen
  app.post("/api/script/generate", async (req, res) => {
    try {
      const { topic, format, tone, durationSec, existingText, mode } = req.body as {
        topic?: string;
        format?: "single" | "dialogue";
        tone?: string;
        durationSec?: number;
        existingText?: string;
        mode?: "draft" | "polish";
      };

      const isDialogue = format === "dialogue";
      const isPolish = mode === "polish" && typeof existingText === "string" && existingText.trim().length > 0;
      const targetDuration = typeof durationSec === "number" ? Math.min(Math.max(durationSec, 10), 120) : 25;

      if (!isPolish && (!topic || !topic.trim())) {
        res.status(400).json({ error: "Masukkan topik atau brief naskah terlebih dahulu." });
        return;
      }

      const prompt = isPolish
        ? `Rapikan dan poles naskah voice over berikut agar terdengar natural saat dibacakan, beri tanda jeda (koma/titik) yang enak didengar, dan pertahankan pesan utamanya. Bahasa mengikuti naskah asli (utamakan Bahasa Indonesia yang mengalir alami).\n\nGaya target: ${tone || "Profesional dan jelas"}\nNaskah asli:\n${existingText}`
        : isDialogue
          ? `Buatkan naskah dialog voice over dua pembicara (Raka dan Nadia) berdurasi sekitar ${targetDuration} detik dalam Bahasa Indonesia yang natural dan siap rekam. Topik/Brief: ${topic}. Nada bicara: ${tone || "Santai namun informatif"}. Boleh menyisipkan tanda jeda atau ekspresi alami seperti <breath>, <laugh>, atau |mhm| seperlunya agar terasa hidup.`
          : `Buatkan naskah voice over tunggal berdurasi sekitar ${targetDuration} detik (~${Math.round(targetDuration * 2.3)} kata) dalam Bahasa Indonesia yang enak didengar, ritmis, dan siap dibacakan. Topik/Brief: ${topic}. Gaya/Nada: ${tone || "Hangat dan meyakinkan"}. Jangan sertakan instruksi panggung dalam kurung siku seperti [musik masuk]; tulis murni teks yang diucapkan saja.`;

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            "Anda adalah penulis naskah voice over dan sutradara audio profesional Indonesia. Hasilkan naskah yang langsung siap dibacakan oleh pengisi suara tanpa catatan panggung atau simbol markdown.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: {
                type: Type.STRING,
                description: "Judul singkat untuk proyek voice over ini.",
              },
              styleDirection: {
                type: Type.STRING,
                description:
                  "Arahan gaya bicara singkat dalam Bahasa Inggris atau Indonesia untuk speechMetadata.style, misalnya 'Warm, engaging Indonesian commercial narrator'.",
              },
              singleScript: {
                type: Type.STRING,
                description: "Teks naskah siap baca jika formatnya single.",
              },
              dialogueLines: {
                type: Type.ARRAY,
                description: "Daftar baris dialog jika formatnya dialogue.",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    speaker: { type: Type.STRING },
                    text: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Analyze uploaded video to detect on-screen captions, transitions, and tempo-matched VO script
  app.post(
    "/api/video/analyze",
    express.raw({ type: ["video/*", "application/octet-stream"], limit: "45mb" }),
    async (req, res) => {
      let uploadedFileName: string | null = null;
      try {
        if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
          res.status(400).json({ error: "File video kosong atau format unggahan tidak valid." });
          return;
        }

        const headerMime =
          (typeof req.headers["x-video-mime"] === "string" && req.headers["x-video-mime"]) ||
          (typeof req.headers["content-type"] === "string" && req.headers["content-type"]) ||
          "video/mp4";
        const mimeType = headerMime.split(";")[0].trim();
        if (!mimeType.startsWith("video/")) {
          res.status(400).json({ error: "Format file harus berupa video (MP4, WebM, atau MOV)." });
          return;
        }

        const rawDuration =
          typeof req.headers["x-video-duration"] === "string"
            ? Number.parseFloat(req.headers["x-video-duration"])
            : NaN;
        const durationNote =
          Number.isFinite(rawDuration) && rawDuration > 0
            ? `Durasi total video adalah sekitar ${rawDuration.toFixed(1)} detik.`
            : "Perkirakan durasi video secara akurat dari aliran frame.";

        let videoPart:
          | { inlineData: { mimeType: string; data: string } }
          | { fileData: { fileUri: string; mimeType: string } };

        if (req.body.length <= 15 * 1024 * 1024) {
          videoPart = {
            inlineData: {
              mimeType,
              data: req.body.toString("base64"),
            },
          };
        } else {
          const uploaded = await ai.files.upload({
            file: new Blob([new Uint8Array(req.body)], { type: mimeType }),
            config: { mimeType },
          });
          uploadedFileName = uploaded.name || null;

          let fileState = uploaded.state;
          let activeFile = uploaded;
          let attempts = 0;
          while (fileState === "PROCESSING" && attempts < 20 && uploadedFileName) {
            await new Promise((r) => setTimeout(r, 1500));
            activeFile = await ai.files.get({ name: uploadedFileName });
            fileState = activeFile.state;
            attempts++;
          }

          if (fileState === "FAILED" || !activeFile.uri) {
            res.status(502).json({ error: "Gagal memproses file video di server analisis." });
            return;
          }

          videoPart = {
            fileData: {
              fileUri: activeFile.uri,
              mimeType: activeFile.mimeType || mimeType,
            },
          };
        }

        const prompt = `Analisis video ini secara teliti frame demi frame untuk kebutuhan produksi voice over Bahasa Indonesia. ${durationNote}

Tugas Anda:
1. Deteksi seluruh teks/caption di layar (on-screen text/subtitle/judul) dan momen transisi atau pergantian adegan penting.
2. Bagi video menjadi segmen-segmen berurutan (startSec hingga endSec) mengikuti transisi visual yang nyata.
3. Untuk setiap segmen, tulis kalimat 'suggestedVoiceover' dalam Bahasa Indonesia yang alami, enak didengar, menyambung dengan caption/visual di layar, dan memiliki jumlah kata yang PAS dengan durasi segmen (~2.2 kata per detik, misalnya segmen 4 detik berisi ~8-10 kata) agar voice over tepat jatuh di pergantian transisi.
4. Tentukan 'overallTempo' (arahan gaya bicara dalam Bahasa Inggris singkat untuk speechMetadata.style, misalnya 'Upbeat, crisp Indonesian commercial pacing matching rapid visual cuts') dan pilih 1 'recommendedVoice' terbaik dari daftar: Bambang, Yoko, Ucan, Kore, Puck, Charon, Fenrir, Zephyr.`;

        const response = await ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: {
            parts: [videoPart, { text: prompt }],
          },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              "Anda adalah sutradara audio dan penulis naskah voice over profesional. Hasilkan segmentasi waktu yang akurat, deteksi caption layar apa adanya, dan naskah Bahasa Indonesia yang ritmis sesuai tempo potongan video.",
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: {
                  type: Type.STRING,
                  description: "Judul proyek singkat yang merangkum video.",
                },
                summary: {
                  type: Type.STRING,
                  description: "Ringkasan singkat isi visual dan ritme transisi video dalam Bahasa Indonesia.",
                },
                detectedCaptions: {
                  type: Type.ARRAY,
                  description: "Daftar teks atau caption yang muncul pada layar video.",
                  items: { type: Type.STRING },
                },
                overallTempo: {
                  type: Type.STRING,
                  description:
                    "Arahan gaya dan tempo bicara ringkas dalam Bahasa Inggris untuk speechMetadata.style.",
                },
                recommendedVoice: {
                  type: Type.STRING,
                  description:
                    "Salah satu nama pengisi suara: Bambang, Yoko, Ucan, Kore, Puck, Charon, Fenrir, atau Zephyr.",
                },
                segments: {
                  type: Type.ARRAY,
                  description: "Segmen waktu transisi video beserta saran naskah voice over yang pas durasinya.",
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      startSec: { type: Type.NUMBER },
                      endSec: { type: Type.NUMBER },
                      visualCaption: { type: Type.STRING },
                      transitionCue: { type: Type.STRING },
                      suggestedVoiceover: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        });

        const parsed = JSON.parse((response.text ?? "{}").trim());
        const validVoice = ALLOWED_VOICES.has(parsed.recommendedVoice)
          ? parsed.recommendedVoice
          : "Kore";

        res.json({
          title: parsed.title || "Proyek Sinkronisasi Video",
          summary: parsed.summary || "",
          detectedCaptions: Array.isArray(parsed.detectedCaptions) ? parsed.detectedCaptions : [],
          overallTempo: parsed.overallTempo || "Clear, well-paced Indonesian studio narrator",
          recommendedVoice: validVoice,
          segments: Array.isArray(parsed.segments) ? parsed.segments : [],
        });
      } catch (err) {
        const formatted = formatApiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      } finally {
        if (uploadedFileName) {
          ai.files.delete({ name: uploadedFileName }).catch(() => undefined);
        }
      }
    }
  );

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const PORT = 3000;
  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Swara Studio server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
