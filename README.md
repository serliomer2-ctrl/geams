# Geams — Sunucusuz Görüntülü Toplantı Platformu

Tarayıcıdan tarayıcıya **gerçek** canlı ses, video ve ekran paylaşımı yapan, Teams / Meet tarzı ana menülü toplantı platformu.
Kendi sunucunuz gerekmez: statik site olarak GitHub Pages'te çalışır → **https://geams.serli.net**

**Teknolojiler:** Vite · React (JSX) · Tailwind CSS v4 · Lucide Icons · PeerJS (WebRTC) · MediaPipe (sanal arka plan)

## Akış

0. **Giriş / Kayıt** — oturum yoksa açılır (Giriş Yap · Kayıt Ol · Misafir olarak devam et).
1. **Ana Menü (Dashboard)** — açılışta gelir: sol menü, karşılama + canlı saat, hızlı oda şablonları, Green Room ve widget'lar.
2. **Toplantı Odası** — canlı ses/video, ekran paylaşımı, sohbet, notlar, el kaldırma, emoji tepkileri.
3. **Toplantı Özeti** — süre, katılımcılar, notlar + sohbeti `.md` / `.txt` indirme, 1–5 yıldız değerlendirme.

## Özellikler

| Bölüm | Ne yapıyor |
|---|---|
| Hesaplar | Giriş / kayıt, varsayılan `admin` / `admin` yönetici hesabı, oturum F5 sonrası hatırlanır, profil kartında rol rozeti ve Çıkış Yap |
| Hesap & Güvenlik | Ayarlar → Hesap & Güvenlik: mevcut şifre doğrulamalı şifre değiştirme |
| Yönetim Paneli | (yalnız admin) rol değiştirme, kullanıcı silme, şifre sıfırlama, misafir katılımını aç/kapat |
| Sol menü | Ana Sayfa · Takvim · Geçmiş · Kişiler · Ayarlar (mobilde alt bar) |
| Takvim | `localStorage`'da toplantı planlama; varsayılan "Bugün 15:30 Ürün Tasarım Sunumu" ve "Yarın 10:00 Haftalık Sprint"; "Şimdi Katıl", link kopyalama, silme |
| Geçmiş | Katılınan odalar, tarih, gerçek süre, katılımcılar, puan; "Tekrar Bağlan" |
| Kişiler | Çevrimiçi / Meşgul / Toplantıda durumlu örnek ekip; "Hızlı Ara" yeni oda açar ve davet linkini kopyalar |
| Ayarlar | 720p ↔ 360p (gerçek `getUserMedia` / `applyConstraints`), bildirim sesleri aç/kapat (Web Audio), tema rengi (Teams Moru / Meet Mavisi / Zümrüt Yeşili) |
| Hızlı şablonlar | Anında toplantı · Daha sonra için link (kopyala + takvime ekle) · Sesli oda (kamerasız, 128 kbps Opus) · Kodla katıl (`?room=` varsa otomatik dolar) |
| Green Room | Canlı önizleme, sanal arka plan (Yok / Bulanık / Modern Ofis / Kafe), ses dalgası VU metre, "Test Sesi Çal", kamera/mikrofon/hoparlör seçici |
| Sanal arka plan | MediaPipe kişi segmentasyonu → `<canvas>` → `captureStream()`; işlenmiş görüntü karşı tarafa da gider. Model yüklenemezse basit moda geçer |
| Toplantı | Full-mesh WebRTC, konuşan kişi parlaması (`AnalyserNode`), `replaceTrack` ile ekran paylaşımı, El kaldırma, emoji, P2P sohbet, notlar, 1/2/2×2/Spotlight düzenleri |
| Beyaz tahta | Ortak `<canvas>`; renk, kalınlık, silgi, temizle, PNG indir. Çizimler veri kanalıyla anlık gider; sonradan katılan mevcut tahtayı alır |
| P2P dosya paylaşımı | Sohbette 📎 veya sürükle-bırak; 15 KB parçalarla akış kontrollü aktarım (en fazla 50 MB), ilerleme çubuğu, görsel önizleme, İndir |
| Toplantı kaydı | `MediaRecorder`: toplantı sekmesinin görüntüsü + mikrofon ve tüm katılımcı sesleri; yanıp sönen REC sayacı; durdurunca `toplanti-kaydi.webm` iner; diğerleri REC rozetini görür |
| Kanallar | `#genel`, `#projeler`, `#rastgele`; kalıcı mesajlar, 👍 ❤️ 🚀 tepkileri, admin kanal oluşturur/siler; aynı tarayıcının sekmeleri arasında anlık senkron |
| Komut paleti | `Ctrl/⌘ + K` (veya ana sayfadaki "Komut ara"): toplantı başlatma, gezinme, tema, kalite, toplantı içi kontroller |
| Bağlantı kalitesi | `getStats()` ile gecikme (RTT) ve paket kaybı; karelerde yeşil/sarı/kırmızı sinyal çubukları, üzerine gelince ms |
| Hata yönetimi | Kamera veya mikrofon izni yoksa uyarı gösterilir, sadece sesle ya da izleyici olarak devam edilir |

## Klasör yapısı

```
├── docs/                       # Derlenmiş site (GitHub Pages buradan yayınlar)
├── public/
│   ├── CNAME                   # geams.serli.net
│   ├── models/selfie_segmenter.tflite
│   └── favicon.svg, .nojekyll
├── index.html · package.json · vite.config.js
└── src/
    ├── App.jsx                 # Ana Menü → Toplantı → Özet
    ├── index.css               # Tailwind + tema değişkenleri + animasyonlar
    ├── lib/
    │   ├── room.js             # PeerJS oda/mesh mantığı, Opus HD ses
    │   ├── localMedia.js       # Uygulama genelinde tek kamera/mikrofon yöneticisi
    │   ├── effects.js          # Sanal arka plan işlem hattı
    │   ├── backgrounds.js      # Kodla çizilen ofis / kafe görselleri
    │   ├── media.js            # getUserMedia, kalite, ekran, sesler
    │   ├── audioLevel.js       # Ses seviyesi / konuşan kişi
    │   ├── whiteboard.js · recorder.js · netStats.js
    │   ├── auth.js             # Hesaplar, oturum, şifre özetleme, yönetici işlemleri
    │   ├── store.js            # localStorage: ayarlar, takvim, geçmiş, ekip
    │   └── utils.js
    └── components/
        ├── AuthScreen.jsx      # Giriş / Kayıt ekranı
        ├── Account.jsx         # Profil kartı, Hesap & Güvenlik, Yönetim Paneli
        ├── Whiteboard.jsx · Channels.jsx · CommandPalette.jsx
        ├── Dashboard.jsx       # Sol menü + Ana Sayfa / Takvim / Geçmiş / Kişiler
        ├── GreenRoom.jsx       # Hazırlık stüdyosu
        ├── SettingsModal.jsx
        ├── Room.jsx            # Toplantı ekranı
        ├── Summary.jsx         # Toplantı sonrası özet
        ├── VideoTile.jsx · SidePanels.jsx · Media.jsx · ui.jsx
```

## Geliştirme

```bash
npm install
```

```bash
npm run dev
```

## Yayınlama (GitHub Pages — branch'tan)

1. **Settings → Pages → Deploy from a branch** → klasör `/docs`.
2. Kod değiştirdiğinizde `npm run build` çalıştırıp `docs/` klasörüyle birlikte commit/push edin.

Özel alan adı: GoDaddy'de `CNAME geams → serliomer2-ctrl.github.io`, `public/CNAME` içinde `geams.serli.net`.

## Bilinmesi gerekenler

- Full-mesh yapıda 2–6 kişi rahat çalışır; daha büyük toplantılar SFU gerektirir.
- Bazı mobil operatörler / kurumsal ağlar TURN sunucusu ister (`.env.example`).
- **Hesap sistemi istemci tarafındadır:** kullanıcılar bu tarayıcının `localStorage` alanında tutulur (şifreler tuzlu SHA-256 özeti olarak). Gerçek sunucu güvenliği sağlamaz; başka cihazdan aynı hesapla girilemez. Yayından sonra varsayılan `admin` şifresini değiştirin.
- Kanal mesajları da tarayıcıda saklanır: aynı tarayıcının sekmeleri arasında anlık senkronize olur ama başka cihazlara gitmez. Toplantı içi sohbet ve dosyalar ise gerçekten P2P iletilir.
- Toplantı kaydı masaüstü Chrome / Edge / Firefox'ta çalışır (ekran yakalama gerekir); tarayıcı hangi sekmenin kaydedileceğini sorar.
- Takvim, geçmiş ve ayarlar tarayıcıda (`localStorage`) saklanır; cihazlar arası senkronize olmaz.
- Kişiler listesi örnek veridir; "Hızlı Ara" gerçek bir oda açar ve linki panoya kopyalar, karşı tarafa bildirim göndermez.
