# Academic Study Record — Static PWA

Installable, offline-ready web archive uniting four academic degrees (2012—2027) in a single static site hosted on GitHub Pages under `/docs`:

- **HKU BEcon&Fin** (2012—2015) — 32 courses, 183 credits, CGPA `3.83 / 4.30`
- **Cambridge MFin** (2017—2018) — 21 entries (16 assessed), Overall Mark `67 / 100` (Pass)
- **HKU MDASC** (2019—2021) — 11 credited courses incl. Capstone `DASC7600`, 72 credits
- **UC Berkeley MAS-E** (2025—2027) — 17 completed courses (GPA `4.0`, mean `98.8 / 100`), 4 planned

Total indexed knowledge base: **81 completed courses & capstones**, **377 unified flashcards**, **1,006 searchable records**, and **284 local archive path references**.

> **Privacy note:** Raw PDFs, spreadsheets, transcripts, student UIDs, bank/visa/loan documents, and local server scripts are **never** copied into `docs/`. Deliverable items display a `Local archive` badge with a **Copy path** button instead of broken web links.

## Deploy to GitHub Pages

1. Create a GitHub repository named `academic-record` (public, or private if your GitHub plan supports private Pages).
2. Push this repository's `main` branch to GitHub:
   ```bash
   git remote add origin https://github.com/ngaiyin1760/academic-record.git
   git push -u origin main
   ```
3. In GitHub: **Settings → Pages → Build and deployment**:
   - Source: **Deploy from a branch**
   - Branch: **`main`**, folder: **`/docs`**
   - Save.
4. Once deployed, open:
   ```
   https://ngaiyin1760.github.io/academic-record/
   ```

## Install on Phone (PWA)

- **iPhone / iPad (Safari):** Open the GitHub Pages URL → tap **Share** → **Add to Home Screen** → **Add**.
- **Android (Chrome):** Open the URL → tap **⋮** → **Install app** (or **Add to Home screen**).

The service worker (`docs/sw.js`) precaches all 7 HTML pages, styles, scripts, bundled JetBrains Mono fonts, and icons using relative paths scoped to `./` (so it works at both `/` and `/academic-record/`). HTML uses network-first with offline fallback; static assets use cache-first with background revalidation. Flashcard mastery and personal reflection notes persist locally in `localStorage`.

## Updating / Syncing from Local Academic Files

Run either command from this folder:

```bash
python sync.py
```

or double-click `sync.cmd` on Windows. It invokes:

```bash
python "C:\Users\Zedric\OneDrive\Personal\Important Documents\Academic Files\AcademicRecord\build.py" --publish-dir docs
```

Then review with `git status`, commit, and push.

## Repository Layout

- `docs/` — published static PWA bundle (7 HTML pages + `404.html`, `.nojekyll`, `sw.js`, `site.webmanifest`, `favicon.ico`, `shared/`, `fonts/`, `icons/`)
- `sync.py` / `sync.cmd` — one-command rebuild from local `Academic Files`
- `.gitignore` — OS/Python temp exclusions
