// Yapay zekâ sağlayıcıları. Kullanıcı .env dosyasına hangi anahtarı koyarsa
// o sağlayıcı kullanılır. AI_PROVIDER ile açıkça da seçilebilir.

import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { GoogleGenAI } from "@google/genai";
import { spawn, spawnSync } from "node:child_process";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

// Model adları değişebilir; .env'den her zaman ezilebilir.
const DEFAULT_MODELS = {
  anthropic: "claude-opus-5-6",
  openai: "gpt-4.1-mini",
  gemini: "gemini-2.5-flash",
  // Boş bırakılırsa Claude Code kendi varsayılanını ("opus" takma adı) kullanır.
  "claude-code": "claude-opus-5-6",
};

const MODEL_VARS = {
  anthropic: "ANTHROPIC_MODEL",
  openai: "OPENAI_MODEL",
  gemini: "GEMINI_MODEL",
  "claude-code": "CLAUDE_CODE_MODEL",
};

// Bilgisayarda Claude Code (claude komutu) kurulu mu? Bir kez bakılır.
let claudeCliCache;
function claudeCliAvailable() {
  if (claudeCliCache === undefined) {
    try {
      const r = spawnSync(claudeBin(), ["--version"], { encoding: "utf8", timeout: 15000, windowsHide: true });
      claudeCliCache = r.status === 0;
    } catch {
      claudeCliCache = false;
    }
  }
  return claudeCliCache;
}
const claudeBin = () => (process.env.CLAUDE_CODE_PATH || "").trim() || "claude";

// Sunucu tarafı "fallbacks" (reddedilen isteği başka modelde yeniden deneme)
// yalnızca bu Claude modellerinde var.
const CLAUDE_FALLBACK_MODELS = new Set([
  "claude-fable-5-2",
  "claude-fable-5-1",
  "claude-opus-5-6",
  "claude-opus-5-5",
  "claude-opus-5",
  "claude-sonnet-5-6",
  "claude-sonnet-5-5",
]);

export function resolveProvider(env = process.env) {
  const explicit = (env.AI_PROVIDER || "").trim().toLowerCase();
  let provider = explicit;
  if (!provider) {
    if (env.ANTHROPIC_API_KEY) provider = "anthropic";
    else if (env.OPENAI_API_KEY || env.OPENAI_BASE_URL) provider = "openai";
    else if (env.GEMINI_API_KEY) provider = "gemini";
    // Hiç anahtar yoksa ve Claude Code kuruluysa, kullanıcının kendi Claude aboneliği kullanılır.
    else if (claudeCliAvailable()) provider = "claude-code";
  }
  if (!provider) return null;
  if (!(provider in DEFAULT_MODELS)) {
    throw new Error(`Bilinmeyen AI_PROVIDER: "${provider}". anthropic, openai, gemini veya claude-code olmalı.`);
  }
  const model = (env[MODEL_VARS[provider]] || "").trim() || DEFAULT_MODELS[provider];
  return { provider, model: model || "varsayılan" };
}

async function callAnthropic({ model, system, text }) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const params = {
    model,
    // Metnin tamamı görselleştirildiği için çıktı uzun olabilir; Opus 5.6 en fazla 128K üretir.
    max_tokens: 128000,
    system,
    messages: [{ role: "user", content: text }],
  };
  // Opus 5.6'da varsayılan efor "medium"; özetleme için yeterli, açıkça yazıyoruz.
  if (/^claude-(opus|sonnet|fable|mythos|haiku)-5/.test(model)) {
    params.output_config = { effort: "medium" };
  }
  if (CLAUDE_FALLBACK_MODELS.has(model)) {
    params.betas = ["server-side-fallback-2026-07-01"];
    params.fallbacks = "default";
  }
  // Uzun metinlerde zaman aşımına düşmemek için akış (stream) kullanılır.
  const message = await client.beta.messages.stream(params).finalMessage();
  if (message.stop_reason === "refusal") {
    throw new Error("Model bu metni işlemeyi reddetti. Farklı bir metinle deneyin.");
  }
  if (message.stop_reason === "max_tokens") {
    throw new Error("Yanıt çok uzun olduğu için kesildi. Metni bölerek deneyin.");
  }
  return message.content.filter((b) => b.type === "text").map((b) => b.text).join("");
}

async function callOpenAI({ model, system, text }) {
  const client = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY || "not-needed", // Ollama gibi yerel sunucular anahtar istemez
    baseURL: process.env.OPENAI_BASE_URL || undefined,
  });
  const useJsonMode = (process.env.OPENAI_JSON_MODE || "true").toLowerCase() !== "false";
  const res = await client.chat.completions.create({
    model,
    messages: [
      { role: "system", content: system },
      { role: "user", content: text },
    ],
    ...(useJsonMode ? { response_format: { type: "json_object" } } : {}),
  });
  return res.choices?.[0]?.message?.content ?? "";
}

async function callGemini({ model, system, text }) {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const res = await ai.models.generateContent({
    model,
    contents: text,
    config: { systemInstruction: system, responseMimeType: "application/json" },
  });
  return res.text ?? "";
}

/**
 * Claude Code komut satırı aracını (claude -p) çağırır. API anahtarı gerekmez:
 * claude komutunda hangi hesapla oturum açtıysanız (ör. Claude Pro/Max aboneliği) o kullanılır.
 * Araçlar kapalıdır; model yalnızca metin (JSON) üretir.
 */
async function callClaudeCode({ model, system, text }) {
  // Sistem talimatı uzun olduğu için komut satırına değil geçici bir dosyaya yazılır.
  const dir = await mkdtemp(path.join(os.tmpdir(), "visualize-"));
  const promptFile = path.join(dir, "system.md");
  await writeFile(promptFile, system, "utf8");
  const args = [
    "-p", "--output-format", "json",
    "--system-prompt-file", promptFile,
    "--disallowed-tools", "*",
    "--strict-mcp-config",
    "--no-session-persistence",
  ];
  if (model && model !== "varsayılan") args.push("--model", model);
  if (process.env.CLAUDE_CODE_EFFORT !== "") args.push("--effort", process.env.CLAUDE_CODE_EFFORT || "medium");

  // Boş bir ANTHROPIC_API_KEY, aboneliğin yerine geçmeye çalışmasın.
  const env = { ...process.env };
  for (const k of ["ANTHROPIC_API_KEY", "ANTHROPIC_MODEL"]) if (!env[k]) delete env[k];
  // Uzun metinlerin eksiksiz görselleştirmesi varsayılan çıktı sınırına sığmayabilir.
  if (!env.CLAUDE_CODE_MAX_OUTPUT_TOKENS) env.CLAUDE_CODE_MAX_OUTPUT_TOKENS = "128000";

  const timeoutMs = Number(process.env.CLAUDE_CODE_TIMEOUT_MS) || 30 * 60 * 1000;
  try {
    const { code, out, err } = await new Promise((resolve, reject) => {
      const child = spawn(claudeBin(), args, { cwd: dir, env, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
      let out = "", err = "";
      child.stdout.on("data", (d) => (out += d));
      child.stderr.on("data", (d) => (err += d));
      const timer = setTimeout(() => {
        child.kill();
        reject(new Error("Claude Code zamanında yanıt vermedi. Metni kısaltıp tekrar deneyin."));
      }, timeoutMs);
      child.on("error", (e) => {
        clearTimeout(timer);
        reject(e.code === "ENOENT"
          ? new Error("claude komutu bulunamadı. Claude Code'u kurun ya da .env içinde CLAUDE_CODE_PATH verin.")
          : e);
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        resolve({ code, out, err });
      });
      child.stdin.end(text, "utf8");
    });

    let result;
    try {
      result = JSON.parse(out);
    } catch {
      const detail = (err || out).trim().split("\n").slice(-3).join(" ");
      throw new Error(`Claude Code çalışmadı (çıkış kodu ${code}). ${detail}`.trim());
    }
    if (result.is_error) {
      const msg = String(result.result || result.subtype || "bilinmeyen hata");
      if (/log ?in|auth|oturum/i.test(msg)) {
        throw new Error("Claude Code'da oturum açık değil. Bir terminalde \"claude\" yazıp giriş yapın.");
      }
      throw new Error(`Claude Code hatası: ${msg}`);
    }
    return String(result.result || "");
  } finally {
    rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

const CALLERS = { anthropic: callAnthropic, openai: callOpenAI, gemini: callGemini, "claude-code": callClaudeCode };

/** Seçili sağlayıcıyı çağırır ve modelin ham metin yanıtını döndürür. */
export async function generate({ provider, model, system, text }) {
  return CALLERS[provider]({ model, system, text });
}

/** Sağlayıcı hatalarını kullanıcıya gösterilebilir Türkçe mesaja çevirir. */
export function friendlyError(err) {
  const status = err?.status ?? err?.code;
  if (status === 401 || status === 403) return "API anahtarı geçersiz ya da yetkisiz. .env dosyasını kontrol edin.";
  if (status === 404) return "Model bulunamadı. .env dosyasındaki model adını kontrol edin.";
  if (status === 429) return "Hız ya da kota sınırına takıldınız. Biraz bekleyip tekrar deneyin.";
  if (typeof status === "number" && status >= 500) return "Yapay zekâ sağlayıcısında geçici bir sorun var. Tekrar deneyin.";
  return err?.message || "Bilinmeyen bir hata oluştu.";
}
