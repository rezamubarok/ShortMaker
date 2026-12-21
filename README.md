# ShortMaker — AI Motion Graphics Shorts Studio

Studio pembuat video pendek **motion grafik profesional 9:16 (`1080×1920`, H.264 + AAC `.mp4`)** untuk TikTok, YouTube Shorts, dan Instagram Reels — di-host di GitHub dan dipanggil lewat thin loader di **Gemini Canvas** (otomatis memakai API Key internal Gemini Canvas).

## Fitur Utama
- **42+ Modul Motion Grafik Komposabel (Bukan Slideshow):** 8 keluarga modul deterministik Canvas 2D — *Data & Charts*, *Finansial & Trading*, *Comparison & Ranking*, *Flowchart/Diagram/Map*, *UI/Tech & 3D Isometric*, *Editorial Vox & Paper Collage*, *Karakter Flat-Vector Ber-ekspresi*, serta *Kinetic Typography + AI Custom Multi-Path SVG + Optional Gemini Image Cutout*.
- **6-Stage Auto-Pilot Pipeline + 3-Layer Auto-QA:** Scriptwriter (ID/EN anti-kaku) → Art Director (8 Style Family + memori anti-repetisi) → Audio-First Gemini TTS & Speech-Envelope Sync → Motion Choreographer → Optional Editorial Cutout Synth → 3-Layer Auto-QA (Mechanical Anti-PPT Validator + Semantic Alignment + **Gemini Vision Contact-Sheet Critic**).
- **Audio-First TTS + Procedural Motion SFX (Tanpa BGM):** Suara Gemini TTS natural (EN/ID) + efek suara transisi/animasi prosedural (whoosh, pop, tick, impact, marker, chime, riser) tanpa BGM agar bebas tambah trending sound.
- **Safe-Zone 9:16 + Bold Karaoke Captions:** Panggung 65% atas khusus motion grafik + Bold Karaoke Captions per kata di zona aman bawah-tengah.
- **Scene Strip + AI Remodel per Adegan:** Klik adegan mana saja untuk remodel visualnya saja (dengan instruksi opsional) tanpa ulang dari awal.
- **Pure Browser H.264 MP4 Export (`30fps` / `60fps`):** WebCodecs `VideoEncoder` (H.264) + `AudioEncoder` (AAC) + `mp4-muxer` tanpa `SharedArrayBuffer`.

## Pengembangan Lokal & Deployment
```bash
npm install
npm run dev      # Jalankan lokal (masukkan dev Gemini API key di header)
npm test         # Jalankan Vitest suite
npm run build    # Build dist/shortmaker.bundle.js, shortmaker.css, dan dist/boot.js
```

Untuk menggunakan di **Gemini Canvas**, cukup tempel isi [`canvas-loader/shortmaker-canvas.html`](canvas-loader/shortmaker-canvas.html) ke Gemini Canvas.
