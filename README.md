# SUPPLYMATE: AI-Powered Supply Chain Management untuk UMKM

Aplikasi web dengan backend FastAPI, database (PostgreSQL atau SQLite), AI Agent bertool-calling, dan alur persetujuan manusia (Human-in-the-Loop).

## Menjalankan di komputer sendiri (Windows / PowerShell)

### 1. Backend
    cd backend
    py -3.14 -m venv .venv          # atau versi Python 3.12+ yang Anda punya
    .\.venv\Scripts\Activate.ps1
    pip install -r requirements.txt
    copy .env.example .env          # lalu ubah DATABASE_URL (lihat di bawah) dan JWT_SECRET
    alembic upgrade head            # membuat/mengupdate tabel
    python -m scripts.seed          # data DEMO (aman diulang)
    uvicorn app.main:app --reload --port 8000
Dokumentasi API interaktif: http://localhost:8000/docs

`DATABASE_URL`: tanpa PostgreSQL, pakai `sqlite:///./supplymate.db`. Dengan PostgreSQL (mis. `docker compose up -d db`): `postgresql+psycopg2://supplymate:supplymate@localhost:5432/supplymate`.

### 2. Frontend (terminal kedua)
    cd frontend
    copy .env.example .env.local
    npm install
    npm run dev                     # http://localhost:3000

Login demo: `demo@supplymate.id` / `demo12345` (data simulasi, bukan transaksi nyata).

### Memperbarui dari versi sebelumnya
Setelah mengganti file: `alembic upgrade head` (ada migrasi 0002), `python -m scripts.seed` (menambah data demo yang belum ada), `npm install`.

## Skenario demo (sekitar 5 menit)
1. **Command Center**: lihat 3 produk di bawah minimum, 1 pesanan berisiko (stok Kopi Arabika kurang), 1 pengiriman Delayed. Coba Play/Pause dan ganti pengiriman (Demo Tracking).
2. **AI Assistant**: klik prompt pertama ("Analisis kondisi supply chain..."). Perhatikan alur kerja dan tools yang dipanggil secara berurutan. Hasilnya: fakta, prediksi, rekomendasi, dan 2 draft Purchase Order berstatus Pending Approval.
3. **Approval Center**: coba **Edit & Approve** pada PO kopi (ubah jumlah), lalu **Reject** PO kemasan. Perhatikan hasil eksekusi, 4 pemeriksaan verifikasi, dan riwayat audit.
4. **Procurement**: PO kopi kini berstatus Ordered. Klik **Terima barang** dan stok bertambah (tercatat di riwayat pergerakan stok).
5. **Orders**: ubah pesanan Kafe Senja sampai Shipped; sebelum stok cukup, sistem menolak dengan pesan jelas.
6. **Settings**: tambah akun *Staf*, login sebagai staf: tombol Approve tidak tersedia dan API menolak (403).
7. **Analytics**: ekspor CSV.

## Mode AI
- **Demo Mode** (tanpa kunci): perencana berbasis aturan memanggil tools yang SAMA dengan mode Live dan membaca data nyata aplikasi. Diberi label jelas di UI, tidak mengaku sebagai model AI.
- **Live Mode**: isi `GEMINI_API_KEY` (dan opsional `GEMINI_MODEL`, default `gemini-3.5-flash-lite`) di `backend/.env`. Model memakai function calling dan sudah diuji dengan kunci API valid; bila panggilan gagal, sistem otomatis beralih ke Demo Mode dengan pemberitahuan.
- Kunci API hanya ada di backend, tidak pernah dikirim ke browser.

## Aturan Human-in-the-Loop yang ditegakkan di backend
- AI hanya bisa membuat draft PO (Pending Approval) + permintaan persetujuan. Tools `approve_action`, `execute_approved_action`, `verify_execution` tidak diekspos ke model.
- Hanya role owner/manager yang bisa approve/reject/edit (403 untuk staf).
- Persetujuan tercatat per ID permintaan, lengkap dengan identitas, waktu, dan hasil eksekusi.
- Klaim status bersifat atomik: ditolak/sudah dieksekusi tidak bisa dijalankan ulang; klik ganda tidak menggandakan eksekusi.
- Sebelum eksekusi dilakukan validasi ulang (draft, supplier, produk, jumlah); sesudahnya diverifikasi dari database.
- Pengadaan buatan AI tidak bisa disetujui lewat jalur manual Procurement (harus lewat Approval Center).
- Semua data dibatasi `business_id`; data bisnis lain mengembalikan 404.

## Pengujian
    cd backend && python -m pytest -q      # 18 tes: CRUD, aturan stok, agent, approval, RBAC, isolasi tenant, laporan, keamanan & rate limit
    cd frontend && npx tsc --noEmit && npm run build

## Struktur
    backend/app/routers/     satu file per modul API
    backend/app/agent_tools.py          tools agent (read, analysis, planning, execution)
    backend/app/services_agent.py       orkestrasi workflow + stream event (NDJSON)
    backend/app/services_approvals.py   approve -> execute -> verify
    backend/migrations/, scripts/seed.py, tests/
    frontend/src/app/(app)/  halaman; components/dashboard, tracking, ui; lib/

## Keterbatasan yang jujur
- Tracking adalah **simulasi** dari status pengiriman, bukan GPS atau data kurir sungguhan.
- Prediksi permintaan memakai rata-rata sederhana dan hanya muncul jika ada minimal 2 pesanan terkirim dalam 30 hari; selain itu sistem menyatakan data belum cukup.
- Orkestrasi agent ditulis sebagai alur eksplisit, bukan LangGraph (menghindari ketergantungan pada Python 3.14 yang belum teruji). Event dan tools-nya bisa dipindahkan ke LangGraph tanpa mengubah UI.
- Dua jenis tindakan berpersetujuan didukung saat ini: konfirmasi Purchase Order (`confirm_purchase_order`) dan penyesuaian batas stok minimum (`update_minimum_stock`).
- Fitur terbaru yang sudah tersedia: Global Search (`Ctrl+K`), pusat notifikasi operasional (polling 30 detik), cetak/simpan PDF PO & Invoice/Surat Jalan, serta Warehouse 3D interaktif (`Mode 3D / Mode 2D`).
- Belum ada: tema gelap, notifikasi real-time push (masih polling 30 detik), prediksi musiman, deployment cloud otomatis.
- Alur PostgreSQL belum diuji di lingkungan pengembangan ini (pengujian memakai SQLite); skema dan migrasi memakai tipe generik.
