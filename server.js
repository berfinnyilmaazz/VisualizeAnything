// VisualizeAnything web sunucusu. Ek bir framework gerekmez.
// Çalıştırma: npm start  →  http://localhost:3000

import http from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { resolveProvider, generate, friendlyError } from "./src/providers.js";
import { extractJson, normalizeSpec } from "./src/normalize.js";
import { buildStandaloneHtml } from "./src/buildHtml.js";
import { newChat, getChat, saveChat, listChats, renameChat, deleteChat, chatMeta, lastSpec, addExchange } from "./src/history.js";

try {
  process.loadEnvFile(); // .env dosyasını okur (Node 20.12+)
} catch {
  // .env yoksa ortam değişkenleriyle devam edilir
}

const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(here, "public");
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "127.0.0.1";
const MAX_CHARS = Number(process.env.MAX_INPUT_CHARS) || 150_000;
const SYSTEM_PROMPT = await readFile(path.join(here, "prompts", "visualize-system.md"), "utf8");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

function sendJson(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

async function readBody(req, limitBytes = MAX_CHARS * 4 + 10_000) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limitBytes) throw Object.assign(new Error("Metin çok uzun."), { statusCode: 413 });
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    throw Object.assign(new Error("Geçersiz istek gövdesi."), { statusCode: 400 });
  }
}

const httpError = (statusCode, message) => Object.assign(new Error(message), { statusCode });

function requireProvider() {
  const cfg = resolveProvider();
  if (!cfg) {
    throw httpError(500, "Hiçbir yapay zekâ bağlantısı bulunamadı. .env dosyasına bir API anahtarı girin ya da Claude Code'u kurun (claude komutu).");
  }
  return cfg;
}

function validateInput(text) {
  const input = typeof text === "string" ? text.trim() : "";
  if (input.length < 2) throw httpError(400, "Lütfen bir metin, soru ya da istek yazın.");
  if (input.length > MAX_CHARS) throw httpError(413, `Metin çok uzun (${input.length} karakter). Sınır: ${MAX_CHARS}.`);
  return input;
}

/**
 * Metni modele gönderip temizlenmiş görselleştirmeyi döndürür.
 * previous verilirse (sohbetin son görseli), model yeni mesajın bir düzeltme
 * isteği mi yoksa yeni bir metin mi olduğuna kendisi karar verir.
 */
async function visualize(cfg, input, previous) {
  const text = previous
    ? `<previous_visualization>\n${JSON.stringify(previous)}\n</previous_visualization>\n\n<new_message>\n${input}\n</new_message>`
    : input;
  const started = Date.now();
  try {
    const raw = await generate({ ...cfg, system: SYSTEM_PROMPT, text });
    const spec = normalizeSpec(extractJson(raw));
    console.log(`✓ ${cfg.provider}/${cfg.model} · ${input.length} karakter${previous ? " (takip)" : ""} · ${((Date.now() - started) / 1000).toFixed(1)} sn`);
    return spec;
  } catch (err) {
    console.error(`✗ ${cfg.provider}/${cfg.model}:`, err?.message || err);
    throw httpError(502, friendlyError(err));
  }
}

// Tek seferlik, geçmişe kaydetmeyen uç nokta (API olarak kullanmak isteyenler için).
async function handleVisualize(req, res) {
  const cfg = requireProvider();
  const { text } = await readBody(req);
  const spec = await visualize(cfg, validateInput(text));
  sendJson(res, 200, { spec, provider: cfg.provider, model: cfg.model });
}

// Sohbet: mesajı görselleştirir ve sonucu geçmişe kaydeder.
async function handleChat(req, res) {
  const cfg = requireProvider();
  const { chatId, text } = await readBody(req);
  const input = validateInput(text);
  let chat = null;
  if (chatId) {
    chat = await getChat(chatId);
    if (!chat) throw httpError(404, "Sohbet bulunamadı. Silinmiş olabilir.");
  }
  chat = chat || newChat();
  const spec = await visualize(cfg, input, lastSpec(chat));
  addExchange(chat, { text: input, spec, provider: cfg.provider, model: cfg.model });
  await saveChat(chat);
  sendJson(res, 200, { chat: chatMeta(chat), messages: chat.messages.slice(-2) });
}

async function handleChatsApi(req, res, pathname) {
  if (pathname === "/api/chats" && req.method === "GET") return sendJson(res, 200, { chats: await listChats() });
  const id = decodeURIComponent(pathname.slice("/api/chats/".length));
  if (req.method === "GET") {
    const chat = await getChat(id);
    return chat ? sendJson(res, 200, chat) : sendJson(res, 404, { error: "Sohbet bulunamadı." });
  }
  if (req.method === "PATCH") {
    const { title } = await readBody(req);
    const chat = await renameChat(id, title || "");
    return chat ? sendJson(res, 200, chatMeta(chat)) : sendJson(res, 404, { error: "Sohbet bulunamadı." });
  }
  if (req.method === "DELETE") {
    return (await deleteChat(id)) ? sendJson(res, 200, { ok: true }) : sendJson(res, 404, { error: "Sohbet bulunamadı." });
  }
  res.writeHead(405);
  res.end();
}

async function handleExport(req, res) {
  const { spec } = await readBody(req);
  const clean = normalizeSpec(spec);
  const html = await buildStandaloneHtml(clean);
  const tr = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u" };
  const name = (clean.title || "gorsel-ozet")
    .toLocaleLowerCase("tr-TR")
    .replace(/[çğıöşüâîû]/g, (c) => tr[c])
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  res.writeHead(200, {
    "content-type": "text/html; charset=utf-8",
    "content-disposition": `attachment; filename="${name || "gorsel-ozet"}.html"`,
  });
  res.end(html);
}

async function serveStatic(req, res) {
  const url = new URL(req.url, "http://localhost");
  const rel = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname).replace(/^\/+/, "");
  const file = path.normalize(path.join(publicDir, rel));
  if (!file.startsWith(publicDir + path.sep)) {
    res.writeHead(403);
    return res.end();
  }
  try {
    const data = await readFile(file);
    res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("Bulunamadı");
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, "http://localhost");
    if (req.method === "POST" && pathname === "/api/chat") return await handleChat(req, res);
    if (pathname === "/api/chats" || pathname.startsWith("/api/chats/")) return await handleChatsApi(req, res, pathname);
    if (req.method === "POST" && pathname === "/api/visualize") return await handleVisualize(req, res);
    if (req.method === "POST" && pathname === "/api/export") return await handleExport(req, res);
    if (req.method === "GET" && pathname === "/api/config") {
      const cfg = resolveProvider();
      return sendJson(res, 200, { configured: Boolean(cfg), ...(cfg || {}), maxChars: MAX_CHARS });
    }
    if (req.method === "GET") return await serveStatic(req, res);
    res.writeHead(405);
    res.end();
  } catch (err) {
    sendJson(res, err.statusCode || 500, { error: err.message || "Sunucu hatası" });
  }
});

server.listen(PORT, HOST, () => {
  let cfg = null;
  try {
    cfg = resolveProvider();
  } catch (err) {
    console.error(err.message);
  }
  console.log(`\n  VisualizeAnything çalışıyor → http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT}`);
  console.log(cfg ? `  Sağlayıcı: ${cfg.provider} · Model: ${cfg.model}\n` : "  ⚠ Yapay zekâ bağlantısı yok: .env dosyasına bir API anahtarı girin ya da Claude Code'u kurun (bkz. .env.example)\n");
});
