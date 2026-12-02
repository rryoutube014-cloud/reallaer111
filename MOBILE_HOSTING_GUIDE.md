# NIGHTFALL — Vercel-də Pulsuz Host Etmə və 12 Telefonla Oynama Bələdçisi

Tətbiq artıq **tam backend-siz (serverless)** şəkildə **Firebase Firestore** üzərindən işləyir. Bütün otaq yaratma, 12 nəfərin real vaxt sinxronizasiyası, gecə/gündüz mərhələləri, gizli çatlar, səsvermə və oyun tarixçəsi birbaşa Firebase Firestore vasitəsilə idarə olunur — ayrıca Node.js serverinə ehtiyac yoxdur.

## 1. Vercel-də Pulsuz Deploy (2 dəqiqə)

### Variant A: GitHub + Vercel (Tövsiyə olunan)
1. Layihəni **Download as ZIP** ilə yükləyin və GitHub reponuza yükləyin.
2. [vercel.com](https://vercel.com) saytına daxil olun → **Add New → Project** seçin və GitHub reponuzu bağlayın.
3. Vercel avtomatik olaraq **Vite** layihəsini tanıyacaq (`vercel.json` hazırdır):
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. **Deploy** düyməsinə klikləyin. Heç bir əlavə `.env` açarı daxil etmək tələb olunmur (`firebase-applet-config.json` artıq konfiqurasiya olunub).

### Variant B: Vercel CLI ilə birbaşa
```bash
npm install
npx vercel --prod
```

## 2. 12 Telefonla Necə Oynamaq Olar?
1. Vercel sizə `https://sizin-oyun.vercel.app` kimi **daimi pulsuz HTTPS link** verəcək.
2. Bir nəfər telefonunda **Host Aktivləşdir** bölməsindən Ad + PIN yazaraq otaq yaradır.
3. Lobbidəki **Otaq Kodu** və ya **Dəvət Linki**ni (`?room=XXXXX`) WhatsApp/Telegram qrupuna göndərir.
4. Qalan 11 dostunuz öz telefonlarında linki açıb yalnız **Ad + PIN** (hesabsız və qeydiyyatsız) ilə daxil olur.
5. Qeyd: Lobbidə oyunçu sayı 4-dən çox olmazsa, 5 dəqiqə ərzində otaq avtomatik bağlanır.
