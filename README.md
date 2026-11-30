# Geams — Sunucusuz Görüntülü Toplantı

Tarayıcıdan tarayıcıya **gerçek** canlı ses, video, ekran paylaşımı, sohbet, el kaldırma ve emoji tepkileri.
Kendi sunucunuz gerekmez: statik dosya olarak GitHub Pages, Vercel veya Netlify'da çalışır.

**Teknolojiler:** Vite · React (JSX) · Tailwind CSS v4 · Lucide Icons · PeerJS (WebRTC)

## Özellikler

| Özellik | Nasıl çalışıyor |
|---|---|
| Giriş lobisi | Ad, kamera/mikrofon önizlemesi, gerçek VU metre (`AnalyserNode`), cihaz seçimi |
| Oda sistemi | "Yeni toplantı" → `?room=abc-defg-hij`; kod veya tam linkle katılım |
| Davet linki | Odada "Davet linkini kopyala" → başka sekme/cihazdan aynı odaya bağlanır |
| Ses/Video | PeerJS `MediaConnection` ile tam örgü (full-mesh) WebRTC |
| Konuşan kişi | Her akış `AudioContext` + `AnalyserNode` ile ölçülür, konuşanın çerçevesi mavi parlar |
| Ekran paylaşımı | `getDisplayMedia` + `RTCRtpSender.replaceTrack()`; durdurulunca kameraya geri döner |
| Mikrofon | `track.enabled` ile aç/kapat (Ctrl+D) |
| Kamera | Kapatınca kamera ışığı da söner, yerine siyah kare gönderilir (Ctrl+E) |
| El kaldırma / emoji / sohbet | PeerJS `DataConnection` üzerinden tüm odaya; bildirim sesi |
| Düzen | 1 kişi tam ekran, 2 kişi yan yana, 3–4 kişi 2×2, fazlası otomatik ızgara; ekran paylaşımında Spotlight; kare sabitleme |
| Hata yönetimi | Kamera yoksa/izin yoksa sadece sesle, hiçbiri yoksa izleyici olarak katılır; HTTPS uyarısı |

## Klasör yapısı

```
├── .env.example                   # İsteğe bağlı TURN / PeerJS sunucu ayarları
├── index.html
├── package.json
├── vite.config.js                 # base: './' → her alt dizinde çalışır
├── docs/                          # Derlenmiş site (GitHub Pages buradan yayınlar)
├── public/favicon.svg
└── src/
    ├── main.jsx
    ├── App.jsx                    # Lobi → Oda → Ayrıldınız ekranları
    ├── index.css                  # Tailwind + tema (#111315) + animasyonlar
    ├── lib/
    │   ├── room.js                # PeerJS oda/mesh mantığı (keşif, sohbet, durum, replaceTrack)
    │   ├── media.js               # getUserMedia geri çekilme, ekran, yer tutucu track'ler, bildirim sesi
    │   ├── audioLevel.js          # Ses seviyesi / konuşan kişi algılama
    │   └── utils.js
    └── components/
        ├── Lobby.jsx              # Giriş ekranı
        ├── Room.jsx               # Toplantı ekranı, kontrol çubuğu, ızgara/spotlight
        ├── VideoTile.jsx          # Katılımcı karesi
        ├── SidePanels.jsx         # Sohbet + Kişiler panelleri
        └── Media.jsx              # <video>, <audio>, avatar
```

## Yerelde çalıştırma

```bash
npm install
```

```bash
npm run dev
```

`http://localhost:5173` adresini iki farklı sekmede açıp test edebilirsiniz (localhost güvenli bağlam sayılır).
Telefondan test için HTTPS gerekir — en kolayı yayınlamaktır.

## Yayınlama (GitHub Pages — branch'tan)

Derlenmiş site `docs/` klasöründe repoda durur, Actions gerekmez.

1. GitHub → **Settings → Pages → Source: Deploy from a branch** → Branch: `main`, klasör: `/docs` → **Save**.
2. Kodda değişiklik yaptığınızda `npm run build` çalıştırıp `docs/` klasörüyle birlikte commit/push edin.

Vercel / Netlify: build komutu `npm run build`, çıktı klasörü `docs`.

## Mimari: sunucu olmadan nasıl buluşuyoruz?

- Sinyalleşme için ücretsiz **PeerJS bulut sunucusu** (`0.peerjs.com`) kullanılır; medya ve sohbet ise doğrudan tarayıcılar arasında (P2P, DTLS-SRTP ile şifreli) akar.
- Odaya ilk giren kişi ayrıca `geams-mt-<oda>` kimliğini alır ve **"hub"** olur. PeerJS aynı kimliği iki kişiye vermediği için bu bir kilit gibi çalışır.
- Yeni gelen hub'a kaydolur, hub güncel katılımcı listesini herkese yayınlar, ardından herkes birbirine doğrudan bağlanır.
- Hub ayrılırsa kalanlardan biri kimliği otomatik devralır; süren görüşmeler kesilmez.

## Bilinmesi gerekenler

- **Kişi sayısı:** Tam örgü yapıda her kişi videosunu herkese ayrı gönderir; 2–6 kişi rahat çalışır. Daha büyük toplantılar için SFU (LiveKit, mediasoup vb.) gerekir.
- **TURN:** Aynı ağdaki ya da çoğu ev ağındaki cihazlar STUN ile bağlanır. Bazı mobil operatörler ve kurumsal ağlar (simetrik NAT) TURN sunucusu ister; bilgileri `.env.example`'daki gibi verebilirsiniz (GitHub Actions'ta repo *variables/secrets* olarak).
- **Ekran paylaşımı** mobil tarayıcıların çoğunda desteklenmez; buton bu durumda gizlenir.
- PeerJS bulut sunucusu ücretsiz ve paylaşımlıdır; yoğun kullanım için kendi `peer` sunucunuzu kurup `VITE_PEER_*` değişkenleriyle gösterebilirsiniz.

## Özel alan adı (GoDaddy)

GoDaddy DNS'e tek kayıt yeterli:

| Tür | Ad | Değer |
|---|---|---|
| CNAME | www | serliomer2-ctrl.github.io |

GitHub → **Settings → Pages → Custom domain**: `www.alanadiniz.com` → Save → **Enforce HTTPS** işaretle.
`public/CNAME` dosyasına da alan adını yazın (ör. `www.alanadiniz.com`), yoksa her `npm run build` bu ayarı siler.
