// Sohbet geçmişi: her sohbet data/chats/<id>.json dosyasında saklanır.
// Tarayıcıda değil diskte durduğu için tarayıcı verisi silinse de kaybolmaz.
// Web sunucusu ve Claude Code'daki /visualize (cli/render.js --history) aynı depoyu kullanır.

import { mkdir, readFile, writeFile, readdir, rename, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_TITLE = "Yeni sohbet";
const ID_RE = /^[a-z0-9-]{8,64}$/;

export function chatDir() {
  return path.join(path.resolve(process.env.DATA_DIR || path.join(here, "..", "data")), "chats");
}

function fileFor(id) {
  if (typeof id !== "string" || !ID_RE.test(id)) {
    throw Object.assign(new Error("Geçersiz sohbet kimliği."), { statusCode: 400 });
  }
  return path.join(chatDir(), `${id}.json`);
}

// Önce geçici dosyaya yaz, sonra yerine taşı: yazma yarıda kalırsa eski kayıt bozulmaz.
async function writeAtomic(file, text) {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, text, "utf8");
  await rename(tmp, file);
}

export function newChat() {
  const now = new Date().toISOString();
  return { id: randomUUID(), title: DEFAULT_TITLE, emoji: "💬", createdAt: now, updatedAt: now, messages: [] };
}

export function chatMeta(chat) {
  return {
    id: chat.id,
    title: chat.title,
    emoji: chat.emoji,
    createdAt: chat.createdAt,
    updatedAt: chat.updatedAt,
    count: chat.messages.filter((m) => m.role === "assistant").length,
  };
}

/** Sohbetteki en son görselleştirme (takip mesajlarında modele bağlam olarak verilir). */
export function lastSpec(chat) {
  for (let i = chat.messages.length - 1; i >= 0; i--) {
    if (chat.messages[i].role === "assistant" && chat.messages[i].spec) return chat.messages[i].spec;
  }
  return null;
}

/** Sohbete bir kullanıcı mesajı ve ona karşılık gelen görselleştirmeyi ekler. */
export function addExchange(chat, { text, spec, provider = "", model = "" }) {
  const at = new Date().toISOString();
  chat.messages.push({ role: "user", text, at }, { role: "assistant", spec, provider, model, at });
  if (chat.title === DEFAULT_TITLE && spec?.title) {
    chat.title = spec.title;
    chat.emoji = spec.emoji || chat.emoji;
  }
  return chat;
}

export async function getChat(id) {
  try {
    return JSON.parse(await readFile(fileFor(id), "utf8"));
  } catch (err) {
    if (err.code === "ENOENT") return null;
    throw err;
  }
}

export async function saveChat(chat) {
  chat.updatedAt = new Date().toISOString();
  await writeAtomic(fileFor(chat.id), JSON.stringify(chat));
  return chat;
}

export async function listChats() {
  let files;
  try {
    files = await readdir(chatDir());
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }
  const out = [];
  for (const f of files) {
    if (!f.endsWith(".json")) continue;
    try {
      out.push(chatMeta(JSON.parse(await readFile(path.join(chatDir(), f), "utf8"))));
    } catch {
      // Bozuk bir dosya tüm listeyi engellemesin.
    }
  }
  return out.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

export async function renameChat(id, title) {
  const chat = await getChat(id);
  if (!chat) return null;
  chat.title = String(title).trim().slice(0, 120) || chat.title;
  return saveChat(chat);
}

export async function deleteChat(id) {
  try {
    await unlink(fileFor(id));
    return true;
  } catch (err) {
    if (err.code === "ENOENT") return false;
    throw err;
  }
}
