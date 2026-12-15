---
name: visualize
description: Bir metni özetleyip görsel bir sayfaya (zihin haritası, zaman çizelgesi, süreç, döngü, karşılaştırma, hiyerarşi, neden-sonuç, artı-eksi, sayılar, kod örnekleri, açıklamalı ve canlandırmalı kavram kartları) dönüştürür ve tarayıcıda açar. Kullanıcı bir yazıyı görselleştirmek, görsel özet çıkarmak ya da /visualize demek istediğinde kullan.
argument-hint: "[metin veya dosya yolu]"
---

# /visualize: Metni görsel özete çevir

Bu komut, VisualizeAnything web uygulamasının yaptığı işi API anahtarı olmadan, doğrudan Claude Code içinde yapar. Özetlemeyi ve görsel seçimini sen yaparsın; çizim işini projedeki `cli/render.js` aracı yapar.

Girdi: $ARGUMENTS

## Adımlar

1. **Metni al.**
   - Girdi var olan bir dosya yoluysa (.txt, .md, .pdf vb.) dosyayı oku.
   - Girdi bir URL ise sayfayı getirip ana metni kullan.
   - Girdi boşsa kullanıcıdan görselleştirilecek metni iste ve dur.
   - Aksi halde girdinin kendisi metindir.

2. **Kuralları oku.** `prompts/visualize-system.md` dosyasını oku ve oradaki kurallara ve JSON şemasına birebir uy. Web uygulaması da aynı dosyayı kullanır, bu yüzden iki yolun çıktısı tutarlı olur.

3. **JSON'u yaz.** Metnin yapısını analiz et, uygun görsel türlerini seç ve şemaya uyan JSON'u `output/<kisa-baslik>.json` dosyasına yaz. Dosya adında küçük harf, Türkçe karakter yerine ASCII ve tire kullan (ör. `output/iklim-degisikligi.json`). Metin uzunsa önce bütününü kavra; özet yalnızca ilk bölümü değil, tüm metni yansıtmalı.
   Kaynak metni (dosyadan ya da URL'den okuduysan okuduğun metni, girdi bir soru ya da konuysa onu) aynen `output/<kisa-baslik>.txt` dosyasına yaz. Geçmişte kullanıcı mesajı olarak görünecek.

4. **Çiz, aç ve geçmişe kaydet.** Proje kökünden şunu çalıştır:
   ```
   node cli/render.js output/<kisa-baslik>.json --open --history --source output/<kisa-baslik>.txt
   ```
   Hata verirse mesajı oku, JSON'u düzelt ve tekrar çalıştır. `--history`, görseli web uygulamasının sohbet geçmişine (`data/chats/`) kaydeder; kullanıcı onu `npm start` ile açılan uygulamada sol panelde bulur ve oradan sohbete devam edebilir. Aynı görseli düzeltip yeniden çizdiğinde `--history`'yi tekrar verme, yoksa geçmişte kopyası oluşur.

5. **Kullanıcıya bildir.** Oluşan HTML dosyasının yolunu (tıklanabilir bağlantı olarak), tek cümlelik "Kısaca" özetini ve hangi görselleri neden seçtiğini 1–2 cümleyle yaz; geçmişe kaydedildiğini de belirt. Özetin tamamını sohbete tekrar yazma; görsel sayfada zaten var.

## Kalite kontrolü (JSON'u yazmadan önce)

- Her görsel, metindeki farklı bir yapıyı mı gösteriyor? Aynı bilgi iki görselde tekrar etmesin.
- Etiketler kısa mı (1–5 kelime)? Uzun cümleler görselleri bozar.
- Metinde olmayan tarih, sayı ya da iddia eklemedin mi? (Açıklama, benzetme, kod ve canlandırmalar hariç; onlar metni anlaşılır kılmak için ötesine geçebilir ama doğru olmalı.)
- Kavramlar sadece adıyla listelenmiş mi kaldı? Anlaşılması zor olanlar için `explainer` kartı var mı, ve her canlandırma adımında bir şey hareket ediyor ya da değişiyor mu?
- Canlandırmadaki `lines` numaraları koddaki doğru satırları gösteriyor mu? Boş satırlar da sayılır.
- Çıktı dili, metnin diliyle aynı mı?
