# loldraft

Champ select yardımcısı: pick önerisi (Best Picks / Your Picks) ve 10 şampiyon girilince rün + item build'i.

## Kullanım
- Soldaki 5 slot dostlar, sağdaki 5 slot rakipler. Slota yaz, Enter ile seç. Şampiyona tıklarsan slot temizlenir.
- ★ işareti kendi slotun. Üstteki TOP/JNG/MID/ADC/SUP butonları senin rolünü değiştirir. Slottaki rol etiketine tıklamak o slotun rolünü değiştirir.
- Öneriye tıklarsan şampiyon senin slotuna yazılır.
- 10 slot dolunca build ekranı kendiliğinden açılır. BUILD/PICKS butonu ikisi arasında geçiş yapar. Build'deki kırmızı çerçeveli itemler rakip kompozisyona göre eklenmiş durumsal itemlerdir (armor, MR, anti-heal, tenacity, pen).
- Riot ID'ye tıklayıp başka bir hesap girebilirsin. Çerçeve yeşilse mastery verisi çekilmiş, kırmızıysa çekilememiş demektir.
- RESET yeni maç için tüm slotları temizler.

## Veri
| Veri | Kaynak |
|---|---|
| Şampiyonlar, itemler, rünler, ikonlar | Data Dragon (en son patch, otomatik) |
| Sınıf ve özellikler (CC, dayanıklılık vb.) | Meraki Analytics CDN |
| Win rate, matchup, build (Gold, tüm bölgeler) | u.gg site JSON'u (resmi olmayan, günde bir kez) |
| Mastery ve son 20 ranked maç | Riot API, `/api/player` proxy'si |

Snapshot `public/data/` klasöründe repoda duruyor. Kaynaklardan biri çökerse script dosyalara dokunmadan hata verir, uygulama son snapshot ile çalışmaya devam eder.

**Veriyi güncellemek:**
- Otomatik: `.github/workflows/data.yml` her gün 06:00 UTC'de çalışır. Veri değiştiyse commit atar, Vercel de kendiliğinden yeniden deploy eder. Her Vercel deploy'u da build öncesinde veriyi çekmeyi dener.
- Elle: GitHub → Actions → "Update stats snapshot" → **Run workflow**.
- Yerelde: `npm run data`

Rank ve bölge `config/settings.json` dosyasında: `statsRank` (gold, platinum_plus...) ve `statsRegion` (world, tr, euw...).
Puan ağırlıkları `config/weights.json` dosyasında: matchup, blind, synergy, composition, vsTeam, power, mastery.

## Riot API key
Key yalnızca Vercel'deki `RIOT_API_KEY` ortam değişkeninde durur. Frontend'e hiç gönderilmez.

**Development key** her 24 saatte bir sona erer. Yenilemek için:
1. https://developer.riotgames.com adresine giriş yap → **Regenerate API Key**.
2. Vercel → proje → **Settings → Environment Variables** → `RIOT_API_KEY` → **Edit** → yeni key'i yapıştır → Save.
3. **Deployments** → son deploy → **⋯ → Redeploy**. Env değişikliği ancak yeni deploy ile devreye girer.

**Kalıcı çözüm:** Developer Portal → **Register Product → Personal API Key**. Kişisel ve ticari olmayan projeler için verilir ve süresi dolmaz. Onaylanınca yukarıdaki 2. ve 3. adımla bir kez girmen yeterli.

Yerelde test için proje kökünde `.env.local` dosyası oluşturup içine `RIOT_API_KEY=...` yaz (git'e girmez), ardından `npm run dev`.

## Geliştirme
```bash
npm install
npm run data   # snapshot'ı yenile
npm run dev    # http://localhost:5173 (/api de çalışır)
```

Kaynak: istatistikler u.gg'den alınır. Riot Games bu projeyi desteklemez ve onaylamaz.
