# SUPPLYMATE: Arsitektur

## Gambaran
Browser (Next.js, Vercel) ──REST+JWT──> FastAPI ──SQLAlchemy──> PostgreSQL
                                         └── (Tahap 3) LangGraph agent ──> Gemini API (key hanya di backend)

## Struktur folder
backend/app/{config,database,models,security,deps,schemas,main}.py, routers/ (satu file per modul)
backend/migrations/ (Alembic), backend/scripts/seed.py, backend/tests/
frontend/src/{app,components,lib}; route group (app) = halaman terproteksi dalam AppShell

## Keputusan penting
- Isolasi tenant: setiap query wajib memakai `ctx.business_id` dari `current_ctx`; tabel anak (inventory, order_items, dst.) difilter lewat induknya.
- RBAC: role owner | manager | staff. Hanya owner/manager yang boleh approve (`require_approver`). AI tidak punya role dan tidak bisa approve.
- Penyimpangan kecil dari skema master prompt (disengaja):
  `businesses.is_demo` (penanda data simulasi), `procurements.business_id` (isolasi tenant),
  `procurements.created_by_agent`, `orders.estimated_completion`, `suppliers.notes` (catatan performa),
  `agent_sessions.business_id`. `supplier_products.lead_time_days` boleh NULL = data tidak tersedia
  (agen dilarang menyimpulkan "terbaik" bila data kosong).
- Status approval: pending → approved → executed | failed; atau pending → rejected. Eksekusi idempoten (Tahap 4).

## Alur agent (Tahap 3-4)
Request → intent → pilih tool → baca data → analisis → rencana → ApprovalRequest(pending)
→ manusia approve/reject/edit → validasi ulang → execute_approved_action → verify_execution → laporan.
Setiap tool call dicatat di agent_logs. Tanpa GEMINI_API_KEY: "Demo Mode" berlabel jelas.

## Versi yang dipakai
Python 3.12, FastAPI 0.115.6, SQLAlchemy 2.0.36, Alembic 1.14.0, Next.js 14.2.20, React 18.3.1, Tailwind 3.4.17 (lihat requirements.txt / package.json).

## Penambahan (Phase 3-5)
- `users.business_id` (anggota tim satu bisnis), `approval_requests.session_id`, tabel `agent_messages` (migrasi 0002).
- Perubahan stok HANYA lewat `services_stock.change_stock` sehingga selalu menulis `inventory_movements` dan tidak bisa minus.
- Stok berkurang saat pesanan Shipped (movement `sale`), bertambah saat pengadaan Received (movement `purchase`).
- Pengiriman dibuat otomatis saat pesanan Ready to Ship; Delivered menyelesaikan pesanan.
- Agent: setiap pemanggilan tool tercatat di `agent_logs`; eksekusi/verifikasi/edit/reject approval juga masuk jejak audit sesi.
- Stream chat: NDJSON (`session`, `step`, `intent`, `tools_selected`, `tool`, `notice`, `message`, `done`).
