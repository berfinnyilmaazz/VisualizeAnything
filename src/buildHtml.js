// Görselleştirme JSON'undan, internet bağlantısı gerektirmeyen tek parça
// bir HTML dosyası üretir (çizim motoru ve stiller dosyanın içine gömülür).

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(here, "..", "public");

const escHtml = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// JSON'u <script> içine güvenle koymak için "</script" vb. kaçışları
const safeJson = (obj) => JSON.stringify(obj).replace(/</g, "\u003c").replace(/\u2028/g, "\u2028").replace(/\u2029/g, "\u2029");

export async function buildStandaloneHtml(spec) {
  const [css, js] = await Promise.all([
    readFile(path.join(publicDir, "renderer.css"), "utf8"),
    readFile(path.join(publicDir, "renderer.js"), "utf8"),
  ]);
  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escHtml(spec.emoji)} ${escHtml(spec.title)} · VisualizeAnything</title>
<style>
body { margin: 0; padding: 32px 18px 60px; background: #faf8f4; }
.va-footer { text-align: center; color: #8b877d; font: 13px system-ui, sans-serif; margin-top: 28px; }
@page { margin: 14mm 12mm; }
@media print { body { background: #fff; padding: 0; } }
${css}
</style>
</head>
<body>
<div id="app"></div>
<div class="va-footer">VisualizeAnything ile oluşturuldu</div>
<script>
${js.replace(/<\/script/gi, "<\/script")}
</script>
<script>
window.VisualizeAnything.render(${safeJson(spec)}, document.getElementById("app"));
</script>
</body>
</html>
`;
}
