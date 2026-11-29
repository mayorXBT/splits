# SplitPress

**Archival race splits poster builder that runs 100% in your browser.**

Drop a race activity export (`.fit`, `.tcx`, `.gpx`, or a Garmin Connect `.zip`) to generate a custom, print-ready **300 DPI PNG** or **PDF** splits poster with live preview—no account, no server uploads, and no third-party tracking.

- **Live Preview**: https://splits-phi.vercel.app
- **Repository**: https://github.com/mayorXBT/splits

![SplitPress race splits poster builder](docs/splitpress-preview.png)

---

## Features

### 6-Step Single-Page Workflow
1. **Race File** — Drag-and-drop or browse for `.fit`, `.tcx`, `.gpx`, or a Garmin `.zip` containing one. Includes built-in export instructions for Garmin Connect, Strava (web *Export Original*), COROS, Polar Flow, and Apple Watch (via Strava).
2. **Race Details** — Auto-detects race date, total distance, and race city/coordinates from GPS data; race name, date, and location remain fully editable.
3. **Runner Name** — Updates the athlete display line on the poster in real time.
4. **Finish Time & Timing Basis** — Defaults to the file's **elapsed time**, lets you switch between **Elapsed Time** and **Moving Time** (clearly labelled on the poster along with pause count/duration), and supports an optional **Chip Time (`h:mm:ss`)** override.
5. **Design & Units** — Pick the **Skyline** (vertical halftone bars) or **Splits** (horizontal bars) layout, choose from 10 light and dark themes or your own paper/ink/accent colors, switch between **mile (`mi`)** and **kilometer (`km`)** splits, and toggle paper texture, split paces, fastest-split highlight, and an optional traced **GPS course line**.
6. **Print Size & Export** — Preview at exact physical aspect ratios and download print-ready files for **A3**, **A2**, **18 × 24 in**, and **24 × 36 in** as **300 DPI PNG** or **PDF**. A **Splits table** view above the preview lets you cross-check every split against Strava.

### Poster Design & Print Specifications
- **Vector SVG composition** (`SplitsPosterSvg`) with an original 45° halftone dot screen pattern and subtle fractal paper grain overlay—scales cleanly to 300 DPI without bitmap artifacts.
- **Pace bar chart**: Each full split (plus any final partial split, e.g. `0.2 mi`) rendered as a horizontal bar with an average-pace guide line, fastest-split highlight, and halfway divider.
- **Telemetry footer**: Average pace, fastest/slowest split, 1st vs. 2nd half times, and negative/positive/even split delta.
- **Commercial-use fonts**: `Archivo` (finish time), `Barlow Condensed`, `IBM Plex Mono`, and `Plus Jakarta Sans` via `next/font/google`. Exports inline these fonts into the SVG before rasterizing, so PNG/PDF files match the live preview.

| Size | Dimensions | 300 DPI PNG Resolution |
| :--- | :--- | :--- |
| **A3** | 297 × 420 mm (11.69 × 16.54 in) | 3508 × 4961 px |
| **A2** | 420 × 594 mm (16.54 × 23.39 in) | 4961 × 7016 px |
| **18 × 24 in** | 457 × 610 mm | 5400 × 7200 px |
| **24 × 36 in** | 610 × 914 mm | 7200 × 10800 px |

### Color Themes
| Theme | Mode | Paper | Ink | Accent |
| :--- | :--- | :--- | :--- | :--- |
| **Amber Press** | Light | `#EFECE2` | `#1A1815` | `#1E4FD0` |
| **Cinder Red** | Light | `#F4F0E8` | `#191514` | `#1E4FD0` |
| **Pine Stock** | Light | `#F3EFE6` | `#17231C` | `#EE4722` |
| **Cobalt Paper** | Light | `#E8E2D6` | `#14275C` | `#F04322` |
| **Ice Ink** | Light | `#E0E8F8` | `#152340` | `#F04322` |
| **Oxblood Rag** | Light | `#EEE9DF` | `#261313` | `#1E4FD0` |
| **Forest Night** | Dark | `#17201A` | `#F2EFE6` | `#EE4722` |
| **Cobalt Night** | Dark | `#1B46C2` | `#F4F1E8` | `#F0A443` |
| **Oxblood Night** | Dark | `#6E1815` | `#F4EFE6` | `#F0A443` |
| **Obsidian Gold** | Dark | `#141413` | `#F3EFE6` | `#F04322` |

Prefer your own? **Your own colors** lets you pick paper stock, bar ink, and accent swatches (or shuffle them).

--- | :--- | :--- | :--- |
| **Archival Press** | `#EFE8D8` | `#161513` | `#C84226` |
| **Track Cinder** | `#F4EDE1` | `#1E1412` | `#B8291E` |
| **Blueprint Ink** | `#ECEBE4` | `#10213A` | `#1F55A4` |
| **Pine Bib** | `#EAE6D7` | `#13231B` | `#1F6444` |
| **Gold Medal** | `#EDE1C8` | `#1D1710` | `#B86614` |
| **Night Finish** | `#181A1D` | `#F1EBDD` | `#E3643B` |

---

## Parsing & Split Calculation Rules

SplitPress is engineered so computed splits match what your watch and Strava show:

- **Watch distance first**: Prefers native device distance (`record.distance` in FIT, `DistanceMeters` in TCX) over GPS-computed coordinates, avoiding GPS drift around tall buildings or tunnels. Falls back to haversine distance for GPX tracks or files missing distance fields.
- **Cumulative multi-lap TCX**: TCX files store one `<Track>` per `<Lap>`. Distance and time remain cumulative across all laps and tracks—even if an exporter resets `DistanceMeters` to `0` at the start of a new lap.
- **Content sniffing + extension detection**: Detects FIT (`.FIT` header signature), ZIP (`PK\x03\x04`), TCX (`<TrainingCenterDatabase>`), and GPX (`<gpx>`) by file content first, with lowercased file-suffix fallback.
- **Linear boundary interpolation**: Interpolates timestamps at exact unit boundaries (`1609.344 m` for miles, `1000 m` for km) for accurate split times and paces.
- **Pauses & edge cases**: Detects pauses consistently so **Elapsed** and **Moving** times stay coherent across all splits, handles files with missing timestamps without crashing, and renders final partial splits (when remaining distance ≥ 0.05 unit) with normalized per-unit pace.

---

## Tech Stack

- **Framework**: Next.js 16 (App Router) + React 19 + TypeScript
- **Styling & Icons**: Tailwind CSS v4 + `@phosphor-icons/react`
- **Client-side Parsing**: `fit-file-parser` (FIT), browser `DOMParser` (TCX/GPX), `jszip` (Garmin `.zip`)
- **Export**: SVG → Canvas (300 DPI PNG) + `jspdf` (print-sized PDF)
- **Testing**: Vitest + React Testing Library + jsdom

---

## Project Structure

```text
src/
├── app/
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── FileHelpDrawer.tsx        # Platform export instructions
│   ├── SplitsBuilder.tsx         # 6-step builder + live preview + splits table
│   ├── SplitsPosterSvg.tsx       # Print-ready SVG poster renderer
│   └── __tests__/
│       └── chip-time-override.test.tsx
└── lib/
    ├── exportPoster.ts           # 300 DPI PNG & physical-mm PDF exporters
    ├── geo.ts                    # Haversine, city detection, GPS course path
    ├── posterConfig.ts           # Themes and print size definitions
    ├── sampleRace.ts             # Built-in 26.2 mi sample marathon dataset
    ├── splits.ts                 # Interpolation, pause handling, split stats
    ├── types.ts
    ├── parsers/
    │   ├── detectFormat.ts       # Content sniffing & extension detection
    │   ├── parseActivityFile.ts  # Unified entry + Garmin .zip extraction
    │   ├── parseFit.ts           # Binary FIT parser
    │   ├── parseGpx.ts           # GPX XML parser
    │   └── parseTcx.ts           # Multi-lap cumulative TCX parser
    └── __tests__/
        └── parsers-and-splits.test.ts
```

---

## Local Development

### Prerequisites
- Node.js 22+ (tested on Node.js 26)
- npm

### Setup & Commands

```bash
# Install dependencies
npm install

# Start development server (http://localhost:3000)
npm run dev

# Run unit and UI tests
npm test

# Lint codebase
npm run lint

# Build for production
npm run build
```

---

## Tests

The test suite (`npm test`) covers:
- Extension extraction and content sniffing across FIT, TCX, GPX, and ZIP files (including misnamed files).
- 2-lap TCX parsing verifying cumulative distance and time across lap resets.
- GPX parsing without distance fields using haversine fallback.
- Real binary FIT encoding/parsing (and Garmin `.zip` extraction) preferring watch `record.distance` over GPS.
- Pause detection separating elapsed time from moving time across splits.
- Final partial split calculation and normalized pace (`0.2 mi`).
- Chip time parsing (`h:mm:ss` / `mm:ss`) and UI verification that entering a chip time overrides the headline finish time and badge on the poster.

---

## Roadmap

- Physical museum-grade giclée print & framing fulfillment (placeholder currently shown in the export panel).
- Additional chart layouts.
