// Modelin döndürdüğü metni JSON'a çevirir ve çizim motorunun güvenle
// kullanabileceği bir şekle sokar. Hangi sağlayıcı kullanılırsa kullanılsın
// ya da JSON'u Claude Code yazmış olsun, hepsi buradan geçer.

export const VISUAL_TYPES = [
  "mindmap",
  "timeline",
  "process",
  "cycle",
  "comparison",
  "hierarchy",
  "causeEffect",
  "prosCons",
  "stats",
  "code",
  "explainer",
  "details",
];

// Bir sayfadaki en fazla görsel sayısı. Uzun metinler bölüm bölüm, çok sayıda görselle anlatılır.
const MAX_VISUALS = 80;

const ANIM_LAYOUTS = ["tree", "row", "circle", "free"];

/** Model bazen JSON'u ``` içine alır ya da önüne/arkasına yazı ekler. */
export function extractJson(raw) {
  if (typeof raw !== "string") throw new Error("Modelden metin yanıtı gelmedi.");
  let text = raw.trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) text = fenced[1].trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("Model yanıtında JSON bulunamadı.");
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch (err) {
    throw new Error(`Model geçersiz JSON döndürdü: ${err.message}`);
  }
}

const str = (v, max = 800) => (typeof v === "string" ? v.trim().slice(0, max) : v == null ? "" : String(v).slice(0, max));
const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const strList = (v, max) => arr(v, max).map((x) => str(x)).filter(Boolean);

// Kodda baştaki girintiyi korumak gerekir, bu yüzden str() yerine bu kullanılır.
function cleanCode(v) {
  if (typeof v !== "string") return "";
  return v
    .replace(/\r\n/g, "\n")
    .replace(/^\s*```[\w+-]*\n?/, "")
    .replace(/\n?```\s*$/, "")
    .replace(/^\n+/, "")
    .replace(/\s+$/, "")
    .slice(0, 8000);
}

const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
const clampPct = (v) => (typeof v === "number" && Number.isFinite(v) ? Math.min(96, Math.max(4, v)) : undefined);

// { anahtar: değer } nesnesini, değerleri kısa metin olacak şekilde temizler.
function strMap(v, maxKeys, keep = () => true) {
  const out = {};
  if (!isObj(v)) return out;
  for (const [k, val] of Object.entries(v).slice(0, maxKeys)) {
    const key = str(k, 40);
    if (key && keep(key)) out[key] = str(val, 80);
  }
  return out;
}

function normCodeObj(c) {
  if (typeof c === "string") return cleanCode(c) ? { language: "", code: cleanCode(c) } : null;
  if (!isObj(c)) return null;
  const code = cleanCode(c.code);
  return code ? { language: str(c.language, 20).toLowerCase(), code } : null;
}

// Canlandırma: düğümler (kutular), adımlar ve her adımda olanlar.
// Var olmayan düğümlere ya da kod satırlarına yapılan başvurular atılır.
function normAnimation(a, codeObj) {
  if (!isObj(a)) return null;
  const seen = new Set();
  const nodes = arr(a.nodes, 10)
    .map((n) => ({
      id: str(n?.id, 40),
      label: str(n?.label, 40),
      emoji: str(n?.emoji, 16),
      parent: n?.parent ? str(n.parent, 40) : "",
      x: clampPct(n?.x),
      y: clampPct(n?.y),
    }))
    .filter((n) => n.id && !seen.has(n.id) && seen.add(n.id));
  if (nodes.length === 0) return null;

  const ok = (id) => seen.has(id);
  const lineCount = codeObj ? codeObj.code.split("\n").length : 0;
  const state = strMap(a.state, 6);

  const steps = arr(a.steps, 14)
    .map((s) => ({
      say: str(s?.say, 300),
      lines: arr(s?.lines, 40).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= lineCount),
      active: strList(s?.active, 10).filter(ok),
      dim: strList(s?.dim, 10).filter(ok),
      move: arr(s?.move, 6)
        .map((m) => ({ from: str(m?.from, 40), to: str(m?.to, 40), label: str(m?.label, 40) }))
        .filter((m) => ok(m.from) && ok(m.to) && m.from !== m.to),
      set: strMap(s?.set, 6),
      notes: strMap(s?.notes, 10, ok),
      screen: str(s?.screen, 240),
    }))
    .filter((s) => s.say);
  if (steps.length === 0) return null;
  // Adımlarda ilk kez değer alan state'ler de panelde baştan görünsün.
  steps.forEach((s) => Object.keys(s.set).forEach((k) => { if (!(k in state)) state[k] = "–"; }));

  return {
    layout: ANIM_LAYOUTS.includes(a.layout) ? a.layout : "row",
    nodes,
    links: arr(a.links, 12).map((l) => ({ from: str(l?.from, 40), to: str(l?.to, 40) })).filter((l) => ok(l.from) && ok(l.to)),
    state,
    steps,
  };
}

function normConcept(c) {
  const code = normCodeObj(c?.code);
  return {
    name: str(c?.name ?? c?.title, 80),
    emoji: str(c?.emoji, 16),
    oneLiner: str(c?.oneLiner, 200),
    what: str(c?.what, 700),
    analogy: str(c?.analogy, 500),
    tip: str(c?.tip, 500),
    code,
    animation: normAnimation(c?.animation, code),
  };
}

function normStep(s) {
  return { title: str(s?.title ?? s?.label), description: str(s?.description), emoji: str(s?.emoji, 16) };
}

function normTree(node, depth) {
  return {
    label: str(node?.label ?? node?.title),
    emoji: str(node?.emoji, 16),
    children: depth >= 4 ? [] : arr(node?.children, 10).map((c) => normTree(c, depth + 1)).filter((c) => c.label),
  };
}

function normData(type, d = {}) {
  switch (type) {
    case "mindmap":
      return {
        center: str(d.center),
        branches: arr(d.branches, 9)
          .map((b) => ({ label: str(b?.label), emoji: str(b?.emoji, 16), children: strList(b?.children, 7) }))
          .filter((b) => b.label),
      };
    case "timeline":
      return {
        events: arr(d.events, 60)
          .map((e) => ({ date: str(e?.date, 60), title: str(e?.title), description: str(e?.description), emoji: str(e?.emoji, 16) }))
          .filter((e) => e.title || e.date),
      };
    case "process":
    case "cycle":
      return { steps: arr(d.steps, 14).map(normStep).filter((s) => s.title) };
    case "comparison":
      return {
        columns: arr(d.columns, 5)
          .map((c) => ({ title: str(c?.title), emoji: str(c?.emoji, 16), points: strList(c?.points, 20) }))
          .filter((c) => c.title),
      };
    case "hierarchy":
      return { root: normTree(d.root, 0) };
    case "causeEffect":
      return { causes: strList(d.causes, 10), center: str(d.center), effects: strList(d.effects, 10) };
    case "prosCons":
      return { pros: strList(d.pros, 20), cons: strList(d.cons, 20) };
    case "stats":
      return {
        items: arr(d.items, 24)
          .map((i) => ({ value: str(i?.value, 40), label: str(i?.label), emoji: str(i?.emoji, 16) }))
          .filter((i) => i.value),
      };
    case "code":
      return {
        snippets: arr(d.snippets, 30)
          .map((c) => ({
            title: str(c?.title),
            emoji: str(c?.emoji, 16),
            language: str(c?.language, 20).toLowerCase(),
            // Model bazen kodu ``` içine alır; çitleri temizle, sondaki boşlukları at.
            code: cleanCode(c?.code),
            note: str(c?.note),
          }))
          .filter((c) => c.code),
      };
    case "explainer":
      return { concepts: arr(d.concepts, 40).map(normConcept).filter((c) => c.name) };
    case "details":
      return {
        groups: arr(d.groups, 30)
          .map((g) => ({ title: str(g?.title), emoji: str(g?.emoji, 16), points: strList(g?.points, 40) }))
          .filter((g) => g.title || g.points.length),
      };
    default:
      return {};
  }
}

function isEmpty(type, data) {
  switch (type) {
    case "mindmap": return data.branches.length === 0;
    case "timeline": return data.events.length === 0;
    case "process":
    case "cycle": return data.steps.length === 0;
    case "comparison": return data.columns.length === 0;
    case "hierarchy": return !data.root.label;
    case "causeEffect": return !data.center && data.causes.length === 0 && data.effects.length === 0;
    case "prosCons": return data.pros.length === 0 && data.cons.length === 0;
    case "stats": return data.items.length === 0;
    case "code": return data.snippets.length === 0;
    case "explainer": return data.concepts.length === 0;
    case "details": return data.groups.length === 0;
    default: return true;
  }
}

/** Görselleştirme JSON'unu temizler; bozuk ya da bilinmeyen parçaları atar. */
export function normalizeSpec(spec) {
  if (!spec || typeof spec !== "object") throw new Error("Görselleştirme verisi bir JSON nesnesi olmalı.");
  const visuals = arr(spec.visuals, MAX_VISUALS)
    .filter((v) => VISUAL_TYPES.includes(v?.type))
    .map((v) => ({ type: v.type, title: str(v.title), caption: str(v.caption), data: normData(v.type, v.data) }))
    .filter((v) => !isEmpty(v.type, v.data));

  return {
    title: str(spec.title) || "Görsel Özet",
    emoji: str(spec.emoji, 16) || "✨",
    tldr: str(spec.tldr, 600),
    summary: strList(spec.summary, 10),
    keyConcepts: arr(spec.keyConcepts, 40)
      .map((k) => ({ term: str(k?.term), emoji: str(k?.emoji, 16), definition: str(k?.definition) }))
      .filter((k) => k.term),
    visuals,
    takeaway: str(spec.takeaway, 600),
  };
}
