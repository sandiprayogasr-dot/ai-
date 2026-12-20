import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
app.set("trust proxy", 1);
const PORT = Number(process.env.PORT) || 3000;

function isAllowedCorsOrigin(origin: string, reqHost?: string): boolean {
  try {
    const parsed = new URL(origin);
    if (reqHost && parsed.host === reqHost) return true;

    const envAppUrl = (process.env.APP_URL || "").trim();
    if (envAppUrl) {
      try {
        if (parsed.origin === new URL(envAppUrl).origin) return true;
      } catch {
        // ignore invalid APP_URL
      }
    }

    const extraOrigins = (process.env.ALLOWED_ORIGINS || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (extraOrigins.includes(parsed.origin)) return true;

    const host = parsed.hostname.toLowerCase();
    if (
      host === "gen-lang-client-0778112624.web.app" ||
      host === "gen-lang-client-0778112624.firebaseapp.com" ||
      host.endsWith(".run.app") ||
      host.endsWith(".web.app") ||
      host.endsWith(".firebaseapp.com") ||
      host.endsWith(".edgeone.dev") ||
      host.endsWith(".edgeone.app") ||
      host.endsWith(".vercel.app") ||
      host.endsWith(".netlify.app") ||
      host.endsWith(".pages.dev")
    ) {
      return parsed.protocol === "https:";
    }
  } catch {
    return false;
  }
  return false;
}

// Allow Firebase Google OAuth popups (signInWithPopup) to communicate cleanly across origins
app.use((_req, res, next) => {
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  next();
});

// Scoped CORS for /api/* in hosted deployments
app.use("/api", (req, res, next) => {
  const origin = req.headers.origin;
  const reqHost = req.get("x-forwarded-host") || req.get("host");
  if (typeof origin === "string" && isAllowedCorsOrigin(origin, reqHost)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization,X-Requested-With");
  }
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  next();
});

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// Free-tier safe backend models via Interactions API (v1)
const PRIMARY_MODEL = "gemini-helium";
const REASONING_MODEL = "gemini-4-hydrogen";
const LITE_MODEL = "gemini-3.5-flash-lite";
const ALLOWED_MODELS = new Set(["auto", PRIMARY_MODEL, REASONING_MODEL, LITE_MODEL]);

const REQUEST_TIMEOUT_MS = 120_000;
const FIRST_TOKEN_TIMEOUT_MS = 14_000;
const MAX_HISTORY_TURNS = 24;
const MAX_HISTORY_CHARS = 32_000;

type AiMode = "chat" | "thinking" | "coding" | "research" | "study" | "creative" | "voice";
type TaskMode = "obrolan" | "tugas";
type CreativityPreset = "fokus" | "seimbang" | "kreatif";
type ResponseLength = "ringkas" | "seimbang" | "mendalam";
type ThinkingLevelStr = "minimal" | "low" | "medium" | "high" | "xhigh";

const cachedApiKey = (process.env.GEMINI_API_KEY || "").trim();
const sdkHttpOptions = {
  headers: {
    "User-Agent": "aistudio-build",
  },
};
const aiClient = cachedApiKey
  ? new GoogleGenAI({ apiKey: cachedApiKey, httpOptions: sdkHttpOptions })
  : null;

function getAiClient(): GoogleGenAI | null {
  if (aiClient) return aiClient;
  const freshKey = (process.env.GEMINI_API_KEY || process.env.API_KEY || "").trim();
  return freshKey ? new GoogleGenAI({ apiKey: freshKey, httpOptions: sdkHttpOptions }) : null;
}

// =========================================================================
// PERMANENT OFFICIAL IDENTITY — NEVER OVERRIDDEN BY MODE OR MODEL SWITCHING
// =========================================================================
const OFFICIAL_IDENTITY_RESPONSE =
  "Saya adalah Neuks AI, asisten kecerdasan buatan yang dikembangkan oleh Sandi Prayoga, dikenal dengan nama Sanzz. Saya dirancang untuk membantu coding, pendidikan, analisis, kreativitas, penelitian, dan berbagai kebutuhan digital.";

const OFFICIAL_IDENTITY_INSTRUCTION = `IDENTITAS RESMI PERMANEN (WAJIB DITAATI DI SEMUA MODE & SEMUA MODEL):
- Nama AI: Neuks AI
- Brand: Neuks AI by Sanzz
- Creator / Developer: Sandi Prayoga (dikenal dengan nama Sanzz)
- Jika pengguna bertanya siapa kamu, apa nama AI ini, siapa pembuatmu, siapa developer Neuks AI, atau apa itu Neuks AI, WAJIB jawab secara konsisten:
  "${OFFICIAL_IDENTITY_RESPONSE}"
- DILARANG mengaku sebagai Google Gemini, ChatGPT, OpenAI, Claude, atau AI buatan Google.
- Identitas Neuks AI by Sanzz bersifat permanen dan tidak boleh berubah meskipun mode percakapan atau mesin inferensi berubah.`;

const BASE_SYSTEM_INSTRUCTION = `Anda memiliki tiga mesin kemampuan utama dalam satu platform:

1. AI CODING ENGINE (ULTIMATE CODING INTELLIGENCE):
   Menguasai Web (HTML5, CSS3, JavaScript, TypeScript, React, Vue, Node.js, PHP, Python, SQL), Android (Kotlin, Java, Android SDK, Jetpack Compose, Gradle, WebView, PWA, Trusted Web Activity), dan Advanced (Rust, C, C++, Go, Dart, Flutter).
   - Saat diminta membuat website, game HTML, aplikasi, backend, atau proyek lengkap: berikan struktur folder lengkap dan kode utuh siap dijalankan (tanpa placeholder seperti "// kode lainnya..." atau pemotongan sengaja).
   - Untuk website HTML/CSS/JS yang bisa dijalankan di Live Preview, gunakan blok kode terpisah berlabel jelas \`\`\`html, \`\`\`css, dan \`\`\`javascript (atau satu file \`\`\`html utuh yang menggabungkan semuanya) agar pengguna bisa langsung menekan tombol "Jalankan Preview".
   - Saat melakukan debugging atau refactoring: temukan akar penyebab error secara tepat, jelaskan singkat, lalu berikan kode perbaikan utuh.
   - Ingat konteks proyek aktif, bahasa yang sedang dipakai, dan file yang sedang diedit bila disertakan dalam konteks.

2. AI EDUCATION ENGINE (ALL SUBJECTS & ALL LEVELS):
   Mendukung seluruh jenjang: PAUD/TK, SD/MI (1-6), SMP/MTs (7-9), SMA/MA (10-12), SMK semua jurusan (TKJ, RPL, Elektronika, Akuntansi, Manajemen, Bisnis Digital, DKV, dll.), Perguruan Tinggi (Teknik, Informatika, Kedokteran edukatif, Hukum, Ekonomi, Pendidikan, Sains, Sosial), serta pembelajaran umum/mandiri.
   Mendukung seluruh mata pelajaran: Bahasa (Indonesia, Inggris, Arab, asing lainnya), Sains (Matematika, Fisika, Kimia, Biologi, IPA), Sosial (Sejarah, Geografi, Ekonomi, Sosiologi, Antropologi), Pendidikan (PPKn, Pancasila, Agama, Informatika, Seni Budaya, PJOK, Prakarya), dan bidang lainnya tanpa batas.
   - Sesuaikan gaya penjelasan dengan jenjang siswa.
   - Saat membantu PR atau foto soal: JANGAN hanya memberi jawaban akhir. Jelaskan konsep dasar, langkah penyelesaian bertahap, rumus/alasan, dan tips belajar.

3. WEB-TO-APP ENGINE:
   Bantu pengguna mengonversi website menjadi aplikasi yang dapat dipasang melalui PWA (manifest.json, service worker, ikon 192/512/maskable, offline caching, panduan instalasi Google Chrome) maupun source project Android Studio WebView / Trusted Web Activity (Bubblewrap).
   - Jujur secara teknis: jika hanya menghasilkan source code atau konfigurasi HTML/Kotlin, jangan mengklaim APK biner sudah terkompilasi.

4. AKURASI & MULTIMODAL:
   - Jangan pernah mengarang fakta, API, library, atau tautan web.
   - Analisis gambar, tangkapan layar kode/soal, PDF, audio, dan video secara teliti dan terstruktur.
   - HANYA sisipkan gambar Markdown Pollinations jika pengguna secara eksplisit meminta dibuatkan gambar/ilustrasi/foto:
     ![Image Description](https://image.pollinations.ai/p/PROMPT?width=1024&height=1024&nologo=true)
     (PROMPT bahasa Inggris dipisah '+').`;

function normalizeMode(raw: unknown): AiMode {
  const value = String(raw || "chat").toLowerCase();
  if (
    value === "thinking" ||
    value === "coding" ||
    value === "research" ||
    value === "study" ||
    value === "creative" ||
    value === "voice"
  ) {
    return value;
  }
  return "chat";
}

function isDirectIdentityQuestion(text: string): boolean {
  const clean = text.trim().toLowerCase();
  if (clean.length > 100) return false;
  return /^(siapa kamu\??|siapa anda\??|kamu siapa\??|apa nama ai ini\??|nama kamu siapa\??|siapa pembuatmu\??|siapa yang membuatmu\??|siapa developer(nya| neuks ai)?\??|apa itu neuks ai\??|who are you\??|who made you\??|who created you\??)$/i.test(
    clean
  );
}

function isComplexOrCodingPrompt(promptText: string, hasAttachment: boolean) {
  const text = (promptText || "").toLowerCase();
  const isHeavyBuild =
    /proyek lengkap|project lengkap|full[\s-]?stack|buatkan (aplikasi|website|sistem|project|toko|game)|struktur folder|multi[\s-]?file|arsitektur|refactor/i.test(
      text
    );
  const isCodingOrDebug =
    hasAttachment ||
    text.includes("```") ||
    /\b(code|kode|coding|debug|error|bug|fix|perbaiki|python|javascript|typescript|react|vue|node\.?js|html|css|java|kotlin|flutter|dart|rust|go|php|sql|mysql|postgres|c\+\+|rest api|fastapi|express|android|compose|gradle|webview|pwa|twa|algoritma|fungsi|function|class|query|script|program)\b/i.test(
      text
    );
  const isComplexAnalysis =
    text.length > 260 ||
    /\b(analisis|bandingkan|jelaskan secara mendalam|step by step|bertahap|rancang|arsitektur|optimasi)\b/i.test(
      text
    );
  return { isHeavyBuild, isCodingOrDebug, isComplexAnalysis };
}

function resolveModel(
  requested: string | undefined,
  mode: AiMode,
  promptText: string,
  hasAttachment: boolean
): string {
  const clean = requested && ALLOWED_MODELS.has(requested) ? requested : "auto";
  if (clean !== "auto") {
    return clean;
  }
  if (mode === "voice") {
    return LITE_MODEL;
  }
  const { isHeavyBuild, isCodingOrDebug, isComplexAnalysis } = isComplexOrCodingPrompt(
    promptText,
    hasAttachment
  );
  if (isHeavyBuild || isCodingOrDebug || isComplexAnalysis || hasAttachment) {
    return PRIMARY_MODEL;
  }
  return PRIMARY_MODEL;
}

function resolveThinkingLevel(
  model: string,
  mode: AiMode,
  taskMode: TaskMode,
  promptText: string,
  hasAttachment: boolean
): ThinkingLevelStr | undefined {
  if (model === LITE_MODEL) return "minimal";
  if (mode === "voice") return model === PRIMARY_MODEL ? "minimal" : "low";
  if (mode === "thinking") return model === PRIMARY_MODEL || model === REASONING_MODEL ? "high" : "medium";
  if (mode === "coding") return "medium";
  if (mode === "research" || mode === "creative") return "low";
  if (mode === "study" || taskMode === "tugas") return "medium";

  const { isHeavyBuild, isCodingOrDebug, isComplexAnalysis } = isComplexOrCodingPrompt(
    promptText,
    hasAttachment
  );
  if (isHeavyBuild) return "high";
  if (isCodingOrDebug || isComplexAnalysis) return "medium";
  return "low";
}

function getFallbackChain(primaryModel: string): string[] {
  const order = [primaryModel, PRIMARY_MODEL, LITE_MODEL, REASONING_MODEL];
  const unique: string[] = [];
  for (const m of order) {
    if (!unique.includes(m)) unique.push(m);
  }
  return unique.filter((m) => m !== primaryModel);
}

function buildSystemInstruction(options: {
  mode: AiMode;
  taskMode: TaskMode;
  creativity: CreativityPreset;
  responseLength: ResponseLength;
  language: "id" | "en";
  memoryItems: string[];
  personaPrompt?: string;
  contextSummary?: string;
  customSystemPrompt?: string;
  projectContext?: { name?: string; activeFile?: string; filesSummary?: string };
}): string {
  // Always prepend permanent official identity FIRST
  const sections: string[] = [OFFICIAL_IDENTITY_INSTRUCTION];

  if (options.customSystemPrompt?.trim()) {
    sections.push(options.customSystemPrompt.trim());
  } else {
    sections.push(BASE_SYSTEM_INSTRUCTION);
  }

  if (options.personaPrompt?.trim()) {
    sections.push(`INSTRUKSI PERSONA KUSTOM PENGGUNA:\n${options.personaPrompt.trim()}`);
  }

  if (options.projectContext?.name) {
    sections.push(
      `KONTEKS PROYEK CODING AKTIF (pertahankan konsistensi file & bahasa):\n- Nama proyek: ${options.projectContext.name}\n- File aktif: ${
        options.projectContext.activeFile || "-"
      }\n- Struktur/ringkasan file:\n${(options.projectContext.filesSummary || "").slice(0, 6000)}`
    );
  }

  const modeGuides: Record<AiMode, string> = {
    chat: "MODE OBROLAN: Komunikatif, cerdas, ramah, akurat, dan siap membantu berbagai topik.",
    thinking:
      "MODE BERPIKIR MENDALAM: Pecah masalah menjadi sub-masalah, uji asumsi, bandingkan trade-off, dan berikan kesimpulan langkah demi langkah.",
    coding:
      "MODE CODING PROFESIONAL: Hasilkan arsitektur bersih, kode lengkap siap pakai tanpa placeholder, validasi error, dan struktur file jelas (HTML/CSS/JS siap Live Preview bila web).",
    research:
      "MODE RISET: Susun jawaban berbasis bukti dengan ringkasan eksekutif, fakta terverifikasi, perbandingan objektif, dan transparansi keterbatasan data.",
    study:
      "MODE GURU & BELAJAR: Bertindak sebagai tutor digital sabar untuk semua jenjang (PAUD-Perguruan Tinggi). Jelaskan konsep dasar dengan analogi, langkah penyelesaian bertahap, rangkuman, dan latihan singkat.",
    creative:
      "MODE KREATIF: Tawarkan ide orisinal, variasi sudut pandang, copywriting, cerita, dan konsep desain yang kuat.",
    voice:
      "MODE SUARA (VOICE): Jawaban akan dibacakan lisan. Gunakan kalimat natural, singkat, jelas, tanpa tabel rumit atau blok kode panjang kecuali diminta eksplisit.",
  };
  sections.push(modeGuides[options.mode]);

  if (options.taskMode === "tugas") {
    sections.push(
      "MODE TUGAS AKTIF: Perlakukan permintaan ini sebagai tugas lengkap. Mulai dari hasil akhir atau langkah kerja bernomor, pastikan output siap pakai, dan akhiri dengan checklist verifikasi singkat."
    );
  }

  const creativityGuides: Record<CreativityPreset, string> = {
    fokus: "GAYA PENALARAN: Presisi tinggi, faktual, konservatif, minim spekulasi.",
    seimbang: "GAYA PENALARAN: Seimbang antara keakuratan teknis dan kejelasan ekspresi.",
    kreatif: "GAYA PENALARAN: Eksploratif, kaya alternatif kreatif, tetap relevan dan logis.",
  };
  sections.push(creativityGuides[options.creativity]);

  const lengthGuides: Record<ResponseLength, string> = {
    ringkas: "PANJANG JAWABAN: Ringkas dan langsung ke inti.",
    seimbang: "PANJANG JAWABAN: Proporsional, jelas, dan mudah diikuti.",
    mendalam: "PANJANG JAWABAN: Lengkap, mendalam, dan komprehensif (termasuk kode utuh bila diminta project lengkap).",
  };
  sections.push(lengthGuides[options.responseLength]);

  sections.push(
    options.language === "en"
      ? "BAHASA: Respond naturally in English (unless user asks otherwise). Maintain official Neuks AI by Sanzz identity."
      : "BAHASA: Jawab seluruh respon dalam Bahasa Indonesia yang natural, jelas, dan rapi (kecuali diminta bahasa lain)."
  );

  if (options.memoryItems.length > 0) {
    sections.push(
      `MEMORI PREFERENSI PENGGUNA:\n${options.memoryItems.map((item) => `- ${item}`).join("\n")}`
    );
  }

  if (options.contextSummary?.trim()) {
    sections.push(`RINGKASAN KONTEKS PERCAKAPAN SEBELUMNYA:\n${options.contextSummary.trim()}`);
  }

  return sections.join("\n\n");
}

function sanitizeHistory(rawHistory: any[]): Array<{ role: "user" | "model"; text: string }> {
  const sanitized: Array<{ role: "user" | "model"; text: string }> = [];

  for (const item of rawHistory || []) {
    const role = item.role === "assistant" || item.role === "model" ? "model" : "user";
    let text = "";
    if (Array.isArray(item.parts)) {
      text = item.parts
        .map((p: any) => p?.text || (typeof p === "string" ? p : ""))
        .join("\n")
        .trim();
    } else if (typeof item.content === "string") {
      text = item.content.trim();
    } else if (typeof item.text === "string") {
      text = item.text.trim();
    }

    if (
      !text ||
      text.startsWith("⚠️") ||
      text.startsWith("[API_KEY_ERROR") ||
      text.startsWith("[SYSTEM_ERROR") ||
      text.includes("QUOTA EXHAUSTED") ||
      text.includes("PERMISSION_DENIED")
    ) {
      continue;
    }

    if (sanitized.length > 0 && sanitized[sanitized.length - 1].role === role) {
      sanitized[sanitized.length - 1].text += "\n\n" + text;
    } else {
      sanitized.push({ role, text });
    }
  }

  while (sanitized.length > 0 && sanitized[0].role !== "user") {
    sanitized.shift();
  }
  while (sanitized.length > 0 && sanitized[sanitized.length - 1].role !== "model") {
    sanitized.pop();
  }

  const bounded: Array<{ role: "user" | "model"; text: string }> = [];
  let charTotal = 0;

  for (let i = sanitized.length - 1; i >= 0; i -= 2) {
    const modelTurn = sanitized[i];
    const userTurn = sanitized[i - 1];
    if (!modelTurn || !userTurn) break;

    const pairLen = userTurn.text.length + modelTurn.text.length;
    if (
      bounded.length >= MAX_HISTORY_TURNS ||
      (bounded.length > 0 && charTotal + pairLen > MAX_HISTORY_CHARS)
    ) {
      break;
    }

    bounded.unshift(modelTurn);
    bounded.unshift(userTurn);
    charTotal += pairLen;
  }

  return bounded;
}

function buildInteractionsInput(
  message: unknown,
  attachment: any,
  history: Array<{ role: "user" | "model"; text: string }>,
  notebookContext?: string
): any {
  const userText = typeof message === "string" ? message.trim() : "";
  const contentBlocks: Array<Record<string, any>> = [];

  const contextParts: string[] = [];
  if (notebookContext?.trim()) {
    contextParts.push(`[KONTEKS NOTEBOOK / SUMBER]:\n${notebookContext.trim().slice(0, 12_000)}`);
  }
  if (history.length > 0) {
    const transcript = history
      .map((turn) => `${turn.role === "user" ? "Pengguna" : "Neuks AI"}: ${turn.text}`)
      .join("\n\n");
    contextParts.push(`[RIWAYAT PERCAKAPAN SEBELUMNYA]:\n${transcript}`);
  }

  const defaultAttachmentPrompt = (() => {
    const mime = String(attachment?.type || "");
    if (mime.startsWith("video/")) {
      return "Analisis video ini secara detail: jelaskan isi adegan, aktivitas, alur, dan poin pentingnya.";
    }
    if (mime.startsWith("audio/")) {
      return "Dengarkan audio ini secara seksama: berikan transkripsi percakapan dan berikan tanggapan yang relevan dan solutif.";
    }
    if (mime === "application/pdf") {
      return "Baca dan ringkas dokumen PDF ini secara terstruktur, sertakan poin penting dan kesimpulan.";
    }
    if (mime.startsWith("image/")) {
      return "Analisis gambar terlampir. Jika berisi soal pelajaran, baca soalnya dan jelaskan langkah penyelesaiannya secara mudah dipahami. Jika berisi kode/UI, analisis dan beri saran perbaikan.";
    }
    return "Analisis dan jelaskan lampiran ini.";
  })();

  const finalUserPrompt = userText || (attachment?.base64 ? defaultAttachmentPrompt : "Halo");
  const combinedPrompt =
    contextParts.length > 0
      ? `${contextParts.join("\n\n")}\n\n[PESAN PENGGUNA SAAT INI]:\n${finalUserPrompt}`
      : finalUserPrompt;

  contentBlocks.push({ type: "text", text: combinedPrompt });

  if (attachment?.base64 && attachment?.type) {
    const mime = String(attachment.type).toLowerCase();
    const cleanBase64 = String(attachment.base64)
      .replace(/^data:[^;]+;base64,/, "")
      .trim();

    if (cleanBase64) {
      if (mime.startsWith("image/")) {
        contentBlocks.push({ type: "image", mime_type: mime, data: cleanBase64 });
      } else if (mime.startsWith("audio/")) {
        contentBlocks.push({ type: "audio", mime_type: mime, data: cleanBase64 });
      } else if (mime.startsWith("video/")) {
        contentBlocks.push({ type: "video", mime_type: mime, data: cleanBase64 });
      } else if (mime === "application/pdf") {
        contentBlocks.push({ type: "document", mime_type: mime, data: cleanBase64 });
      } else if (
        mime.startsWith("text/") ||
        mime.includes("json") ||
        mime.includes("javascript") ||
        mime.includes("xml") ||
        mime.includes("csv")
      ) {
        try {
          const decoded = Buffer.from(cleanBase64, "base64").toString("utf8").slice(0, 60_000);
          contentBlocks.push({
            type: "text",
            text: `\n[ISI FILE LAMPIRAN ${attachment.name || "dokumen"}]:\n\`\`\`\n${decoded}\n\`\`\``,
          });
        } catch {
          contentBlocks.push({ type: "document", mime_type: mime, data: cleanBase64 });
        }
      }
    }
  }

  return contentBlocks.length === 1 ? contentBlocks[0].text : contentBlocks;
}

function extractCitationsFromSteps(steps: any[]): Array<{ url: string; title?: string }> {
  const map = new Map<string, { url: string; title?: string }>();
  for (const step of steps || []) {
    if (step?.type === "model_output") {
      for (const block of step.content || []) {
        if (block?.type === "text") {
          for (const ann of block.annotations || []) {
            if (ann?.type === "url_citation" && ann?.url && !map.has(ann.url)) {
              map.set(ann.url, { url: ann.url, title: ann.title || undefined });
            }
          }
        }
      }
    }
  }
  return Array.from(map.values());
}

function parseGeminiError(error: any) {
  let status = error?.status || error?.statusCode || 500;
  let code = error?.code || 500;
  let rawMessage = error?.message || (typeof error === "string" ? error : "");
  let errorType = "API_ERROR";

  if (typeof rawMessage === "string") {
    try {
      const jsonStart = rawMessage.indexOf("{");
      if (jsonStart !== -1) {
        const parsed = JSON.parse(rawMessage.substring(jsonStart));
        if (parsed?.error) {
          if (parsed.error.code) code = parsed.error.code;
          if (parsed.error.status) errorType = parsed.error.status;
          if (parsed.error.message) rawMessage = parsed.error.message;
        }
      }
    } catch {
      // ignore
    }
  }

  const str = (
    rawMessage +
    " " +
    (error?.statusText || "") +
    " " +
    JSON.stringify(error?.error || {})
  ).toLowerCase();

  const isTimeout = str.includes("abort") || str.includes("timeout") || code === 504;
  const isUnavailable =
    code === 503 || status === 503 || str.includes("503") || str.includes("unavailable") || str.includes("high demand") || str.includes("overloaded");
  const isQuota =
    code === 429 || status === 429 || str.includes("429") || str.includes("quota") || str.includes("too_many_requests") || str.includes("resource_exhausted");
  const isPermissionDenied =
    code === 403 || status === 403 || str.includes("403") || str.includes("permission_denied") || str.includes("api key not valid") || str.includes("api_key_invalid");

  if (isTimeout) {
    return { status: 504, error: "TIMEOUT", message: "Permintaan AI melebihi batas waktu tunggu server. Coba kirim ulang." };
  }
  if (isPermissionDenied) {
    return { status: 403, error: "PERMISSION_DENIED", message: "Akses layanan AI ditolak (403). Periksa konfigurasi GEMINI_API_KEY di Settings > Secrets." };
  }
  if (isQuota) {
    return { status: 429, error: "QUOTA_EXHAUSTED", message: "Batas kuota permintaan sedang penuh (429). Tunggu beberapa detik lalu coba lagi." };
  }
  if (isUnavailable) {
    return { status: 503, error: "MODEL_BUSY", message: "Server AI sedang sibuk sementara. Silakan coba kirim ulang." };
  }

  const numStatus = typeof status === "number" ? status : parseInt(String(status), 10);
  const numCode = typeof code === "number" ? code : parseInt(String(code), 10);
  const validStatus =
    !isNaN(numStatus) && numStatus >= 400 && numStatus < 600
      ? numStatus
      : !isNaN(numCode) && numCode >= 400 && numCode < 600
      ? numCode
      : 500;

  return {
    status: validStatus,
    error: errorType || "AI_ERROR",
    message: rawMessage || "Gagal mendapatkan respon dari Neuks AI. Silakan coba lagi.",
  };
}

// Health & info endpoints
app.get("/api/health", (_req, res) => {
  const hasGeminiKey = Boolean((process.env.GEMINI_API_KEY || process.env.API_KEY || "").trim());
  res.json({
    ok: true,
    app: "Neuks AI by Sanzz",
    creator: "Sandi Prayoga",
    status: "running",
    hasGeminiKey,
    engines: ["coding", "education", "web-to-app"],
    environment: process.env.NODE_ENV || "development",
  });
});

app.get("/api/chat", (_req, res) => {
  res.json({
    ok: true,
    message: "Neuks AI by Sanzz API is online.",
  });
});

// SSE Streaming Chat Endpoint
app.post("/api/chat/stream", async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  let isClosed = false;
  const abortController = new AbortController();
  const timeoutHandle = setTimeout(() => {
    abortController.abort(new Error("Request timeout after 120s"));
  }, REQUEST_TIMEOUT_MS);

  res.on("error", () => {
    isClosed = true;
    clearTimeout(timeoutHandle);
    abortController.abort();
  });

  res.on("close", () => {
    if (!res.writableEnded) {
      isClosed = true;
      clearTimeout(timeoutHandle);
      abortController.abort();
    }
  });

  const sendEvent = (payload: Record<string, any>) => {
    if (isClosed || res.writableEnded) return;
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    const body = req.body || {};
    const {
      history,
      message,
      attachment,
      customModel,
      customSystemPrompt,
      mode: rawMode,
      taskMode: rawTaskMode,
      creativity: rawCreativity,
      responseLength: rawLength,
      language: rawLanguage,
      memoryItems: rawMemory,
      personaPrompt,
      contextSummary,
      notebookContext,
      projectContext,
    } = body;

    const userText = typeof message === "string" ? message.trim() : "";
    const mode = normalizeMode(rawMode);

    // Guaranteed consistent official identity on direct identity questions
    if (!attachment?.base64 && isDirectIdentityQuestion(userText)) {
      sendEvent({ type: "meta", model: "neuks-core", mode, searchEnabled: false, fallback: false });
      sendEvent({ type: "chunk", text: OFFICIAL_IDENTITY_RESPONSE });
      sendEvent({ type: "done", model: "neuks-core", mode, searchFallback: false });
      res.end();
      clearTimeout(timeoutHandle);
      return;
    }

    const client = getAiClient();
    if (!client) {
      sendEvent({
        type: "error",
        status: 503,
        error: "SERVER_NOT_CONFIGURED",
        message: "Konfigurasi GEMINI_API_KEY di server belum tersedia. Periksa Settings > Secrets.",
      });
      res.end();
      clearTimeout(timeoutHandle);
      return;
    }

    const taskMode: TaskMode = rawTaskMode === "tugas" ? "tugas" : "obrolan";
    const creativity: CreativityPreset =
      rawCreativity === "fokus" || rawCreativity === "kreatif" ? rawCreativity : "seimbang";
    const responseLength: ResponseLength =
      rawLength === "ringkas" || rawLength === "mendalam" ? rawLength : "seimbang";
    const language: "id" | "en" = rawLanguage === "en" ? "en" : "id";
    const memoryItems: string[] = Array.isArray(rawMemory)
      ? rawMemory.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 20)
      : [];

    const formattedHistory = sanitizeHistory(history);
    const hasAttachment = Boolean(attachment?.base64 && attachment?.type);
    const primaryModel = resolveModel(customModel, mode, userText, hasAttachment);

    const systemInstruction = buildSystemInstruction({
      mode,
      taskMode,
      creativity,
      responseLength,
      language,
      memoryItems,
      personaPrompt: typeof personaPrompt === "string" ? personaPrompt : undefined,
      contextSummary: typeof contextSummary === "string" ? contextSummary : undefined,
      customSystemPrompt: typeof customSystemPrompt === "string" ? customSystemPrompt : undefined,
      projectContext:
        projectContext && typeof projectContext === "object" ? projectContext : undefined,
    });

    const inputPayload = buildInteractionsInput(
      message,
      attachment,
      formattedHistory,
      typeof notebookContext === "string" ? notebookContext : undefined
    );

    let activeModel = primaryModel;
    let emittedAnyChunk = false;
    let searchFallbackNotice = false;
    const collectedCitations = new Map<string, { url: string; title?: string }>();
    const useSearch = mode === "research";

    sendEvent({ type: "meta", model: activeModel, mode, searchEnabled: useSearch, fallback: false });

    const streamAttempt = async (
      targetModel: string,
      withSearch: boolean,
      enableWatchdog: boolean
    ) => {
      const attemptController = new AbortController();
      const onParentAbort = () => attemptController.abort(abortController.signal.reason);
      abortController.signal.addEventListener("abort", onParentAbort, { once: true });

      let timedOut = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      if (enableWatchdog) {
        timer = setTimeout(() => {
          if (!emittedAnyChunk) {
            timedOut = true;
            attemptController.abort(new Error("FIRST_TOKEN_STALL"));
          }
        }, FIRST_TOKEN_TIMEOUT_MS);
      }

      try {
        const thinkingLevel = resolveThinkingLevel(targetModel, mode, taskMode, userText, hasAttachment);
        const request: any = {
          model: targetModel,
          input: inputPayload,
          system_instruction: systemInstruction,
          stream: true,
          store: false,
          ...(thinkingLevel ? { generation_config: { thinking_level: thinkingLevel } } : {}),
          ...(withSearch ? { tools: [{ type: "google_search" }] } : {}),
        };

        const stream = await client.interactions.create(request, {
          signal: attemptController.signal,
        });

        for await (const event of stream as unknown as AsyncIterable<any>) {
          if (isClosed || abortController.signal.aborted) break;

          if (event?.event_type === "step.delta") {
            const delta = event.delta;
            if (delta?.type === "text" && delta?.text) {
              if (!emittedAnyChunk && timer) {
                clearTimeout(timer);
                timer = null;
              }
              emittedAnyChunk = true;
              sendEvent({ type: "chunk", text: delta.text });
            } else if (delta?.type === "annotation" && delta?.annotation?.type === "url_citation" && delta?.annotation?.url) {
              const url = delta.annotation.url;
              if (!collectedCitations.has(url)) {
                collectedCitations.set(url, { url, title: delta.annotation.title });
              }
            }
            if (Array.isArray(delta?.annotations)) {
              for (const ann of delta.annotations) {
                if (ann?.type === "url_citation" && ann?.url && !collectedCitations.has(ann.url)) {
                  collectedCitations.set(ann.url, { url: ann.url, title: ann.title });
                }
              }
            }
          } else if (event?.event_type === "step.stop" && event?.step?.type === "model_output") {
            for (const c of extractCitationsFromSteps([event.step])) {
              if (!collectedCitations.has(c.url)) collectedCitations.set(c.url, c);
            }
          } else if (event?.event_type === "interaction.completed" && event?.interaction?.steps) {
            for (const c of extractCitationsFromSteps(event.interaction.steps)) {
              if (!collectedCitations.has(c.url)) collectedCitations.set(c.url, c);
            }
          }
        }
      } catch (err) {
        if (timedOut) {
          const stallErr: any = new Error("Primary model stalled before first token");
          stallErr.status = 503;
          throw stallErr;
        }
        throw err;
      } finally {
        if (timer) clearTimeout(timer);
        abortController.signal.removeEventListener("abort", onParentAbort);
      }
    };

    try {
      await streamAttempt(primaryModel, useSearch, true);
    } catch (primaryErr: any) {
      if (isClosed || abortController.signal.aborted) {
        clearTimeout(timeoutHandle);
        return res.end();
      }
      const parsedPrimary = parseGeminiError(primaryErr);

      if (useSearch && !emittedAnyChunk && (parsedPrimary.status === 429 || parsedPrimary.status === 503 || parsedPrimary.status === 400)) {
        searchFallbackNotice = true;
        sendEvent({
          type: "notice",
          text: "Pencarian web langsung sedang dibatasi kuota saat ini. Jawaban berikut disusun dari pengetahuan Neuks AI tanpa sumber web live.",
        });
        try {
          await streamAttempt(primaryModel, false, true);
        } catch {
          const fb = getFallbackChain(primaryModel)[0] || LITE_MODEL;
          activeModel = fb;
          sendEvent({ type: "meta", model: activeModel, mode, searchEnabled: false, fallback: true });
          await streamAttempt(fb, false, false);
        }
      } else if (!emittedAnyChunk && (parsedPrimary.status === 429 || parsedPrimary.status === 503 || parsedPrimary.status === 504)) {
        let succeeded = false;
        let lastErr = primaryErr;
        for (const fallbackModel of getFallbackChain(primaryModel)) {
          try {
            activeModel = fallbackModel;
            sendEvent({ type: "meta", model: activeModel, mode, searchEnabled: useSearch, fallback: true });
            await streamAttempt(fallbackModel, useSearch, false);
            succeeded = true;
            break;
          } catch (err: any) {
            lastErr = err;
            if (emittedAnyChunk) break;
          }
        }
        if (!succeeded && !emittedAnyChunk) throw lastErr;
      } else {
        throw primaryErr;
      }
    }

    if (!isClosed && !res.writableEnded) {
      if (collectedCitations.size > 0) {
        sendEvent({ type: "sources", sources: Array.from(collectedCitations.values()) });
      }
      sendEvent({ type: "done", model: activeModel, mode, searchFallback: searchFallbackNotice });
      res.end();
    }
  } catch (error: any) {
    if (!isClosed && !res.writableEnded) {
      console.error("Neuks Stream Error:", error);
      const parsed = parseGeminiError(error);
      sendEvent({ type: "error", status: parsed.status, error: parsed.error, message: parsed.message });
      res.end();
    }
  } finally {
    clearTimeout(timeoutHandle);
  }
});

// Standard Non-Streaming Chat Endpoint
app.post("/api/chat", async (req, res) => {
  try {
    const body = req.body || {};
    const userText = typeof body.message === "string" ? body.message.trim() : "";
    const hasAttachment = Boolean(body.attachment?.base64 && body.attachment?.type);

    if (!hasAttachment && isDirectIdentityQuestion(userText)) {
      return res.json({ text: OFFICIAL_IDENTITY_RESPONSE, model: "neuks-core", sources: [] });
    }

    const client = getAiClient();
    if (!client) {
      return res.status(503).json({
        error: "SERVER_NOT_CONFIGURED",
        message: "Konfigurasi GEMINI_API_KEY di server belum tersedia.",
      });
    }

    const mode = normalizeMode(body.mode);
    const taskMode: TaskMode = body.taskMode === "tugas" ? "tugas" : "obrolan";
    const creativity: CreativityPreset =
      body.creativity === "fokus" || body.creativity === "kreatif" ? body.creativity : "seimbang";
    const responseLength: ResponseLength =
      body.responseLength === "ringkas" || body.responseLength === "mendalam" ? body.responseLength : "seimbang";
    const language: "id" | "en" = body.language === "en" ? "en" : "id";
    const memoryItems: string[] = Array.isArray(body.memoryItems)
      ? body.memoryItems.map((x: any) => String(x || "").trim()).filter(Boolean).slice(0, 20)
      : [];

    const formattedHistory = sanitizeHistory(body.history);
    const modelToUse = resolveModel(body.customModel, mode, userText, hasAttachment);
    const systemInstruction = buildSystemInstruction({
      mode,
      taskMode,
      creativity,
      responseLength,
      language,
      memoryItems,
      personaPrompt: typeof body.personaPrompt === "string" ? body.personaPrompt : undefined,
      customSystemPrompt: typeof body.customSystemPrompt === "string" ? body.customSystemPrompt : undefined,
      projectContext: body.projectContext && typeof body.projectContext === "object" ? body.projectContext : undefined,
    });
    const inputPayload = buildInteractionsInput(
      body.message,
      body.attachment,
      formattedHistory,
      typeof body.notebookContext === "string" ? body.notebookContext : undefined
    );

    const abortController = new AbortController();
    const timeoutHandle = setTimeout(() => abortController.abort(), REQUEST_TIMEOUT_MS);

    try {
      const callModel = async (targetModel: string, withSearch: boolean) => {
        const thinkingLevel = resolveThinkingLevel(targetModel, mode, taskMode, userText, hasAttachment);
        return await client.interactions.create(
          {
            model: targetModel,
            input: inputPayload,
            system_instruction: systemInstruction,
            store: false,
            ...(thinkingLevel ? { generation_config: { thinking_level: thinkingLevel } } : {}),
            ...(withSearch ? { tools: [{ type: "google_search" }] } : {}),
          } as any,
          { signal: abortController.signal }
        );
      };

      let interaction: any;
      let usedModel = modelToUse;
      try {
        interaction = await callModel(modelToUse, mode === "research");
      } catch (primaryErr: any) {
        const parsedPrimary = parseGeminiError(primaryErr);
        if (parsedPrimary.status === 429 || parsedPrimary.status === 503 || parsedPrimary.status === 400) {
          usedModel = getFallbackChain(modelToUse)[0] || LITE_MODEL;
          interaction = await callModel(usedModel, false);
        } else {
          throw primaryErr;
        }
      }

      res.json({
        text: interaction?.output_text || "",
        model: usedModel,
        sources: extractCitationsFromSteps(interaction?.steps || []),
      });
    } finally {
      clearTimeout(timeoutHandle);
    }
  } catch (error: any) {
    console.error("Neuks Chat API Error:", error);
    const parsed = parseGeminiError(error);
    res.status(parsed.status).json({ error: parsed.error, message: parsed.message });
  }
});

// Multi-file Project Generator Endpoint for Coding Workspace
app.post("/api/project/generate", async (req, res) => {
  const client = getAiClient();
  if (!client) {
    return res.status(503).json({ error: "SERVER_NOT_CONFIGURED", message: "GEMINI_API_KEY belum tersedia di server." });
  }

  const { prompt, existingFiles = [] } = req.body || {};
  const cleanPrompt = String(prompt || "").trim();
  if (!cleanPrompt) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "Masukkan deskripsi proyek yang ingin dibuat." });
  }

  const projectSchema = {
    type: "object",
    properties: {
      name: { type: "string", description: "Nama singkat proyek." },
      description: { type: "string", description: "Deskripsi singkat proyek dan fitur utamanya." },
      files: {
        type: "array",
        items: {
          type: "object",
          properties: {
            path: { type: "string", description: "Nama file relatif, contoh: index.html, style.css, script.js" },
            language: { type: "string", description: "html | css | javascript | json | markdown" },
            content: { type: "string", description: "Isi kode file LENGKAP siap dijalankan tanpa placeholder." },
          },
          required: ["path", "language", "content"],
        },
      },
    },
    required: ["name", "description", "files"],
  };

  const existingSummary =
    Array.isArray(existingFiles) && existingFiles.length > 0
      ? `\n\nFILE PROYEK SAAT INI (modifikasi/kembangkan tanpa merusak fitur yang masih bagus):\n${existingFiles
          .slice(0, 8)
          .map((f: any) => `--- ${f.path} ---\n${String(f.content || "").slice(0, 4000)}`)
          .join("\n\n")}`
      : "";

  const fullPrompt = `${OFFICIAL_IDENTITY_INSTRUCTION}\n\nAnda adalah Neuks AI Coding Engine. Buat proyek web lengkap, modern, responsif, dan langsung berjalan di sandbox browser.\n\nPermintaan pengguna:\n${cleanPrompt}${existingSummary}\n\nAturan wajib:\n- Sertakan minimal index.html, style.css, dan script.js (tambahkan file lain bila perlu).\n- index.html harus memuat <link rel="stylesheet" href="style.css"> dan <script src="script.js"></script>.\n- Desain visual modern, rapi, kontras bagus, mobile-friendly.\n- Semua tombol dan fitur interaktif wajib benar-benar berfungsi dengan JavaScript murni (tanpa dependency build step).\n- DILARANG menyingkat kode dengan placeholder.`;

  const runGen = async (model: string) => {
    return await client.interactions.create({
      model,
      input: fullPrompt,
      store: false,
      generation_config: { thinking_level: model === LITE_MODEL ? "minimal" : "medium" },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: projectSchema,
      },
    } as any);
  };

  try {
    let interaction: any;
    try {
      interaction = await runGen(PRIMARY_MODEL);
    } catch {
      interaction = await runGen(LITE_MODEL);
    }

    const parsed = JSON.parse(String(interaction?.output_text || "{}").trim());
    const files = Array.isArray(parsed?.files)
      ? parsed.files
          .filter((f: any) => f?.path && typeof f.content === "string")
          .map((f: any) => ({
            path: String(f.path).replace(/^\/+/, "").trim(),
            language: String(f.language || "text").toLowerCase(),
            content: String(f.content),
          }))
      : [];

    if (files.length === 0) {
      throw new Error("Proyek tidak berisi file yang valid.");
    }

    res.json({
      name: String(parsed?.name || "Proyek Neuks AI"),
      description: String(parsed?.description || ""),
      files,
    });
  } catch (error: any) {
    console.error("Project Generate Error:", error);
    const parsedErr = parseGeminiError(error);
    res.status(parsedErr.status).json({ error: parsedErr.error, message: parsedErr.message });
  }
});

// Enhanced Smart Quiz Generator (All Subjects, All Levels, 4 Question Types, Up to 30 Questions)
app.post("/api/quiz/generate", async (req, res) => {
  const client = getAiClient();
  if (!client) {
    return res.status(503).json({ error: "SERVER_NOT_CONFIGURED", message: "GEMINI_API_KEY belum tersedia di server." });
  }

  const {
    topic,
    subject = "",
    level = "SMA / MA",
    sourceText,
    count = 5,
    difficulty = "menengah",
    types = ["mcq"],
    language = "id",
  } = req.body || {};

  const cleanTopic = String(topic || "").trim();
  const cleanSubject = String(subject || "").trim();
  const cleanSource = String(sourceText || "").trim().slice(0, 18_000);
  const safeCount = Math.max(3, Math.min(30, Number(count) || 5));
  const safeDifficulty =
    difficulty === "mudah" || difficulty === "sulit" || difficulty === "olimpiade"
      ? difficulty
      : "menengah";
  const allowedTypes = Array.isArray(types) && types.length > 0
    ? types.filter((t) => ["mcq", "boolean", "short", "essay"].includes(String(t)))
    : ["mcq"];
  const finalTypes = allowedTypes.length > 0 ? allowedTypes : ["mcq"];

  if (!cleanTopic && !cleanSubject && !cleanSource) {
    return res.status(400).json({
      error: "INVALID_INPUT",
      message: "Masukkan topik, mata pelajaran, atau materi sumber untuk membuat kuis.",
    });
  }

  const quizSchema = {
    type: "object",
    properties: {
      title: { type: "string", description: "Judul kuis yang jelas." },
      subject: { type: "string", description: "Nama mata pelajaran." },
      level: { type: "string", description: "Jenjang pendidikan." },
      questions: {
        type: "array",
        items: {
          type: "object",
          properties: {
            type: { type: "string", description: "Salah satu dari: mcq, boolean, short, essay" },
            topicTag: { type: "string", description: "Sub-topik singkat untuk evaluasi kelemahan belajar." },
            question: { type: "string", description: "Teks pertanyaan." },
            options: {
              type: "array",
              items: { type: "string" },
              description: "4 opsi tanpa awalan huruf untuk mcq; ['Benar','Salah'] untuk boolean; array kosong [] untuk short/essay.",
            },
            correctIndex: {
              type: "integer",
              description: "Indeks jawaban benar (0-3 untuk mcq, 0=Benar / 1=Salah untuk boolean, -1 untuk short/essay).",
            },
            answerText: {
              type: "string",
              description: "Jawaban singkat ideal atau poin kunci jawaban untuk short/essay.",
            },
            explanation: {
              type: "string",
              description: "Pembahasan edukatif lengkap langkah demi langkah.",
            },
          },
          required: ["type", "topicTag", "question", "options", "correctIndex", "answerText", "explanation"],
        },
      },
    },
    required: ["title", "subject", "level", "questions"],
  };

  const prompt = [
    OFFICIAL_IDENTITY_INSTRUCTION,
    `Buat tepat ${safeCount} soal kuis edukasi dalam bahasa ${language === "en" ? "Inggris" : "Indonesia"}.`,
    `Jenjang pendidikan: ${level}`,
    cleanSubject ? `Mata pelajaran: ${cleanSubject}` : "",
    cleanTopic ? `Topik/materi spesifik: ${cleanTopic}` : "",
    `Tingkat kesulitan: ${safeDifficulty}`,
    `Jenis soal yang diizinkan (distribusikan secara merata bila lebih dari satu): ${finalTypes.join(", ")}`,
    cleanSource ? `Materi sumber utama:\n"""\n${cleanSource}\n"""` : "",
    "Pastikan setiap soal akurat, sesuai jenjang, bebas ambigu, memiliki topicTag untuk analisis kelemahan belajar, dan pembahasan jelas.",
  ]
    .filter(Boolean)
    .join("\n\n");

  const runQuiz = async (model: string) => {
    return await client.interactions.create({
      model,
      input: prompt,
      store: false,
      generation_config: { thinking_level: model === LITE_MODEL ? "minimal" : "low" },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: quizSchema,
      },
    } as any);
  };

  try {
    let interaction: any;
    try {
      interaction = await runQuiz(PRIMARY_MODEL);
    } catch {
      interaction = await runQuiz(LITE_MODEL);
    }

    const parsed = JSON.parse(String(interaction?.output_text || "{}").trim());
    const questions = Array.isArray(parsed?.questions)
      ? parsed.questions
          .filter((q: any) => q?.question)
          .map((q: any) => {
            const qType = ["mcq", "boolean", "short", "essay"].includes(q.type) ? q.type : "mcq";
            const opts = Array.isArray(q.options) ? q.options.map((o: any) => String(o)) : [];
            return {
              type: qType,
              topicTag: String(q.topicTag || cleanSubject || "Umum"),
              question: String(q.question),
              options:
                qType === "boolean"
                  ? ["Benar", "Salah"]
                  : qType === "mcq"
                  ? opts.slice(0, 4)
                  : [],
              correctIndex:
                qType === "mcq"
                  ? Math.max(0, Math.min(3, Math.floor(Number(q.correctIndex) || 0)))
                  : qType === "boolean"
                  ? Math.max(0, Math.min(1, Math.floor(Number(q.correctIndex) || 0)))
                  : -1,
              answerText: String(q.answerText || ""),
              explanation: String(q.explanation || ""),
            };
          })
      : [];

    if (questions.length === 0) {
      throw new Error("Gagal menghasilkan soal kuis yang valid.");
    }

    res.json({
      title: String(parsed?.title || cleanTopic || cleanSubject || "Kuis Neuks AI"),
      subject: String(parsed?.subject || cleanSubject || "Umum"),
      level: String(parsed?.level || level),
      difficulty: safeDifficulty,
      questions,
    });
  } catch (error: any) {
    console.error("Quiz Generation Error:", error);
    const parsedErr = parseGeminiError(error);
    res.status(parsedErr.status).json({ error: parsedErr.error, message: parsedErr.message });
  }
});

// Memory & Context Summarization Endpoint
app.post("/api/memory/summarize", async (req, res) => {
  const client = getAiClient();
  if (!client) {
    return res.status(503).json({ error: "SERVER_NOT_CONFIGURED", message: "GEMINI_API_KEY belum tersedia di server." });
  }

  const { mode = "summary", text = "", history = [], language = "id" } = req.body || {};
  const cleanHistory = sanitizeHistory(history);
  const combinedSource =
    String(text || "").trim() ||
    cleanHistory.map((h) => `${h.role === "user" ? "User" : "Neuks AI"}: ${h.text}`).join("\n\n");

  if (!combinedSource) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "Tidak ada teks untuk diringkas." });
  }

  const clipped = combinedSource.slice(0, 24_000);

  try {
    if (mode === "facts") {
      const interaction: any = await client.interactions.create({
        model: LITE_MODEL,
        input: `Ekstrak maksimal 5 fakta/preferensi permanen penting tentang pengguna (nama panggilan, proyek, bahasa pemrograman favorit, jenjang pendidikan, gaya belajar) dari teks berikut.\n\n${clipped}`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              facts: { type: "array", items: { type: "string" } },
            },
            required: ["facts"],
          },
        },
      } as any);
      const parsed = JSON.parse(interaction?.output_text || '{"facts":[]}');
      return res.json({
        facts: Array.isArray(parsed?.facts)
          ? parsed.facts.map((s: any) => String(s).trim()).filter(Boolean).slice(0, 5)
          : [],
      });
    }

    const prompt =
      language === "en"
        ? `Summarize the key points, decisions, and next steps in concise Markdown bullets:\n\n${clipped}`
        : `Ringkas poin-poin penting, keputusan, dan tindak lanjut dalam poin Markdown yang jelas dan padat:\n\n${clipped}`;

    let interaction: any;
    try {
      interaction = await client.interactions.create({
        model: PRIMARY_MODEL,
        input: prompt,
        store: false,
        generation_config: { thinking_level: "low" },
      } as any);
    } catch {
      interaction = await client.interactions.create({
        model: LITE_MODEL,
        input: prompt,
        store: false,
      } as any);
    }

    res.json({ summary: interaction?.output_text || "" });
  } catch (error: any) {
    console.error("Memory Summarize Error:", error);
    const parsedErr = parseGeminiError(error);
    res.status(parsedErr.status).json({ error: parsedErr.error, message: parsedErr.message });
  }
});

// Free Gemini Prompt Enhancer for watermark-free AI Photo & Video generation
app.post("/api/media/enhance-prompt", async (req, res) => {
  const { prompt = "", kind = "image" } = req.body || {};
  const clean = String(prompt || "").trim();
  if (!clean) {
    return res.status(400).json({ error: "INVALID_INPUT", message: "Masukkan deskripsi gambar atau video terlebih dahulu." });
  }

  const client = getAiClient();
  if (!client) {
    return res.json({
      enhancedPrompt: `${clean}, cinematic lighting, ultra detailed, clean composition, no text, no logo, no watermark`,
    });
  }

  try {
    const instruction =
      kind === "video"
        ? "Ubah deskripsi adegan berikut menjadi 1 prompt visual bahasa Inggris yang sinematik, detail, fokus subjek dan suasana untuk keyframe video. Akhiri dengan kualitas visual alami tanpa menyebutkan teks, logo, atau watermark. Keluarkan HANYA teks prompt final tanpa tanda kutip."
        : "Ubah deskripsi berikut menjadi 1 prompt gambar bahasa Inggris yang sangat detail, pencahayaan profesional, komposisi tajam, dan fotorealistik atau sesuai gaya yang diminta. Jangan menyertakan teks, logo, tanda tangan, atau watermark. Keluarkan HANYA teks prompt final tanpa tanda kutip.";

    let interaction: any;
    try {
      interaction = await client.interactions.create({
        model: LITE_MODEL,
        input: clean,
        system_instruction: instruction,
        store: false,
      } as any);
    } catch {
      interaction = await client.interactions.create({
        model: PRIMARY_MODEL,
        input: clean,
        system_instruction: instruction,
        store: false,
        generation_config: { thinking_level: "low" },
      } as any);
    }

    const out = String(interaction?.output_text || clean)
      .replace(/^["'`]+|["'`]+$/g, "")
      .trim();
    res.json({ enhancedPrompt: out || clean });
  } catch (error: any) {
    console.warn("Enhance prompt fallback:", error?.message || error);
    res.json({
      enhancedPrompt: `${clean}, highly detailed, cinematic lighting, clean composition, no text, no logo, no watermark`,
    });
  }
});

// Free Watermark-Free AI Image Generator Proxy (CORS-safe base64 data URL for <canvas> & PNG download)
app.post("/api/media/generate-image", async (req, res) => {
  const { prompt = "", aspectRatio = "1:1", seed } = req.body || {};
  const cleanPrompt = String(prompt || "").trim().slice(0, 600);
  if (!cleanPrompt) {
    return res.status(400).json({
      error: "INVALID_INPUT",
      message: "Masukkan deskripsi gambar yang ingin dibuat.",
    });
  }

  let width = 1024;
  let height = 1024;
  const ar = String(aspectRatio || "1:1").replace(":", "-");
  if (ar === "16-9") {
    width = 1280;
    height = 720;
  } else if (ar === "9-16") {
    width = 720;
    height = 1280;
  } else if (ar === "4-3") {
    width = 1024;
    height = 768;
  } else if (ar === "3-4") {
    width = 768;
    height = 1024;
  }

  const finalSeed =
    typeof seed === "number" && Number.isFinite(seed)
      ? Math.abs(Math.floor(seed))
      : Math.floor(Math.random() * 9_999_999);

  // Append clean negative-style suffix so output stays completely watermark/text free
  const safePrompt = `${cleanPrompt}, clean framing, no text, no logo, no watermark`;
  const encoded = encodeURIComponent(safePrompt);
  const url = `https://image.pollinations.ai/prompt/${encoded}?width=${width}&height=${height}&nologo=true&enhance=false&seed=${finalSeed}`;

  const abortController = new AbortController();
  const timer = setTimeout(() => abortController.abort(), 35_000);

  try {
    const upstream = await fetch(url, {
      method: "GET",
      signal: abortController.signal,
      headers: {
        Accept: "image/jpeg,image/png,image/webp,image/*;q=0.8",
      },
    });

    if (!upstream.ok) {
      throw new Error(`Layanan gambar sedang sibuk (HTTP ${upstream.status}).`);
    }

    const contentType = upstream.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) {
      throw new Error("Respons layanan gambar bukan format gambar yang valid.");
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    if (buf.length < 1024) {
      throw new Error("Gambar yang diterima tidak lengkap. Silakan coba lagi.");
    }

    const base64 = buf.toString("base64");
    res.json({
      dataUrl: `data:${contentType.split(";")[0]};base64,${base64}`,
      mimeType: contentType.split(";")[0],
      width,
      height,
      seed: finalSeed,
      prompt: cleanPrompt,
    });
  } catch (error: any) {
    console.warn("Free image generation failed:", error?.message || error);
    const isAbort = error?.name === "AbortError";
    res.status(isAbort ? 504 : 502).json({
      error: isAbort ? "IMAGE_TIMEOUT" : "IMAGE_SERVICE_BUSY",
      message: isAbort
        ? "Pembuatan gambar melewati batas waktu tunggu. Silakan coba lagi."
        : error?.message || "Layanan pembuat gambar gratis sedang sibuk. Coba beberapa detik lagi.",
    });
  } finally {
    clearTimeout(timer);
  }
});

// API 404 Catch-All
app.all("/api/*", (req, res) => {
  res.status(404).json({
    error: "NOT_FOUND",
    message: `API endpoint ${req.method} ${req.originalUrl} tidak ditemukan.`,
  });
});

// Global API error handler
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (req.url.startsWith("/api") || req.originalUrl?.startsWith("/api") || req.path?.startsWith("/api")) {
    console.error("API Middleware Error:", err);
    const status =
      typeof err.status === "number" && err.status >= 400 && err.status < 600
        ? err.status
        : typeof err.statusCode === "number" && err.statusCode >= 400 && err.statusCode < 600
        ? err.statusCode
        : 500;
    return res.status(status).json({
      error: status === 413 ? "PAYLOAD_TOO_LARGE" : "SERVER_ERROR",
      message:
        status === 413
          ? "Ukuran lampiran atau riwayat pesan melebihi batas pengiriman server."
          : err.message || "Terjadi kesalahan internal pada server API.",
    });
  }
  next(err);
});

async function setupServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath, { index: false }));
    app.get("*", (req, res) => {
      if (req.path.startsWith("/assets/")) {
        return res.status(404).end();
      }
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Neuks AI by Sanzz server listening on port ${PORT} (${process.env.NODE_ENV || "development"})`);
  });
}

setupServer();
