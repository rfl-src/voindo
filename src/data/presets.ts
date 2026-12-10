import { ScriptTemplate, StylePreset, VoiceProfile } from "../types";

export const VOICE_PROFILES: VoiceProfile[] = [
  {
    id: "Bambang",
    name: "Bambang",
    genderLabel: "Pria · Indonesia",
    timbre: "Matang · Beresonansi · Terukur",
    character:
      "Suara pria dewasa Indonesia yang matang dan beresonansi hangat dengan tempo tenang serta terukur.",
    bestFor: "Presentasi korporat, narasi dokumenter, video profil perusahaan, dan materi instruksional.",
    sampleLine:
      "Suara pria Indonesia paruh baya yang matang dan tenang untuk presentasi korporat maupun narasi cerita.",
  },
  {
    id: "Yoko",
    name: "Yoko",
    genderLabel: "Wanita · Indonesia (Jawa)",
    timbre: "Hangat · Jernih · Ramah",
    character:
      "Suara wanita muda Indonesia bernuansa Jawa yang hangat, jernih, tenang, dan akrab seperti pencerita lokal terpercaya.",
    bestFor: "Iklan, narasi cerita rakyat, buku audio, dokumenter, dan materi e-learning.",
    sampleLine:
      "Suara hangat dan ramah bernuansa Jawa Indonesia untuk iklan maupun narasi cerita.",
  },
  {
    id: "Ucan",
    name: "Ucan",
    genderLabel: "Pria · Indonesia (Jakarta)",
    timbre: "Santai · Akrab · Kasual",
    character:
      "Suara pria muda Indonesia bergaya obrolan Jakarta yang hangat, santai, dan natural.",
    bestFor: "Video media sosial, vlog, Reels/TikTok, dan bercerita kasual.",
    sampleLine:
      "Suara santai gaya Jakarta untuk vlog, konten media sosial, dan cerita kasual.",
  },
  {
    id: "Kore",
    name: "Kore",
    genderLabel: "Wanita",
    timbre: "Hangat · Jernih · Seimbang",
    character: "Artikulasi rapi dengan kehangatan natural yang mudah dipercaya pendengar.",
    bestFor: "Narasi merek, berita, video edukasi, dan layanan informasi.",
    sampleLine: "Suara hangat dan jernih untuk narasi berita maupun konten merek.",
  },
  {
    id: "Puck",
    name: "Puck",
    genderLabel: "Pria",
    timbre: "Cerah · Enerjik · Ekspresif",
    character: "Intonasi lincah dan penuh antusiasme yang langsung menarik perhatian.",
    bestFor: "Iklan produk, pembuka YouTube, podcast santai, dan konten media sosial.",
    sampleLine: "Energi segar dan ekspresif untuk iklan maupun video kreatif.",
  },
  {
    id: "Charon",
    name: "Charon",
    genderLabel: "Pria",
    timbre: "Berat · Berwibawa · Tenang",
    character: "Resonansi rendah yang mantap, menghadirkan bobot sinematik pada setiap kalimat.",
    bestFor: "Dokumenter, trailer film, profil perusahaan, dan narasi serius.",
    sampleLine: "Karakter suara berat yang tenang dan berwibawa untuk dokumenter.",
  },
  {
    id: "Fenrir",
    name: "Fenrir",
    genderLabel: "Pria",
    timbre: "Tegas · Dinamis · Tajam",
    character: "Tempo bertenaga dengan penekanan kata yang kuat dan penuh keyakinan.",
    bestFor: "Promo acara, narasi olahraga, peluncuran teknologi, dan pengumuman cepat.",
    sampleLine: "Tegas dan dinamis untuk promo teknologi maupun narasi berintensitas tinggi.",
  },
  {
    id: "Zephyr",
    name: "Zephyr",
    genderLabel: "Wanita",
    timbre: "Lembut · Tenang · Intim",
    character: "Napas suara halus dengan tempo santai yang menciptakan suasana nyaman.",
    bestFor: "Audiobook, panduan relaksasi, narasi puitis, dan cerita pengantar tidur.",
    sampleLine: "Intonasi lembut dan menenangkan untuk cerita maupun panduan relaksasi.",
  },
];

export const STYLE_PRESETS: StylePreset[] = [
  {
    id: "commercial",
    label: "Iklan Persuasif",
    prompt: "Energetic, warm, persuasive Indonesian commercial voiceover with crisp pacing",
  },
  {
    id: "news",
    label: "Berita & Informasi",
    prompt: "Clear, authoritative, neutral Indonesian news anchor with steady cadence",
  },
  {
    id: "documentary",
    label: "Dokumenter Sinematik",
    prompt: "Thoughtful, deep, measured documentary narrator with dramatic pauses",
  },
  {
    id: "casual",
    label: "Konten Kreator Santai",
    prompt: "Friendly, conversational, approachable Indonesian content creator",
  },
  {
    id: "calm",
    label: "Tenang & Meditatif",
    prompt: "Soft, slow, soothing voice with gentle breathing and calm warmth",
  },
];

export const VOCAL_CUES = [
  { token: "<breath>", label: "Ambil Napas" },
  { token: "<laugh>", label: "Tawa Ringan" },
  { token: "<gasp>", label: "Terkesima" },
  { token: "|mhm|", label: "Respons mhm" },
  { token: "|yeah|", label: "Respons yeah" },
];

export const SCRIPT_TEMPLATES: ScriptTemplate[] = [
  {
    id: "korporat-bambang",
    label: "Presentasi Korporat & Cerita (Bambang)",
    category: "Korporat & Narasi",
    mode: "single",
    recommendedVoice: "Bambang",
    styleDirection: "Calm, deliberate, mature Indonesian corporate and documentary narrator",
    singleScript:
      "Setiap transformasi besar selalu berawal dari langkah yang terencana. Selama lebih dari dua dekade, kami mendampingi mitra industri di seluruh Nusantara membangun infrastruktur yang tangguh, efisien, dan berkelanjutan bagi generasi mendatang.",
  },
  {
    id: "iklan-yoko",
    label: "Iklan & Cerita Hangat (Yoko)",
    category: "Iklan & Bercerita",
    mode: "single",
    recommendedVoice: "Yoko",
    styleDirection: "Warm, clear, friendly Javanese-Indonesian storytelling advertisement",
    singleScript:
      "Dari dapur tradisional di jantung kota Yogyakarta, setiap helai batik dan racikan jamu kami dirawat dengan sepenuh hati. Nikmati kehangatan warisan Nusantara yang hadir lebih dekat untuk keseharian keluarga Anda.",
  },
  {
    id: "vlog-ucan",
    label: "Konten Media Sosial & Vlog (Ucan)",
    category: "Media Sosial & Vlog",
    mode: "single",
    recommendedVoice: "Ucan",
    styleDirection: "Warm, relaxed, conversational young Jakarta Indonesian social media storyteller",
    singleScript:
      "Jujur ya, awalnya gue sempat ragu nyobain spot nongkrong yang lagi ramai di selatan Jakarta ini. Tapi begitu masuk dan nyicipin menu andalannya, ternyata suasananya senyaman itu buat kerja santai sampai sore.",
  },
  {
    id: "iklan-kopi",
    label: "Iklan Kopi Nusantara",
    category: "Iklan Komersial",
    mode: "single",
    recommendedVoice: "Puck",
    styleDirection: "Warm, upbeat, inviting Indonesian commercial voiceover",
    singleScript:
      "Pagi yang produktif selalu dimulai dari aroma yang tepat. Seduh biji arabika pilihan dari dataran tinggi Gayo, dipanggang segar setiap pekan untuk cita rasa karamel yang lembut. Kopi Senja, teman setia di setiap ide besar Anda hari ini.",
  },
  {
    id: "narasi-edukasi",
    label: "Narasi Dokumenter Laut",
    category: "Dokumenter",
    mode: "single",
    recommendedVoice: "Charon",
    styleDirection: "Deep, cinematic, contemplative Indonesian documentary narrator",
    singleScript:
      "Di bawah permukaan laut Banda yang tenang, tersimpan salah satu ekosistem terumbu karang paling beragam di dunia. Setiap arus membawa kehidupan baru, menjaga keseimbangan alam yang telah berlangsung selama jutaan tahun.",
  },
  {
    id: "intro-youtube",
    label: "Pembuka Video Teknologi",
    category: "Video YouTube",
    mode: "single",
    recommendedVoice: "Fenrir",
    styleDirection: "Crisp, fast-paced, enthusiastic tech reviewer in Indonesian",
    singleScript:
      "Selama ini kita mengira kualitas audio studio hanya bisa didapat lewat mikrofon mahal dan ruangan kedap suara. Tapi hari ini, kita akan menguji teknologi pemrosesan suara terbaru yang bisa langsung dijalankan dari meja kerja Anda.",
  },
  {
    id: "podcast-duo",
    label: "Dialog Podcast Kreatif",
    category: "Podcast Dua Suara",
    mode: "dialogue",
    recommendedVoice: "Puck",
    styleDirection: "Natural, conversational Indonesian podcast banter",
    speakerA: {
      name: "Raka",
      voiceName: "Puck",
      style: "Curious, lively podcast host",
    },
    speakerB: {
      name: "Nadia",
      voiceName: "Kore",
      style: "Thoughtful, warm creative director",
    },
    dialogueLines: [
      {
        speaker: "Raka",
        text: "Selamat datang kembali di Ruang Dengar! <breath> Hari ini kita bahas kenapa kekuatan suara sering kali lebih membekas daripada visual.",
      },
      {
        speaker: "Nadia",
        text: "Setuju banget, |yeah| kadang cukup tiga detik intonasi yang tepat, audiens langsung ingat identitas sebuah merek.",
      },
      {
        speaker: "Raka",
        text: "Nah, itu dia! <laugh> Jadi kuncinya bukan cuma naskah yang bagus, tapi cara penyampaiannya juga.",
      },
    ],
  },
  {
    id: "ivr-layanan",
    label: "Pesan Layanan Pelanggan",
    category: "IVR & Sistem",
    mode: "single",
    recommendedVoice: "Kore",
    styleDirection: "Polite, clear, welcoming Indonesian customer service IVR",
    singleScript:
      "Terima kasih telah menghubungi pusat layanan pelanggan Nusantara Digital. Untuk informasi status pesanan, tekan satu. Untuk bantuan teknis akun Anda, tekan dua. Mohon tetap berada di saluran untuk terhubung dengan tim kami.",
  },
];
