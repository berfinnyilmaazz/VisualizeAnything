# 🧠 VisualizeAnything

**Okumak yerine gör.** Görsel cevap veren bir sohbet botu. Bir yazı yapıştırın ya da bir konu sorun; cevap olarak düz metin değil, tek bakışta anlaşılan görsel bir sayfa gelir. Sonra "şunu daha basit anlat" diyerek görseli birlikte geliştirebilirsiniz.

Uzun paragrafları takip etmekte zorlanan, görerek daha iyi anlayan insanlar için yapıldı.

| Metnin yapısı | Çizilen görsel |
|---|---|
| Birçok alt konusu olan bir başlık | 🕸️ Zihin haritası |
| Tarihler, olaylar | 📅 Zaman çizelgesi |
| Sırayla yapılan adımlar | ➡️ Süreç |
| Kendini tekrar eden süreçler | 🔄 Döngü |
| Yan yana konan seçenekler | ⚖️ Karşılaştırma |
| Sınıflandırmalar, parça-bütün ilişkisi | 🌳 Hiyerarşi |
| Nedenler ve sonuçlar | 💥 Neden–sonuç |
| Lehte ve aleyhte argümanlar | 👍👎 Artılar & eksiler |
| Önemli sayılar | 🔢 Sayılarla |
| Anlaşılması gereken kavramlar (ders, mülakat notu, bilim, "nasıl çalışır?") | 🎬 Kavram anlatımı + canlandırma |
| Sadece kod parçaları | 💻 Kod örnekleri (renklendirilmiş, kopyalanabilir) |

### 🎬 Kavram anlatımı

Bir kavramın adını görmek onu anlamak demek değil. Bu yüzden zor kavramların her biri bir kartta anlatılır:

- **Nedir?** Jargonsuz, sade bir açıklama.
- **Günlük hayattan:** Aynı şekilde işleyen tanıdık bir durum.
- **Dikkat:** Sık yapılan hata ya da mülakatta beklenen cevap.
- **Canlandırma:** Kavram adım adım *çalışırken* gösterilir. Kutular (component'ler, aşamalar) arasında veri paketleri hareket eder, state değerleri değişip parlar, "Ekranda" paneli kullanıcının gördüğünü gösterir. Teknik konularda yanda kod durur ve o an çalışan satır vurgulanır. Oynat / Durdur / İleri / Geri düğmeleri vardır; kart ekrana gelince kendiliğinden oynar.

Teknik olmayan konularda da çalışır: fotosentez örneğinde ışık, su ve CO₂ yaprağa akar, glikoz ve oksijen çıkar.

Her sayfada ayrıca **tek cümlelik özet**, **ana fikirler**, **anahtar kavramlar** ve akılda kalacak **tek bir cümle** bulunur.

Örnekler: [`examples/ornek-fotosentez.html`](examples/ornek-fotosentez.html) · [`examples/tum-gorsel-turleri.html`](examples/tum-gorsel-turleri.html) (dosyayı indirip tarayıcıda açın).

---

## Kurulum

Gereken: [Node.js](https://nodejs.org) 20.12 veya üstü ve bir yapay zekâ API anahtarı.

```bash
git clone <bu-reponun-adresi>
cd VisualizeAnything
npm install
cp .env.example .env      # Windows: copy .env.example .env
```

`.env` dosyasını açın ve **bir** sağlayıcının anahtarını girin:

| Sağlayıcı | Ayar | Anahtar nereden alınır? |
|---|---|---|
| Claude (Anthropic) | `ANTHROPIC_API_KEY=...` | https://console.anthropic.com |
| OpenAI | `OPENAI_API_KEY=...` | https://platform.openai.com |
| Google Gemini | `GEMINI_API_KEY=...` | https://aistudio.google.com/apikey |
| Ollama (ücretsiz, yerel) | `OPENAI_BASE_URL=http://localhost:11434/v1` ve `OPENAI_MODEL=llama3.1` | Anahtar gerekmez |
| Claude Code (kendi Claude aboneliğiniz) | Hiçbir şey girmeyin. `claude` komutu kuruluysa otomatik kullanılır (ya da `AI_PROVIDER=claude-code`) | Anahtar gerekmez, `claude` ile giriş yaptığınız hesap kullanılır |

OpenRouter, Groq, DeepSeek gibi **OpenAI uyumlu** servisler de `OPENAI_BASE_URL` ile çalışır. Örnekler `.env.example` içinde. Model adını değiştirmek için `ANTHROPIC_MODEL`, `OPENAI_MODEL` ya da `GEMINI_MODEL` ayarını kullanın.

Sonra:

```bash
npm start
```

ve tarayıcıda **http://localhost:3000** adresini açın.

> 🔒 API anahtarınız yalnızca kendi bilgisayarınızdaki `.env` dosyasında durur ve sadece sizin seçtiğiniz sağlayıcıya gönderilir. `.env`, `.gitignore` içinde olduğu için git'e yüklenmez.

## Kullanım

Alttaki kutuya yazın ve **Enter**'a basın (yeni satır için **Shift+Enter**). Kutuya üç tür şey yazabilirsiniz:

| Ne yazarsınız? | Ne olur? |
|---|---|
| Bir metin (makale, ders notu, rapor) ya da 📎 ile `.txt` / `.md` dosyası | Metin özetlenir ve görselleştirilir |
| Bir soru ya da konu: *"Fotosentez nasıl çalışır?"* | Konu görsel olarak anlatılır |
| Önceki görselle ilgili bir istek: *"Hooks kısmını daha basit anlat"*, *"Redux'a kod örneği ekle"* | Görsel, isteğe göre güncellenmiş haliyle yeniden gelir |

Her görselin üstünde **↗ Yeni sekmede aç** (oradan yazdırabilir ya da PDF'e çevirebilirsiniz) ve **⬇ HTML indir** (internet olmadan açılan tek dosya) düğmeleri var.

### 🗂️ Geçmiş

Bütün sohbetler sol panelde, tarihe göre gruplanmış olarak durur. Arayabilir, ✏️ ile yeniden adlandırabilir, 🗑️ ile silebilirsiniz. Eski bir sohbeti açıp kaldığınız yerden devam edebilirsiniz.

Geçmiş tarayıcıda değil, **bilgisayarınızda** `data/chats/` klasöründe her sohbet için bir JSON dosyası olarak saklanır. Tarayıcı verisini temizlemek geçmişi silmez. Yedeklemek için bu klasörü kopyalamanız yeterli. Konumu `.env` içindeki `DATA_DIR` ile değiştirebilirsiniz. Klasör `.gitignore` içinde olduğu için git'e yüklenmez.

> ⚠️ Uygulama varsayılan olarak yalnızca kendi bilgisayarınızdan açılır (`127.0.0.1`). `HOST=0.0.0.0` yaparsanız aynı ağdaki herkes geçmişinizi görebilir ve sizin API anahtarınızla istek gönderebilir.

## Claude Code ile kullanım (API anahtarı gerekmez)

[Claude Code](https://claude.com/claude-code) kullanıyorsanız, repo klasöründe şunu yazmanız yeterli:

```
/visualize <metin ya da dosya yolu>
```

Bu durumda özetlemeyi Claude Code'un kendisi yapar. Sonuç `output/` klasörüne HTML olarak kaydedilir, tarayıcıda açılır ve **web uygulamasındaki geçmişe de eklenir**. Böylece uygulamayı açıp o görsel üzerinden sohbete devam edebilirsiniz. Komut tanımı: [`.claude/skills/visualize/SKILL.md`](.claude/skills/visualize/SKILL.md).

Elinizde hazır bir görselleştirme JSON'u varsa, doğrudan çizdirebilirsiniz:

```bash
node cli/render.js examples/ornek-fotosentez.json --open             # sadece çiz ve aç
node cli/render.js examples/ornek-fotosentez.json --history          # geçmişe de ekle
```

## Nasıl çalışır?

```
metin ─► yapay zekâ (prompts/visualize-system.md kurallarıyla)
      ─► görselleştirme JSON'u ─► src/normalize.js (temizlik ve doğrulama)
      ─► public/renderer.js + renderer.css (çizim) ─► sayfa / HTML dosyası
```

- Yapay zekâ HTML ya da resim üretmez. Yalnızca **yapılandırılmış bir JSON** döndürür, çizimi her zaman aynı motor yapar. Böylece hangi sağlayıcıyı kullanırsanız kullanın sonuç tutarlı ve okunaklı olur.
- Web uygulaması ve `/visualize` komutu **aynı kuralları** ([`prompts/visualize-system.md`](prompts/visualize-system.md)) ve **aynı çizim motorunu** kullanır.

```
├── server.js                  Web sunucusu (bağımlılıksız Node http) ve sohbet API'si
├── prompts/visualize-system.md  Yapay zekâya verilen talimat ve JSON şeması
├── src/
│   ├── providers.js           Claude / OpenAI / Gemini bağlantıları
│   ├── normalize.js           Model çıktısını ayrıştırma ve temizleme
│   ├── history.js             Sohbet geçmişi (data/chats/*.json)
│   └── buildHtml.js           Tek parça HTML dışa aktarma
├── public/
│   ├── index.html, app.js, app.css   Sohbet arayüzü ve geçmiş paneli
│   └── renderer.js, renderer.css     Çizim motoru ve canlandırma oynatıcısı
├── cli/render.js              JSON → HTML komut satırı aracı (--history ile geçmişe ekler)
├── data/chats/                Sohbet geçmişi (git'e gönderilmez)
├── examples/                  Örnek JSON ve HTML çıktıları
└── .claude/skills/visualize/  Claude Code /visualize komutu
```

## Katkı

Yeni bir görsel türü eklemek için:
1. `prompts/visualize-system.md` dosyasına türü ve `data` şemasını ekleyin.
2. `src/normalize.js` içindeki `VISUAL_TYPES`, `normData` ve `isEmpty` kısımlarını güncelleyin.
3. `public/renderer.js` içine bir çizim fonksiyonu yazın ve `RENDERERS` ile `TYPE_LABELS` listelerine ekleyin.
4. `examples/tum-gorsel-turleri.json` dosyasına bir örnek ekleyip `node cli/render.js examples/tum-gorsel-turleri.json --open` ile kontrol edin.

---

### English

**VisualizeAnything** is a chatbot that answers with visuals: paste a text or ask about a topic, then refine the result in follow-up messages ("explain hooks more simply"). All chats are kept in a history sidebar and stored on your own disk (`data/chats/`). It turns any text into a visual summary (mind map, timeline, process, cycle, comparison, hierarchy, cause–effect, pros/cons, key stats, code examples) for visual thinkers. Hard concepts get explainer cards with a plain explanation, an everyday analogy and a step-by-step animation (data moving between boxes, state changing, the running code line highlighted). Bring your own API key (Claude, OpenAI, Gemini, or any OpenAI-compatible endpoint such as Ollama): `npm install`, copy `.env.example` to `.env`, add a key, then `npm start` and open http://localhost:3000. Summaries are written in the language of the input text. Claude Code users can run `/visualize <text or file>` with no API key.
