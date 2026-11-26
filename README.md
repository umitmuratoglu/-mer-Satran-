# Ömer Mat

Tarayıcıda çalışan, 3D temalı satranç oyunu. Bulmacaları, altı zorluk seviyesi ve her oyunun sonunda seni analiz edip gelişim taktikleri veren bir koçu var.

## Özellikler

- **Oyna:** Stockfish 10 motoruna karşı 6 zorluk seviyesi (Çaylak ~600 → Büyükusta 2400+). Beyaz, siyah ya da rastgele renk. Geri alma, ipucu (en iyi hamleyi ok ile gösterir), teslim olma. Yarım kalan oyun tarayıcıda saklanır ve kaldığın yerden devam eder.
- **Oyun sonu analizi:** Oyun bitince her pozisyon Stockfish ile incelenir.
  - Senin ve robotun doğruluk yüzdesi, tahmini seviye, ortalama santipiyon kaybı
  - Her hamlenin sınıfı: Parlak, En iyi, İyi, Kitap, Belirsiz, Hata, Büyük hata
  - Hata türleri: asılı taş, çatal, mat tehdidini görmemek, kaçırılan mat ve kaçırılan taş kazancı
  - Açılış adı, evrelere göre (açılış, oyun ortası, oyun sonu) doğruluk
  - Alışkanlık analizi: erken vezir, gecikmiş rok, gelişmemiş taşlar, merkez kontrolü, pasif şah, piyon yapısı, kazanılmış oyunu bırakmak
  - **Koçun notları:** sana özel, öncelik sırasına göre 5 gelişim önerisi ve ilgili bulmaca temasına geçiş
  - Değerlendirme grafiği, değerlendirme çubuğu, oynanan hamle ve en iyi hamle oklarıyla adım adım inceleme
- **Bulmacalar:** 20 bulmaca (1 ve 2 hamlede mat, çatal, şiş, açmaz, açık şah). Bulmaca puanı (Elo), seri, ipucu, çözümü göster. Her bulmacanın sonunda kısa bir ders var. Tüm çözümler Stockfish ile doğrulanmış; aynı derecede iyi alternatif hamleler de kabul edilir.
- **3D temalar:** Klasik Ahşap, Mermer Saray, Kristal, Neon Gece, Lale Devri (İznik çinisi). Taşlar ve dokular kodla üretilir, harici model dosyası yoktur. Tahta sürükleyerek döndürülür, tekerlek ya da iki parmakla yakınlaştırılır. Üstten ve sinematik kamera hazır görünümleri var.
- **Profil:** Galibiyet, beraberlik ve mağlubiyet sayıları, doğruluk eğilimi, son 10 oyunda tekrarlayan zayıflıklar, geçmiş oyunların analizini yeniden açma.

## Çalıştırma

Stockfish bir Web Worker içinde çalıştığı için sayfanın bir web sunucusundan açılması gerekir:

```bash
node tools/serve.js        # http://localhost:8080
# ya da
python3 -m http.server 8080
```

`index.html` dosyası doğrudan çift tıklanarak açılırsa oyun yine çalışır, ancak Stockfish yerine daha zayıf yerleşik motor kullanılır.

## Yapı

| Dosya | Görev |
|---|---|
| `js/board3d.js` | three.js sahnesi, prosedürel taşlar, temalar, kamera, vurgular, oklar |
| `js/engine.js` | Stockfish Web Worker istemcisi ve yedek alfa-beta motoru |
| `js/analysis.js` | Hamle sınıflandırma, hata türü tespiti, alışkanlık analizi, koç önerileri |
| `js/app.js` | Oyun akışı, zorluk seviyeleri, bulmaca oynatıcı, inceleme, profil, ses |
| `js/openings.js` | Açılış kitabı (açılış adı ve motor çeşitliliği için) |
| `js/puzzles.js` | Üretilmiş bulmaca verisi (elle düzenleme) |
| `tools/puzzle-source.js` | Bulmaca kaynak listesi |
| `tools/verify-puzzles.js` | Bulmacaları Stockfish ile çözüp `js/puzzles.js` dosyasını üretir |

### Yeni bulmaca eklemek

1. `tools/puzzle-source.js` dosyasına FEN (ya da başlangıçtan hamle listesi), tema ve hedef (`{ mate: N }` ya da `{ win: N }`) ekle.
2. `npm install && npm run verify:puzzles` çalıştır. Araç her pozisyonu Stockfish ile çözer, kabul edilen tüm hamleleri ve rakibin en iyi cevaplarını hesaplar. Çözümü olmayan ya da beklenenden kısa çözümü olan bulmacaları reddeder.

### Kütüphaneler

`lib/` klasöründeki dosyalar `npm run build:lib` ile `node_modules` içinden üretilir:

- [three.js](https://threejs.org) 0.149 — MIT
- [chess.js](https://github.com/jhlywa/chess.js) 1.4 — BSD-2-Clause
- [Stockfish.js](https://github.com/nmrugg/stockfish.js) 10 — GPL-3.0 (lisans: `lib/STOCKFISH-LICENSE.txt`)

Stockfish GPL lisanslıdır. Uygulamayı dağıtırsan kaynak kodunu da paylaşman gerekir.
