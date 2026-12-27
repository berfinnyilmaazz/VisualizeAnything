(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const thread = $("thread");
  const input = $("input");
  const sendBtn = $("send");
  const chatList = $("chat-list");
  const VA = window.VisualizeAnything;

  const state = {
    chats: [],        // geçmiş listesi (özet bilgiler)
    current: null,    // açık sohbet (tüm mesajlarıyla) ya da null (yeni sohbet)
    sending: false,
    maxChars: 150000,
    filter: "",
  };

  // ---------- Yardımcılar ----------

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  async function api(url, options = {}) {
    const res = await fetch(url, {
      ...options,
      headers: options.body ? { "content-type": "application/json" } : undefined,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || `Sunucu hatası (${res.status})`);
    return body;
  }

  const timeFmt = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit" });
  const dateFmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  function when(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toDateString() === new Date().toDateString() ? timeFmt.format(d) : dateFmt.format(d);
  }

  function groupOf(iso) {
    const d = new Date(iso), now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const day = 86400000;
    if (d >= startOfToday) return "Bugün";
    if (d >= startOfToday - day) return "Dün";
    if (d >= startOfToday - 7 * day) return "Son 7 gün";
    if (d >= startOfToday - 30 * day) return "Son 30 gün";
    return "Daha eski";
  }

  function scrollToBottom() {
    thread.scrollTop = thread.scrollHeight;
  }

  // Açık sohbet adres çubuğunda tutulur; sayfa yenilenince aynı sohbet açılır.
  function setHash(id) {
    const target = location.pathname + location.search + (id ? `#sohbet=${id}` : "");
    if (location.pathname + location.search + location.hash !== target) history.replaceState(null, "", target);
  }

  // ---------- Geçmiş listesi ----------

  async function loadChats() {
    try {
      state.chats = (await api("/api/chats")).chats;
    } catch (err) {
      state.chats = [];
      console.error(err);
    }
    renderChatList();
  }

  function renderChatList() {
    chatList.textContent = "";
    const q = state.filter.toLocaleLowerCase("tr-TR");
    const items = state.chats.filter((c) => !q || (c.title || "").toLocaleLowerCase("tr-TR").includes(q));
    if (items.length === 0) {
      chatList.appendChild(el("div", "empty-list", state.chats.length
        ? "Aramayla eşleşen sohbet yok."
        : "Henüz bir görselleştirme yok. İlk metninizi gönderdiğinizde burada saklanacak."));
      return;
    }
    let lastGroup = "";
    for (const c of items) {
      const g = groupOf(c.updatedAt);
      if (g !== lastGroup) {
        chatList.appendChild(el("div", "group-label", g));
        lastGroup = g;
      }
      const item = el("a", "chat-item" + (state.current && state.current.id === c.id ? " active" : ""));
      item.href = `#sohbet=${c.id}`;
      item.title = `${c.title} · ${c.count} görsel`;
      item.append(el("span", "ci-title", c.title || "Adsız"));
      const actions = el("span", "ci-actions");
      const ren = el("button", "", "Ad");
      ren.title = "Yeniden adlandır";
      const del = el("button", "del", "Sil");
      del.title = "Sil";
      actions.append(ren, del);
      item.appendChild(actions);

      item.addEventListener("click", (e) => {
        e.preventDefault();
        if (e.target === ren) return renameChat(c);
        if (e.target === del) return deleteChat(c);
        openChat(c.id);
        closeSidebar();
      });
      chatList.appendChild(item);
    }
  }

  async function renameChat(c) {
    const title = prompt("Sohbetin yeni adı:", c.title);
    if (!title || !title.trim()) return;
    try {
      await api(`/api/chats/${encodeURIComponent(c.id)}`, { method: "PATCH", body: JSON.stringify({ title }) });
      if (state.current && state.current.id === c.id) {
        state.current.title = title.trim();
        $("chat-title").textContent = state.current.title;
      }
      await loadChats();
    } catch (err) {
      alert(err.message);
    }
  }

  async function deleteChat(c) {
    if (!confirm(`"${c.title}" sohbeti ve içindeki tüm görseller kalıcı olarak silinsin mi?`)) return;
    try {
      await api(`/api/chats/${encodeURIComponent(c.id)}`, { method: "DELETE" });
      if (state.current && state.current.id === c.id) startNewChat();
      await loadChats();
    } catch (err) {
      alert(err.message);
    }
  }

  // ---------- Sohbet akışı ----------

  function clearThread() {
    thread.querySelectorAll(".viz").forEach((v) => VA.dispose(v));
    thread.textContent = "";
  }

  function renderWelcome() {
    const w = el("div", "welcome");
    w.append(
      el("h2", "", "Neyi anlamak istiyorsun?"),
      el("p", "", "Uzun bir yazı yapıştır ya da bir konu sor. Ana fikirleri ve bağlantıları tek sayfada, görerek takip edebileceğin hale getiririm. Sonra istediğin kısmı birlikte sadeleştiririz."),
    );
    const examples = [
      ["Konu", "React'te prop drilling nedir, Context API onu nasıl çözer?"],
      ["Süreç", "Fotosentez nasıl çalışır?"],
      ["Karşılaştırma", "TCP ile UDP arasındaki farklar nelerdir?"],
      ["Metin", ""],
    ];
    const grid = el("div", "suggestions");
    for (const [title, text] of examples) {
      const s = el("button", "suggestion");
      s.type = "button";
      s.append(el("span", "", text || "Bir makale, ders notu ya da rapor yapıştır, veya dosya yükle"), el("small", "", title));
      s.addEventListener("click", () => {
        if (text) input.value = text;
        input.focus();
        autosize();
      });
      grid.appendChild(s);
    }
    w.appendChild(grid);
    thread.appendChild(w);
  }

  function addUserMessage(text, at) {
    const row = el("div", "msg msg-user");
    const wrap = el("div", "user-wrap");
    const bubble = el("div", "bubble", text);
    wrap.appendChild(bubble);
    const long = text.length > 600 || text.split("\n").length > 7;
    if (long) {
      bubble.classList.add("clamped");
      const more = el("button", "bubble-more", "Devamını göster ▾");
      more.type = "button";
      more.addEventListener("click", () => {
        const open = bubble.classList.toggle("clamped");
        more.textContent = open ? "Devamını göster ▾" : "Daralt ▴";
      });
      wrap.appendChild(more);
    }
    if (at) wrap.appendChild(el("div", "msg-time", when(at)));
    row.appendChild(wrap);
    thread.appendChild(row);
    return row;
  }

  function botShell() {
    const row = el("div", "msg msg-bot");
    const head = el("div", "bot-head");
    row.appendChild(head);
    thread.appendChild(row);
    return { row, head };
  }

  function addBotMessage(msg) {
    const { row, head } = botShell();
    const meta = [msg.model, when(msg.at)].filter(Boolean).join(" · ");
    head.appendChild(el("span", "bot-meta", meta || "VisualizeAnything"));
    head.appendChild(el("div", "spacer"));
    const openBtn = el("button", "mini-btn", "Yeni sekmede aç");
    const dlBtn = el("button", "mini-btn", "HTML indir");
    const pdfBtn = el("button", "mini-btn", "PDF indir");
    openBtn.type = dlBtn.type = pdfBtn.type = "button";
    openBtn.title = "Görseli tek başına bir sayfa olarak açar.";
    pdfBtn.title = "Görseli açar ve kaydetme penceresini getirir: Hedef olarak \"PDF olarak kaydet\" seçin.";
    openBtn.addEventListener("click", () => exportSpec(msg.spec, "open"));
    dlBtn.addEventListener("click", () => exportSpec(msg.spec, "download"));
    pdfBtn.addEventListener("click", () => exportSpec(msg.spec, "pdf"));
    head.append(openBtn, dlBtn, pdfBtn);
    const viz = el("div", "viz");
    row.appendChild(viz);
    VA.render(msg.spec, viz);
    return row;
  }

  function addLoading() {
    const { row, head } = botShell();
    const line = el("div", "loading-row");
    const dots = el("span", "dots");
    dots.append(el("span"), el("span"), el("span"));
    const label = el("span", "", "Metin okunuyor…");
    line.append(dots, label);
    head.appendChild(line);
    const steps = ["Metin okunuyor…", "Ana fikirler çıkarılıyor…", "Kavramlar açıklanıyor…", "Canlandırmalar hazırlanıyor…", "Çiziliyor… Uzun metinlerde bu birkaç dakika sürebilir."];
    let i = 0;
    const timer = setInterval(() => {
      i = Math.min(i + 1, steps.length - 1);
      label.textContent = steps[i];
    }, 5000);
    return { row, stop: () => clearInterval(timer) };
  }

  function addError(message, retry) {
    const row = el("div", "msg msg-bot");
    const card = el("div", "error-card");
    card.append(el("span", "", message));
    const b = el("button", "mini-btn", "Tekrar dene");
    b.type = "button";
    b.addEventListener("click", () => {
      row.remove();
      retry();
    });
    card.appendChild(b);
    row.appendChild(card);
    thread.appendChild(row);
  }

  function renderThread() {
    clearThread();
    const chat = state.current;
    $("chat-title").textContent = chat ? chat.title : "Yeni sohbet";
    document.title = chat ? `${chat.title} · VisualizeAnything` : "VisualizeAnything";
    if (!chat || chat.messages.length === 0) {
      renderWelcome();
      return;
    }
    for (const m of chat.messages) {
      if (m.role === "user") addUserMessage(m.text, m.at);
      else if (m.spec) addBotMessage(m);
    }
    // Son kullanıcı mesajının başına kaydır: yeni görselin başı görünsün.
    const users = thread.querySelectorAll(".msg-user");
    const last = users[users.length - 1];
    thread.scrollTop = last ? last.offsetTop - 12 : 0;
  }

  async function openChat(id) {
    if (state.sending) return;
    try {
      state.current = await api(`/api/chats/${encodeURIComponent(id)}`);
      setHash(id);
    } catch (err) {
      state.current = null;
      setHash(null);
    }
    renderThread();
    renderChatList();
  }

  function startNewChat() {
    if (state.sending) return;
    state.current = null;
    setHash(null);
    renderThread();
    renderChatList();
    input.focus();
  }

  // ---------- Gönderme ----------

  async function send(text) {
    text = (text ?? input.value).trim();
    if (!text || state.sending) return;
    if (text.length > state.maxChars) {
      alert(`Metin çok uzun (${text.length} karakter). Sınır: ${state.maxChars}.`);
      return;
    }
    state.sending = true;
    sendBtn.disabled = true;
    input.value = "";
    autosize();

    if (!state.current || state.current.messages.length === 0) clearThread();
    const userRow = addUserMessage(text);
    const loading = addLoading();
    thread.scrollTop = userRow.offsetTop - 12;

    try {
      const body = await api("/api/chat", {
        method: "POST",
        body: JSON.stringify({ chatId: state.current ? state.current.id : null, text }),
      });
      loading.stop();
      loading.row.remove();
      userRow.remove();
      if (!state.current || state.current.id !== body.chat.id) {
        state.current = { ...body.chat, messages: [] };
      }
      state.current.title = body.chat.title;
      state.current.messages.push(...body.messages);
      const [u, a] = body.messages;
      const shownUser = addUserMessage(u.text, u.at);
      addBotMessage(a);
      thread.scrollTop = shownUser.offsetTop - 12;
      $("chat-title").textContent = state.current.title;
      document.title = `${state.current.title} · VisualizeAnything`;
      setHash(state.current.id);
      await loadChats();
    } catch (err) {
      loading.stop();
      loading.row.remove();
      userRow.remove();
      addUserMessage(text);
      addError(err.message, () => {
        // Kaydedilmemiş mesajı akıştan kaldırıp yeniden gönder.
        const rows = thread.querySelectorAll(".msg-user");
        if (rows.length) rows[rows.length - 1].remove();
        send(text);
      });
      scrollToBottom();
    } finally {
      state.sending = false;
      sendBtn.disabled = false;
      updateCount();
    }
  }

  async function exportSpec(spec, mode) {
    // Yeni sekme açılışı tarayıcı engeline takılmasın diye pencereyi hemen aç.
    const win = mode === "open" || mode === "pdf" ? window.open("", "_blank") : null;
    try {
      const res = await fetch("/api/export", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ spec }),
      });
      if (!res.ok) throw new Error("HTML oluşturulamadı.");
      let blob = await res.blob();
      if (mode === "pdf") {
        // Sayfa çizilince yazdırma penceresi kendiliğinden açılsın. Sekme başlığı PDF dosya adı olur.
        const name = JSON.stringify(spec.title || "Görsel özet").replace(/</g, "\\u003c");
        const auto = `<script>document.title=${name};addEventListener("load",()=>setTimeout(()=>print(),600));<\/script>`;
        blob = new Blob([(await blob.text()).replace(/<\/body>(?![\s\S]*<\/body>)/i, auto + "</body>")], { type: "text/html" });
      }
      const url = URL.createObjectURL(blob);
      if (win) {
        win.location.href = url;
      } else {
        const a = document.createElement("a");
        a.href = url;
        a.download = (spec.title || "gorsel-ozet").replace(/[\\/:*?"<>|]+/g, "-") + ".html";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      }
    } catch (err) {
      if (win) win.close();
      alert(err.message);
    }
  }

  // ---------- Yazı kutusu ----------

  function autosize() {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, window.innerHeight * 0.4) + "px";
    updateCount();
  }

  function updateCount() {
    const n = input.value.length;
    const c = $("count");
    c.textContent = n ? `${n.toLocaleString("tr-TR")} karakter` : "";
    c.classList.toggle("over", n > state.maxChars);
    sendBtn.disabled = state.sending || !input.value.trim();
  }

  input.addEventListener("input", autosize);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      send();
    }
  });
  $("composer").addEventListener("submit", (e) => {
    e.preventDefault();
    send();
  });
  $("file").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    input.value = await f.text();
    e.target.value = "";
    autosize();
    input.focus();
  });

  // ---------- Kenar çubuğu ----------

  // Geniş ekranda panel daraltılır (tercih hatırlanır); dar ekranda üstte açılan çekmecedir.
  const narrow = window.matchMedia("(max-width: 900px)");
  const app = $("app");

  function setCollapsed(on) {
    app.classList.toggle("collapsed", on);
    try { localStorage.setItem("va.sidebarCollapsed", on ? "1" : "0"); } catch {}
  }
  function openSidebar() {
    if (narrow.matches) {
      $("sidebar").classList.add("open");
      $("backdrop").hidden = false;
    } else {
      setCollapsed(false);
    }
  }
  function closeSidebar() {
    $("sidebar").classList.remove("open");
    $("backdrop").hidden = true;
  }
  function toggleSidebar() {
    if (narrow.matches) {
      if ($("sidebar").classList.contains("open")) closeSidebar();
      else openSidebar();
    } else {
      setCollapsed(!app.classList.contains("collapsed"));
    }
  }

  try { if (localStorage.getItem("va.sidebarCollapsed") === "1") app.classList.add("collapsed"); } catch {}
  $("menu").addEventListener("click", openSidebar);
  $("collapse").addEventListener("click", () => (narrow.matches ? closeSidebar() : setCollapsed(true)));
  $("backdrop").addEventListener("click", closeSidebar);
  narrow.addEventListener("change", closeSidebar);
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "b") {
      e.preventDefault();
      toggleSidebar();
    }
  });
  $("new-chat").addEventListener("click", () => {
    startNewChat();
    closeSidebar();
  });
  $("search").addEventListener("input", (e) => {
    state.filter = e.target.value.trim();
    renderChatList();
  });

  // ---------- Başlangıç ----------

  api("/api/config")
    .then((cfg) => {
      state.maxChars = cfg.maxChars || state.maxChars;
      const p = $("provider");
      p.textContent = cfg.configured
        ? (cfg.provider === "claude-code" ? `Claude Code · ${cfg.model}` : `${cfg.provider} · ${cfg.model}`)
        : "Yapay zekâ bağlantısı yok (.env)";
      p.classList.toggle("warn", !cfg.configured);
    })
    .catch(() => {});

  (async () => {
    await loadChats();
    const m = location.hash.match(/sohbet=([a-z0-9-]+)/);
    if (m) await openChat(m[1]);
    else renderThread();
    autosize();
    input.focus();
  })();
})();
