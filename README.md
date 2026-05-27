# GeoGuessr Location Detector 🗺️

Browser extension untuk mendeteksi lokasi GeoGuessr secara realtime.

## Cara Install (Chrome / Edge / Brave)

1. **Download & extract** file ZIP ini ke folder permanen (jangan di Downloads, supaya tidak hilang)

2. **Buka halaman Extensions:**
   - Chrome: `chrome://extensions`
   - Edge: `edge://extensions`
   - Brave: `brave://extensions`

3. **Aktifkan Developer Mode** (toggle di pojok kanan atas)

4. **Klik "Load unpacked"** → pilih folder hasil extract

5. Ekstensi siap! Buka [geoguessr.com](https://www.geoguessr.com) dan mulai game

---

## Cara Pakai

- Overlay HUD muncul otomatis di pojok kanan atas layar saat kamu di GeoGuessr
- Koordinat (Lat/Lng), nama negara, dan wilayah tampil secara realtime
- Klik **Google Maps** untuk buka lokasi di Google Maps
- Klik **Copy** untuk copy koordinat ke clipboard
- **Drag** header overlay untuk pindahkan posisinya
- Tekan **Alt+G** untuk sembunyikan/tampilkan overlay
- Klik **─** untuk minimize overlay (hanya tampilkan header)

---

## Metode Deteksi

Extension menggunakan 3 metode sekaligus:

| Metode | Cara Kerja |
|--------|-----------|
| **API Intercept** | Mencegat request ke GeoGuessr API yang berisi data koordinat ronde |
| **Street View Hook** | Hook ke Google Maps Street View API untuk mendapat posisi panorama |
| **Next.js State Scan** | Membaca state Next.js/Redux GeoGuessr |

---

## Kompatibilitas

✅ GeoGuessr Standard Game  
✅ Challenge Mode  
✅ Battle Royale  
✅ Daily Challenge  

---

## Catatan

- Extension hanya aktif di `geoguessr.com`
- Reverse geocoding (nama negara) menggunakan OpenStreetMap Nominatim (gratis, no API key)
- Tidak menyimpan atau mengirim data ke server manapun
