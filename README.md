# SUPPLYMATE — Tahap 1: Fondasi

## Menjalankan lokal
### 1. Database (PostgreSQL)
    docker compose up -d db
### 2. Backend
    cd backend
    python -m venv .venv && source .venv/bin/activate
    pip install -r requirements.txt
    cp .env.example .env        # ganti JWT_SECRET
    alembic upgrade head        # migrasi
    python -m scripts.seed      # data DEMO (simulasi)
    uvicorn app.main:app --reload --port 8000
Dokumentasi API otomatis: http://localhost:8000/docs
### 3. Frontend
    cd frontend
    cp .env.example .env.local
    npm install && npm run dev  # http://localhost:3000
Login demo: demo@supplymate.id / demo12345 (data simulasi, bukan transaksi nyata).

## Pengujian
    cd backend && python -m pytest -q
Manual: daftar akun baru -> masuk -> buka semua menu di sidebar -> keluar -> akses /dashboard harus kembali ke /login.

## Status
Selesai: struktur, skema DB + migrasi, seed demo, register/login/me (JWT + bcrypt), RBAC dasar, design system, shell aplikasi.
Belum (jujur): CRUD, dashboard berdata, AI agent, approval. Halaman menu lain adalah placeholder bertanda jadwal tahap.
