#!/usr/bin/env node
// Kullanım: node cli/render.js <spec.json> [cikti.html] [--open] [--history [--source metin.txt]]
//
//   --open            Oluşan HTML'i tarayıcıda açar.
//   --history         Görselleştirmeyi web uygulamasının sohbet geçmişine kaydeder.
//   --source <dosya>  Geçmişte kullanıcı mesajı olarak görünecek kaynak metin.
//
// Claude Code'daki /visualize komutu bu aracı kullanır; API anahtarı gerekmez.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import { normalizeSpec, extractJson } from "../src/normalize.js";
import { buildStandaloneHtml } from "../src/buildHtml.js";
import { newChat, addExchange, saveChat } from "../src/history.js";

const args = process.argv.slice(2);
const flags = new Set(["--open", "--history"]);
let source = null;
const files = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--source") source = args[++i];
  else if (!flags.has(args[i])) files.push(args[i]);
}
const open = args.includes("--open");
const toHistory = args.includes("--history");

if (!files[0]) {
  console.error("Kullanım: node cli/render.js <spec.json> [cikti.html] [--open] [--history [--source metin.txt]]");
  process.exit(1);
}

const input = path.resolve(files[0]);
const output = path.resolve(files[1] || input.replace(/\.json$/i, "") + ".html");

try {
  const spec = normalizeSpec(extractJson(await readFile(input, "utf8")));
  if (spec.visuals.length === 0) console.warn("Uyarı: geçerli bir görsel bulunamadı; yalnızca özet çizilecek.");
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, await buildStandaloneHtml(spec), "utf8");
  console.log(`Oluşturuldu: ${output}`);
  console.log(`Görseller: ${spec.visuals.map((v) => v.type).join(", ") || "(yok)"}`);

  if (toHistory) {
    const text = source
      ? (await readFile(path.resolve(source), "utf8")).trim()
      : `(Claude Code /visualize ile oluşturuldu: ${path.basename(input)})`;
    const chat = addExchange(newChat(), { text, spec, provider: "claude-code", model: "Claude Code /visualize" });
    await saveChat(chat);
    console.log(`Geçmişe kaydedildi: "${chat.title}" (web uygulamasında sol panelde görünür)`);
  }

  if (open) {
    const [cmd, cmdArgs] =
      process.platform === "win32" ? ["cmd", ["/c", "start", "", output]]
      : process.platform === "darwin" ? ["open", [output]]
      : ["xdg-open", [output]];
    spawn(cmd, cmdArgs, { detached: true, stdio: "ignore" }).unref();
  }
} catch (err) {
  console.error(`Hata: ${err.message}`);
  process.exit(1);
}
