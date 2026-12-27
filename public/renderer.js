// VisualizeAnything çizim motoru.
// Görselleştirme JSON'unu (bkz. prompts/visualize-system.md) HTML/SVG'ye çevirir.
// Hem web arayüzünde hem de dışa aktarılan tek parça HTML dosyalarında
// aynı kod çalışır: window.VisualizeAnything.render(spec, hedefElement)
(function () {
  "use strict";

  const PALETTE = ["#2f5d50", "#b5652f", "#3d5a80", "#8a5a83", "#6b7f3a", "#a8443a", "#b8862a", "#5c6b73"];
  const color = (i) => PALETTE[i % PALETTE.length];

  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const emo = (e) => (e ? `<span class="va-emoji" aria-hidden="true">${esc(e)}</span>` : "");

  // ---------- Görsel türleri ----------

  function mindmap(d) {
    const n = d.branches.length;
    const totalChildren = d.branches.reduce((a, b) => a + b.children.length, 0);
    // Genişlik sabit (kartın genişliğine sığsın); yaprak çoksa yükseklik artar.
    const k = totalChildren > 16 ? 1.3 : totalChildren > 10 ? 1.15 : 1;
    const W = 1000, H = 700 * k, cx = W / 2, cy = H / 2;
    const r1 = { x: 230, y: 165 * k };
    const r2 = { x: 375, y: 280 * k };
    const pos = (x, y) => `left:${((x / W) * 100).toFixed(2)}%;top:${((y / H) * 100).toFixed(2)}%`;

    // Kutu boyutlarını yazı uzunluğundan kabaca tahmin et (çakışma kontrolü için).
    const box = (text, perChar, pad, maxW, h) => {
      const w = Math.min(maxW, String(text).length * perChar + pad);
      return { w, h: String(text).length * perChar + pad > maxW ? h * 1.6 : h };
    };

    const center = { x: cx, y: cy, ...box(d.center, 9, 50, 210, 56), fixed: true };
    const branches = d.branches.map((b, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      return { b, i, a, x: cx + r1.x * Math.cos(a), y: cy + r1.y * Math.sin(a), ...box(b.label, 9, 64, 190, 38), fixed: true };
    });
    const leaves = [];
    branches.forEach((br) => {
      const m = br.b.children.length;
      // Az yapraklı dallar dar, çok yapraklı dallar geniş açıyla yayılır.
      const spread = Math.min(((2 * Math.PI) / n) * 0.8, 0.32 * (m - 1), 1.2);
      br.b.children.forEach((child, j) => {
        const ca = m === 1 ? br.a : br.a + spread * (j / (m - 1) - 0.5);
        const push = m > 2 && j % 2 === 1 ? 1.08 : 1; // komşu yapraklar çakışmasın diye zikzak
        leaves.push({ text: child, br, x: cx + r2.x * Math.cos(ca), y: cy + r2.y * push * Math.sin(ca), ...box(child, 7.5, 30, 150, 34) });
      });
    });

    // Basit itme: üst üste binen kutuları, en az örtüşen eksende birbirinden uzaklaştır.
    const all = [center, ...branches, ...leaves];
    for (let iter = 0; iter < 60; iter++) {
      let moved = false;
      for (let p = 0; p < all.length; p++) {
        for (let q = p + 1; q < all.length; q++) {
          const A = all[p], B = all[q];
          if (A.fixed && B.fixed) continue;
          const ox = (A.w + B.w) / 2 + 8 - Math.abs(A.x - B.x);
          const oy = (A.h + B.h) / 2 + 6 - Math.abs(A.y - B.y);
          if (ox <= 0 || oy <= 0) continue;
          moved = true;
          const share = A.fixed || B.fixed ? 1 : 0.5;
          if (ox < oy) {
            const dir = A.x < B.x ? -1 : 1;
            if (!A.fixed) A.x += dir * ox * share;
            if (!B.fixed) B.x -= dir * ox * share;
          } else {
            const dir = A.y < B.y ? -1 : 1;
            if (!A.fixed) A.y += dir * oy * share;
            if (!B.fixed) B.y -= dir * oy * share;
          }
        }
      }
      for (const L of leaves) {
        L.x = Math.max(L.w / 2 + 4, Math.min(W - L.w / 2 - 4, L.x));
        L.y = Math.max(L.h / 2 + 4, Math.min(H - L.h / 2 - 4, L.y));
      }
      if (!moved) break;
    }

    let lines = "", nodes = "";
    nodes += `<div class="va-mm-node va-mm-center" style="${pos(cx, cy)}">${esc(d.center)}</div>`;
    branches.forEach(({ b, i, a, x: bx, y: by }) => {
      const c = color(i);
      lines += `<path d="M${cx},${cy} Q${(cx + bx) / 2 + 20 * Math.sin(a)},${(cy + by) / 2 - 20 * Math.cos(a)} ${bx},${by}" stroke="${c}" stroke-width="${5 * k}" fill="none" stroke-linecap="round"/>`;
      nodes += `<div class="va-mm-node va-mm-branch" style="${pos(bx, by)};--c:${c}">${emo(b.emoji)}${esc(b.label)}</div>`;
    });
    leaves.forEach(({ text, br, x, y }) => {
      const c = color(br.i);
      lines += `<path d="M${br.x},${br.y} L${x},${y}" stroke="${c}" stroke-width="${2.5 * k}" stroke-opacity=".55" fill="none"/>`;
      nodes += `<div class="va-mm-node va-mm-leaf" style="${pos(x, y)};--c:${c}">${esc(text)}</div>`;
    });

    return `<div class="va-scroll"><div class="va-mm" style="aspect-ratio:${W}/${H}">
      <svg class="va-mm-lines" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>${nodes}</div></div>`;
  }

  function timeline(d) {
    return `<ol class="va-tl">${d.events
      .map(
        (e, i) => `<li class="va-tl-item" style="--c:${color(i)}">
          <div class="va-tl-dot">${e.emoji ? esc(e.emoji) : ""}</div>
          <div class="va-tl-card"><div class="va-tl-date">${esc(e.date)}</div>
          <div class="va-tl-title">${esc(e.title)}</div>${e.description ? `<p>${esc(e.description)}</p>` : ""}</div></li>`
      )
      .join("")}</ol>`;
  }

  function process(d) {
    return `<div class="va-scroll"><div class="va-proc">${d.steps
      .map(
        (s, i) => `${i ? '<div class="va-proc-arrow" aria-hidden="true">➜</div>' : ""}
        <div class="va-proc-step" style="--c:${color(i)}"><div class="va-proc-num">${i + 1}</div>
        <div class="va-proc-icon">${esc(s.emoji)}</div><div class="va-proc-title">${esc(s.title)}</div>
        ${s.description ? `<p>${esc(s.description)}</p>` : ""}</div>`
      )
      .join("")}</div></div>`;
  }

  function cycle(d) {
    const n = d.steps.length, S = 800, c = S / 2, R = 285;
    const ang = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
    const gap = Math.min(0.42, (Math.PI / n) * 0.55);
    let arcs = "", nodes = "";
    d.steps.forEach((s, i) => {
      const a1 = ang(i) + gap, a2 = ang(i + 1) - gap;
      const p = (a) => `${(c + R * Math.cos(a)).toFixed(1)},${(c + R * Math.sin(a)).toFixed(1)}`;
      arcs += `<path d="M${p(a1)} A${R},${R} 0 0 1 ${p(a2)}" stroke="${color(i)}" stroke-width="7" fill="none" marker-end="url(#va-arrow-${i % PALETTE.length})"/>`;
      const x = c + R * Math.cos(ang(i)), y = c + R * Math.sin(ang(i));
      nodes += `<div class="va-cy-node" style="left:${(x / S) * 100}%;top:${(y / S) * 100}%;--c:${color(i)}">
        <div class="va-cy-icon">${esc(s.emoji) || i + 1}</div><div class="va-cy-title">${esc(s.title)}</div>
        ${s.description ? `<p>${esc(s.description)}</p>` : ""}</div>`;
    });
    const markers = PALETTE.map(
      (col, i) => `<marker id="va-arrow-${i}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${col}"/></marker>`
    ).join("");
    return `<div class="va-scroll"><div class="va-cy">
      <svg viewBox="0 0 ${S} ${S}" aria-hidden="true"><defs>${markers}</defs>${arcs}</svg>
      <div class="va-cy-center" aria-hidden="true">🔄</div>${nodes}</div></div>`;
  }

  function comparison(d) {
    return `<div class="va-cmp" style="--cols:${d.columns.length}">${d.columns
      .map(
        (col, i) => `<div class="va-cmp-col" style="--c:${color(i)}">
        <div class="va-cmp-head">${emo(col.emoji)}<span>${esc(col.title)}</span></div>
        <ul>${col.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul></div>`
      )
      .join("")}</div>`;
  }

  function hierarchy(d) {
    const node = (n, depth, i) => {
      const c = depth === 0 ? "#2D3436" : color(i);
      const kids = n.children && n.children.length
        ? `<ul>${n.children.map((ch, j) => node(ch, depth + 1, depth === 0 ? j : i)).join("")}</ul>` : "";
      return `<li><div class="va-hi-node va-hi-d${Math.min(depth, 3)}" style="--c:${c}">${emo(n.emoji)}${esc(n.label)}</div>${kids}</li>`;
    };
    return `<div class="va-scroll"><div class="va-hi"><ul>${node(d.root, 0, 0)}</ul></div></div>`;
  }

  function causeEffect(d) {
    const list = (items, cls) => `<div class="va-ce-col ${cls}">${items.map((x) => `<div class="va-ce-item">${esc(x)}</div>`).join("")}</div>`;
    return `<div class="va-ce">
      <div><div class="va-ce-label">🔍 Nedenler</div>${list(d.causes, "va-ce-causes")}</div>
      <div class="va-ce-arrow" aria-hidden="true">➜</div>
      <div class="va-ce-center">${esc(d.center)}</div>
      <div class="va-ce-arrow" aria-hidden="true">➜</div>
      <div><div class="va-ce-label">💥 Sonuçlar</div>${list(d.effects, "va-ce-effects")}</div></div>`;
  }

  function prosCons(d) {
    const side = (title, icon, items, cls) =>
      `<div class="va-pc-side ${cls}"><div class="va-pc-head">${title}</div><ul>${items
        .map((x) => `<li><span aria-hidden="true">${icon}</span>${esc(x)}</li>`)
        .join("")}</ul></div>`;
    return `<div class="va-pc">${side("👍 Artılar", "✔", d.pros, "va-pc-pros")}${side("👎 Eksiler", "✖", d.cons, "va-pc-cons")}</div>`;
  }

  function stats(d) {
    return `<div class="va-stats">${d.items
      .map(
        (s, i) => `<div class="va-stat" style="--c:${color(i)}">${s.emoji ? `<div class="va-stat-icon">${esc(s.emoji)}</div>` : ""}
        <div class="va-stat-value">${esc(s.value)}</div><div class="va-stat-label">${esc(s.label)}</div></div>`
      )
      .join("")}</div>`;
  }

  // ---------- Kod örnekleri ----------

  // Bağımlılıksız, basit bir sözdizimi renklendirici. Kusursuz değil ama
  // JS/JSX/TS, Python, Java, SQL gibi dillerde okunabilirliği belirgin artırır.
  const KEYWORDS = new Set((
    "const let var function return if else for while do switch case break continue import from export default new " +
    "class extends async await try catch finally throw typeof instanceof null undefined true false this super yield " +
    "interface type enum implements public private protected static void def lambda pass None True False and or not " +
    "in of is elif with as select insert update delete where join on group by order create table values into set"
  ).split(" "));
  const HASH_COMMENT_LANGS = new Set(["python", "py", "bash", "sh", "shell", "ruby", "rb", "yaml", "yml", "r"]);

  function highlight(code, lang) {
    const hashComments = HASH_COMMENT_LANGS.has(lang);
    const sqlLike = lang === "sql";
    const re = new RegExp(
      [
        "(\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/" + (hashComments ? "|#[^\\n]*" : "") + (sqlLike ? "|--[^\\n]*" : "") + ")", // 1 yorum
        "(\"(?:\\\\.|[^\"\\\\\\n])*\"|'(?:\\\\.|[^'\\\\\\n])*'|`(?:\\\\.|[^`\\\\])*`)", // 2 metin
        "(<\\/?[A-Za-z][\\w.]*)", // 3 JSX/HTML etiketi
        "\\b(\\d+(?:\\.\\d+)?)\\b", // 4 sayı
        "\\b([A-Za-z_$][\\w$]*)(?=\\s*\\()", // 5 fonksiyon çağrısı
        "\\b([A-Za-z_$][\\w$]*)\\b", // 6 kelime (anahtar kelime olabilir)
      ].join("|"),
      "g"
    );
    let out = "", last = 0, m;
    while ((m = re.exec(code))) {
      out += esc(code.slice(last, m.index));
      const t = esc(m[0]);
      if (m[1]) out += `<span class="tk-c">${t}</span>`;
      else if (m[2]) out += `<span class="tk-s">${t}</span>`;
      else if (m[3]) out += `<span class="tk-t">${t}</span>`;
      else if (m[4]) out += `<span class="tk-n">${t}</span>`;
      else if (m[5]) out += KEYWORDS.has(sqlLike ? m[5].toLowerCase() : m[5]) ? `<span class="tk-k">${t}</span>` : `<span class="tk-f">${t}</span>`;
      else if (m[6] && KEYWORDS.has(sqlLike ? m[6].toLowerCase() : m[6])) out += `<span class="tk-k">${t}</span>`;
      else out += t;
      last = re.lastIndex;
    }
    return out + esc(code.slice(last));
  }

  function code(d) {
    return `<div class="va-code-grid">${d.snippets
      .map(
        (s, i) => `<figure class="va-code" style="--c:${color(i)}">
        <figcaption class="va-code-head"><span class="va-code-title">${emo(s.emoji)}${esc(s.title)}</span>
          <span class="va-code-tools">${s.language ? `<span class="va-code-lang">${esc(s.language)}</span>` : ""}
          <button type="button" class="va-copy" title="Kodu kopyala">Kopyala</button></span></figcaption>
        <pre class="va-code-pre"><code>${highlight(s.code, s.language)}</code></pre>
        ${s.note ? `<div class="va-code-note">💡 ${esc(s.note)}</div>` : ""}</figure>`
      )
      .join("")}</div>`;
  }

  // Kopyala butonları (web arayüzünde ve dışa aktarılan HTML'de çalışır)
  function attachCopy(target) {
    if (target.__vaCopy) return;
    target.__vaCopy = true;
    target.addEventListener("click", async (e) => {
      const btn = e.target.closest && e.target.closest(".va-copy");
      if (!btn) return;
      const text = btn.closest(".va-code").querySelector("code").textContent;
      try {
        await navigator.clipboard.writeText(text);
        btn.textContent = "Kopyalandı ✓";
      } catch {
        btn.textContent = "Kopyalanamadı";
      }
      setTimeout(() => (btn.textContent = "Kopyala"), 1500);
    });
  }

  // ---------- Kavram anlatımı ve canlandırma ----------

  let animQueue = []; // render sırasında doldurulur; DOM hazır olunca oynatıcılar başlatılır
  let exSeq = 0;

  // Düğümlerin sahnedeki yerini (yüzde olarak) ve aralarındaki çizgileri hesaplar.
  function layoutAnim(a) {
    const n = a.nodes.length;
    const pos = {};
    let edges = [];
    let height;
    if (a.layout === "tree") {
      const ids = new Set(a.nodes.map((x) => x.id));
      const kids = {};
      a.nodes.forEach((x) => {
        if (x.parent && ids.has(x.parent)) (kids[x.parent] = kids[x.parent] || []).push(x.id);
      });
      const depth = {}, slotX = {}, seen = new Set();
      let slot = 0, maxDepth = 0;
      const visit = (id, d) => {
        if (seen.has(id)) return;
        seen.add(id);
        depth[id] = d;
        maxDepth = Math.max(maxDepth, d);
        const c = (kids[id] || []).filter((k) => !seen.has(k));
        if (!c.length) { slotX[id] = slot++; return; }
        c.forEach((k) => visit(k, d + 1));
        const xs = c.map((k) => slotX[k]).filter((v) => v !== undefined);
        slotX[id] = xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : slot++;
      };
      a.nodes.filter((x) => !x.parent || !ids.has(x.parent)).forEach((x) => visit(x.id, 0));
      a.nodes.forEach((x) => visit(x.id, 0)); // döngülü ebeveyn zincirlerine karşı
      const L = Math.max(slot, 1);
      a.nodes.forEach((x) => {
        pos[x.id] = { x: 10 + ((slotX[x.id] + 0.5) / L) * 80, y: maxDepth ? 13 + (depth[x.id] / maxDepth) * 74 : 50 };
      });
      edges = a.nodes.filter((x) => x.parent && ids.has(x.parent)).map((x) => ({ from: x.parent, to: x.id }));
      height = 140 + maxDepth * 85;
    } else if (a.layout === "circle") {
      a.nodes.forEach((x, i) => {
        const t = -Math.PI / 2 + (i * 2 * Math.PI) / n;
        pos[x.id] = { x: 50 + 34 * Math.cos(t), y: 50 + 37 * Math.sin(t) };
      });
      edges = n > 1 ? a.nodes.map((x, i) => ({ from: x.id, to: a.nodes[(i + 1) % n].id })) : [];
      height = 330;
    } else {
      a.nodes.forEach((x, i) => (pos[x.id] = { x: 10 + ((i + 0.5) / n) * 80, y: 50 }));
      if (a.layout === "row") edges = a.nodes.slice(1).map((x, i) => ({ from: a.nodes[i].id, to: x.id }));
      height = a.layout === "free" ? 290 : 170;
    }
    // Model düğümün yerini kendisi verdiyse onu kullan.
    a.nodes.forEach((x) => {
      if (typeof x.x === "number" && typeof x.y === "number") pos[x.id] = { x: x.x, y: x.y };
    });
    // Serbest yerleşimde bağlantılar asıl çizgilerdir; diğerlerinde ek bağlantılar kesikli çizilir.
    return { pos, edges: edges.concat(a.links.map((l) => ({ ...l, extra: a.layout !== "free" }))), height };
  }

  function animHtml(a, codeObj) {
    const L = layoutAnim(a);
    const id = animQueue.push({ a, pos: L.pos }) - 1;
    const lines = codeObj
      ? codeObj.code
          .split("\n")
          .map((ln, i) => `<div class="va-ln" data-ln="${i + 1}"><span class="va-ln-no">${i + 1}</span><span class="va-ln-code">${highlight(ln, codeObj.language) || " "}</span></div>`)
          .join("")
      : "";
    const edges = L.edges
      .map((e) => {
        const p = L.pos[e.from], q = L.pos[e.to];
        return p && q
          ? `<line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}" class="va-edge${e.extra ? " va-edge-x" : ""}" vector-effect="non-scaling-stroke"/>`
          : "";
      })
      .join("");
    const nodes = a.nodes
      .map((x) => `<div class="va-anode" data-id="${esc(x.id)}" style="left:${L.pos[x.id].x}%;top:${L.pos[x.id].y}%">${emo(x.emoji)}${esc(x.label || x.id)}<span class="va-anote" hidden></span></div>`)
      .join("");
    const stateKeys = Object.keys(a.state);
    const hasScreen = a.steps.some((s) => s.screen);
    const dots = a.steps.map((s, i) => `<button type="button" class="va-dot" data-step="${i}" title="Adım ${i + 1}"></button>`).join("");

    return `<div class="va-anim" data-anim="${id}">
      <div class="va-anim-head">🎬 Canlandırma <span>${codeObj ? "Kod çalışırken neler oluyor?" : "Adım adım neler oluyor?"}</span></div>
      <div class="va-anim-body${codeObj ? "" : " no-code"}">
        ${codeObj ? `<div class="va-anim-code"><div class="va-anim-code-head"><span>📄 Kod</span>${codeObj.language ? `<span class="va-code-lang">${esc(codeObj.language)}</span>` : ""}</div><div class="va-anim-lines">${lines}</div></div>` : ""}
        <div class="va-anim-side">
          <div class="va-stage" style="height:${L.height}px">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${edges}</svg>${nodes}
          </div>
          ${stateKeys.length ? `<div class="va-state"><span class="va-state-title">🧠 State</span>${stateKeys.map((k) => `<span class="va-chip" data-key="${esc(k)}">${esc(k)} = <b></b></span>`).join("")}</div>` : ""}
          ${hasScreen ? `<div class="va-screen"><div class="va-screen-bar"><i></i><i></i><i></i><span>Ekranda</span></div><div class="va-screen-body"></div></div>` : ""}
        </div>
      </div>
      <div class="va-narration"><span class="va-step-no"></span><span class="va-say" aria-live="polite"></span></div>
      <div class="va-controls">
        <button type="button" data-act="restart" title="Baştan oynat">↺</button>
        <button type="button" data-act="prev">‹ Geri</button>
        <button type="button" data-act="toggle" class="va-play">▶ Oynat</button>
        <button type="button" data-act="next">İleri ›</button>
        <div class="va-dots">${dots}</div>
      </div>
    </div>`;
  }

  // Bir canlandırmayı oynatır: adımları sırayla gösterir, veri paketlerini uçurur.
  function initAnim(el, data) {
    const { a, pos } = data;
    const steps = a.steps, N = steps.length;
    const stage = el.querySelector(".va-stage");
    const nodeEls = {};
    el.querySelectorAll(".va-anode").forEach((x) => (nodeEls[x.dataset.id] = x));
    const chips = Array.from(el.querySelectorAll(".va-chip"));
    const lineEls = Array.from(el.querySelectorAll(".va-ln"));
    const dotEls = Array.from(el.querySelectorAll(".va-dot"));
    const sayEl = el.querySelector(".va-say"), stepNo = el.querySelector(".va-step-no");
    const screen = el.querySelector(".va-screen-body");
    const playBtn = el.querySelector('[data-act="toggle"]');
    const reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    let cur = 0, playing = false, playTok = 0, moveTok = 0;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const pulse = (node, cls) => {
      node.classList.remove(cls);
      void node.offsetWidth; // animasyonu yeniden başlatmak için
      node.classList.add(cls);
    };
    const label = () => (playing ? "⏸ Durdur" : cur >= N - 1 ? "↺ Tekrar" : "▶ Oynat");

    function show(k) {
      cur = k;
      const s = steps[k];
      sayEl.textContent = s.say;
      stepNo.textContent = `${k + 1}/${N}`;
      dotEls.forEach((d, j) => {
        d.classList.toggle("on", j === k);
        d.classList.toggle("done", j < k);
      });
      lineEls.forEach((l) => l.classList.toggle("hl", s.lines.includes(+l.dataset.ln)));
      Object.keys(nodeEls).forEach((id) => {
        const x = nodeEls[id];
        x.classList.toggle("active", s.active.includes(id));
        x.classList.toggle("dim", s.dim.includes(id));
        const note = x.querySelector(".va-anote");
        note.textContent = s.notes[id] || "";
        note.hidden = !s.notes[id];
      });
      const st = Object.assign({}, a.state);
      for (let j = 0; j <= k; j++) Object.assign(st, steps[j].set);
      chips.forEach((c) => {
        const key = c.dataset.key;
        c.querySelector("b").textContent = st[key];
        if (key in s.set) pulse(c, "va-flash");
      });
      if (screen) {
        let txt = "";
        for (let j = k; j >= 0; j--) if (steps[j].screen) { txt = steps[j].screen; break; }
        if (screen.textContent !== txt) {
          screen.textContent = txt;
          pulse(screen.parentElement, "va-flash");
        }
      }
      playBtn.textContent = label();
    }

    function fly(m, tok) {
      return new Promise((res) => {
        const p = pos[m.from], q = pos[m.to];
        if (reduce || !p || !q || tok !== moveTok || !Element.prototype.animate) return res();
        const pk = document.createElement("div");
        pk.className = "va-packet";
        pk.textContent = m.label || "●";
        pk.style.left = p.x + "%";
        pk.style.top = p.y + "%";
        stage.appendChild(pk);
        const DURATION = 1100;
        const an = pk.animate(
          [{ left: p.x + "%", top: p.y + "%" }, { left: q.x + "%", top: q.y + "%" }],
          { duration: DURATION, easing: "ease-in-out", fill: "forwards" }
        );
        let finished = false, arrived = false;
        const done = () => {
          if (finished) return;
          finished = true;
          clearTimeout(guard);
          pk.remove();
          res();
        };
        const arrive = () => {
          if (arrived || finished) return;
          arrived = true;
          if (nodeEls[m.to]) pulse(nodeEls[m.to], "va-hit");
          pk.classList.add("arrived");
          setTimeout(done, 280);
        };
        an.onfinish = arrive;
        an.oncancel = done;
        // onfinish bazı ortamlarda (arka plan sekmesi, headless) gecikir ya da hiç gelmez.
        const guard = setTimeout(arrive, DURATION + 400);
      });
    }

    function clearPackets() {
      stage.querySelectorAll(".va-packet").forEach((p) => {
        p.getAnimations().forEach((x) => x.cancel());
        p.remove();
      });
    }

    async function goTo(k, animate) {
      const tok = ++moveTok;
      clearPackets();
      show(k);
      if (!animate) return;
      for (const m of steps[k].move) {
        if (tok !== moveTok) return;
        await fly(m, tok);
      }
    }

    function setPlaying(v) {
      playing = v;
      el.classList.toggle("playing", v);
      playBtn.textContent = label();
    }

    async function play() {
      const tok = ++playTok;
      setPlaying(true);
      if (cur >= N - 1) cur = -1;
      while (tok === playTok && cur < N - 1) {
        await goTo(cur + 1, true);
        if (tok !== playTok) return;
        await sleep(Math.min(4500, Math.max(1800, steps[cur].say.length * 55)));
      }
      if (tok === playTok) setPlaying(false);
    }

    function pause() {
      playTok++;
      setPlaying(false);
    }

    el.querySelector(".va-controls").addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.step !== undefined) {
        pause();
        goTo(+b.dataset.step, true);
        return;
      }
      const act = b.dataset.act;
      if (act === "toggle") return playing ? pause() : play();
      pause();
      if (act === "next" && cur < N - 1) goTo(cur + 1, true);
      if (act === "prev" && cur > 0) goTo(cur - 1, false);
      if (act === "restart") { cur = -1; play(); }
    });

    show(0);

    // Kart ekrana girdiğinde bir kez kendiliğinden oynat. IntersectionObserver
    // bazı ortamlarda tetiklenmediği için kaydırma ve zamanlayıcıyla da kontrol edilir.
    let autoDone = reduce;
    let io = null, timer = null;
    const cleanupAuto = () => {
      if (io) io.disconnect();
      clearInterval(timer);
      window.removeEventListener("scroll", checkVisible);
    };
    const autoStart = () => {
      if (autoDone) return;
      autoDone = true;
      cleanupAuto();
      if (!playing && cur === 0) { cur = -1; play(); }
    };
    function checkVisible() {
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight || document.documentElement.clientHeight;
      const visible = Math.min(r.bottom, vh) - Math.max(r.top, 0);
      if (r.height > 0 && visible >= Math.min(r.height, vh) * 0.45) autoStart();
    }
    if (!autoDone) {
      if ("IntersectionObserver" in window) {
        io = new IntersectionObserver((entries) => entries.some((x) => x.isIntersecting) && autoStart(), { threshold: 0.45 });
        io.observe(el);
      }
      window.addEventListener("scroll", checkVisible, { passive: true });
      timer = setInterval(checkVisible, 1000);
    }
    // Kullanıcı kendisi bir düğmeye basarsa otomatik başlatma iptal.
    el.querySelector(".va-controls").addEventListener("click", () => { autoDone = true; cleanupAuto(); });

    return {
      stop() {
        autoDone = true;
        cleanupAuto();
        pause();
        moveTok++;
        clearPackets();
      },
    };
  }

  function explainer(d) {
    const ids = d.concepts.map(() => `va-ex-${exSeq++}`);
    const index = d.concepts.length > 1
      ? `<nav class="va-ex-index">${d.concepts.map((c, i) => `<a href="#${ids[i]}" style="--c:${color(i)}">${emo(c.emoji)}${esc(c.name)}</a>`).join("")}</nav>`
      : "";
    const box = (cls, labelText, text) => (text ? `<div class="va-ex-box ${cls}"><div class="va-ex-label">${labelText}</div><p>${esc(text)}</p></div>` : "");
    const cards = d.concepts
      .map((c, i) => {
        const demo = c.animation
          ? animHtml(c.animation, c.code)
          : c.code
            ? code({ snippets: [{ title: "Örnek", emoji: "📄", language: c.code.language, code: c.code.code, note: "" }] })
            : "";
        return `<article class="va-ex" id="${ids[i]}" style="--c:${color(i)}">
          <header class="va-ex-head"><span class="va-ex-emoji">${esc(c.emoji) || "💡"}</span>
            <div><h3>${esc(c.name)}</h3>${c.oneLiner ? `<p>${esc(c.oneLiner)}</p>` : ""}</div></header>
          <div class="va-ex-text">
            ${box("va-ex-what", "🧐 Nedir?", c.what)}
            ${box("va-ex-analogy", "🏠 Günlük hayattan", c.analogy)}
            ${box("va-ex-tip", "🎯 Dikkat", c.tip)}
          </div>
          ${demo}
        </article>`;
      })
      .join("");
    return index + `<div class="va-ex-list">${cards}</div>`;
  }

  // Şekle oturmayan bilgiler (tanımlar, kurallar, listeler) gruplar halinde. "Terim: açıklama"
  // biçimindeki maddelerde terim kalın gösterilir.
  function details(d) {
    const point = (p) => {
      const m = p.match(/^([^:]{1,60}):\s+(.+)$/s);
      return m ? `<li><strong>${esc(m[1])}:</strong> ${esc(m[2])}</li>` : `<li>${esc(p)}</li>`;
    };
    return `<div class="va-det">${d.groups
      .map(
        (g, i) => `<div class="va-det-group" style="--c:${color(i)}">
          ${g.title ? `<h3 class="va-det-title">${emo(g.emoji)}${esc(g.title)}</h3>` : ""}
          <ul>${g.points.map(point).join("")}</ul></div>`
      )
      .join("")}</div>`;
  }

  const RENDERERS = { mindmap, timeline, process, cycle, comparison, hierarchy, causeEffect, prosCons, stats, code, explainer, details };
  const TYPE_LABELS = {
    mindmap: "Zihin Haritası", timeline: "Zaman Çizelgesi", process: "Süreç", cycle: "Döngü",
    comparison: "Karşılaştırma", hierarchy: "Hiyerarşi", causeEffect: "Neden–Sonuç", prosCons: "Artılar & Eksiler", stats: "Sayılarla", code: "Kod Örnekleri", explainer: "Kavram Anlatımı", details: "Ayrıntılar",
  };

  // ---------- Sayfa ----------

  // Bir hedefteki oynatıcıları durdurur. Aynı sayfada (ör. sohbet akışında)
  // birden çok görsel olabildiği için oynatıcılar hedef başına tutulur.
  function dispose(target) {
    (target.__vaControllers || []).forEach((c) => c.stop());
    target.__vaControllers = [];
  }

  function render(spec, target) {
    const s = spec || {};
    dispose(target);
    animQueue = []; // render eşzamanlı çalıştığı için paylaşılan kuyruk güvenli
    // exSeq sıfırlanmaz: aynı sayfadaki farklı görsellerin bağlantı kimlikleri çakışmasın.
    const summary = (s.summary || [])
      .map((p, i) => `<li style="--c:${color(i)}"><span class="va-sum-num">${i + 1}</span><span>${esc(p)}</span></li>`)
      .join("");
    const concepts = (s.keyConcepts || [])
      .map(
        (k, i) => `<div class="va-concept" style="--c:${color(i)}"><div class="va-concept-icon">${esc(k.emoji) || "🔑"}</div>
        <div><div class="va-concept-term">${esc(k.term)}</div><div class="va-concept-def">${esc(k.definition)}</div></div></div>`
      )
      .join("");
    const tocId = `va-sec-${exSeq++}-`;
    const visuals = (s.visuals || [])
      .map((v, i) => {
        const fn = RENDERERS[v.type];
        if (!fn) return "";
        let body;
        try { body = fn(v.data); } catch (e) { body = `<p class="va-error">Bu görsel çizilemedi.</p>`; }
        return `<section class="va-card va-visual va-type-${v.type}" id="${tocId}${i}">
          <div class="va-visual-head"><span class="va-badge">${TYPE_LABELS[v.type]}</span><h2>${esc(v.title)}</h2></div>
          ${v.caption ? `<p class="va-caption">${esc(v.caption)}</p>` : ""}${body}</section>`;
      })
      .join("");
    // Uzun sayfalarda bölümlere hızlı geçiş.
    const toc = (s.visuals || []).length >= 5
      ? `<nav class="va-card va-toc"><h2 class="va-sec-title">İçindekiler</h2><ul>${s.visuals
          .map((v, i) => `<li><a href="#${tocId}${i}">${esc(v.title || TYPE_LABELS[v.type])}</a></li>`)
          .join("")}</ul></nav>`
      : "";

    target.innerHTML = `<article class="va-root">
      <header class="va-hero"><div class="va-hero-emoji" aria-hidden="true">${esc(s.emoji || "✨")}</div>
        <div><h1>${esc(s.title)}</h1>${s.tldr ? `<p class="va-tldr"><strong>Kısaca:</strong> ${esc(s.tldr)}</p>` : ""}</div></header>
      ${summary ? `<section class="va-card"><h2 class="va-sec-title">📌 Ana Fikirler</h2><ol class="va-summary">${summary}</ol></section>` : ""}
      ${toc}
      ${visuals}
      ${concepts ? `<section class="va-card"><h2 class="va-sec-title">🔑 Anahtar Kavramlar</h2><div class="va-concepts">${concepts}</div></section>` : ""}
      ${s.takeaway ? `<section class="va-takeaway"><div aria-hidden="true">💡</div><p>${esc(s.takeaway)}</p></section>` : ""}
    </article>`;
    attachCopy(target);
    // Sayfa içi bağlantılar adres çubuğunu değiştirmesin (sohbet adresi #sohbet=... orada tutulur).
    target.querySelectorAll('.va-toc a, .va-ex-index a').forEach((a) => {
      a.addEventListener("click", (e) => {
        const el = document.getElementById(a.getAttribute("href").slice(1));
        if (!el) return;
        e.preventDefault();
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
    target.querySelectorAll(".va-anim").forEach((el) => {
      const data = animQueue[+el.dataset.anim];
      if (data) target.__vaControllers.push(initAnim(el, data));
    });
    animQueue = [];
  }

  // Yazdırırken (PDF) yatay kayan geniş görseller sayfadan taşmasın: sayfa genişliğine orantılı küçült.
  const PRINT_WIDTH = 640; // A4, 12 mm kenar boşluğu ve kart iç boşluğu düşülünce kalan genişlik (px)
  window.addEventListener("beforeprint", () => {
    document.querySelectorAll(".va-scroll > *").forEach((el) => {
      const w = el.scrollWidth;
      if (w > PRINT_WIDTH) el.style.zoom = String(PRINT_WIDTH / w);
    });
  });
  window.addEventListener("afterprint", () => {
    document.querySelectorAll(".va-scroll > *").forEach((el) => { el.style.zoom = ""; });
  });

  window.VisualizeAnything = { render, dispose };
})();
