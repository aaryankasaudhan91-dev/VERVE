# VERVE — Verified Employability & Recruitment Verification Engine

Separated full-stack web application built from the VERVE specifications in `tools/`, connected to [`google-research/harness2`](https://github.com/google-research/harness2.git) via `verve_harness/`, with frontend UI designed exclusively via **Google Stitch MCP** (`stitch_exports/`).

## Directory Layout

- `harness2/` — Cloned `google-research/harness2` framework (patched for Windows path & file-lock compatibility).
- `verve_harness/` — VERVE `c1..c8` harness tree (`base/`) and `BenchmarkAdapter` (`adapter.py`) connected to `harness2`.
- `stitch_exports/` — Raw HTML UI screens and manifest downloaded directly from Stitch MCP (`projects/15807083756262855677`, design system `assets/17403042469827564062`).
- `frontend/` — Separated React + TypeScript + Vite + Tailwind app configured via `frontend/.env` (`VITE_API_BASE_URL`).
- `backend/` — Separated Python FastAPI modular monolith configured via `backend/.env` (`BACKEND_HOST`, `BACKEND_PORT`, `FRONTEND_ORIGIN`, `DATABASE_PATH`, `VERVE_TOKEN_SECRET`).

## Environment Configuration

- `backend/.env` (template: `backend/.env.example`):
  - `BACKEND_HOST=127.0.0.1`
  - `BACKEND_PORT=8000`
  - `FRONTEND_ORIGIN=http://127.0.0.1:5173,http://localhost:5173`
- `frontend/.env` (template: `frontend/.env.example`):
  - `VITE_API_BASE_URL=http://127.0.0.1:8000`

## Run Locally

1. **Start Backend:**
   ```powershell
   cd backend
   uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
   ```
2. **Start Frontend:**
   ```powershell
   cd frontend
   npm run dev
   ```
3. **Run Tests & Harness Validation:**
   ```powershell
   pytest backend/tests/test_verve_backend.py -v
   python verve_harness/adapter.py
   python verve_harness/base/scripts/validate_verve_build.py .
   ```
