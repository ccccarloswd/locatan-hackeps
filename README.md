# Emplaza

**Describe your business and find out where to set it up.** Emplaza turns a plain-language description into a site-selection study covering **all of Catalonia**: it scores the region's 6,345 zones with official data, shows the result on a 3D map, explains every recommendation and produces a PDF report that cites the source of every figure.

> *"Fruit processing plant, 40 employees, plenty of electrical power for the cold rooms and fast access to the motorway."*
> → measurable criteria → 6,345 zones scored in < 0.2 s → explained ranking → PDF report.

Built for the **Locatan** challenge at HackEPS 2026 (Lleida, Spain). The interface is in Spanish.

![Suitability map of Catalonia with the top sites and estimated savings](docs/screenshots/analysis.png)

![Next.js](https://img.shields.io/badge/Next.js-16-black) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6) ![Tests](https://img.shields.io/badge/tests-117%20passing-2ea44f) ![Gemini](https://img.shields.io/badge/AI-Gemini-8e75b2)

---

## Features

| Feature | Description |
|---|---|
| **From text to criteria** | An AI agent turns the business description into 7 groups of criteria, each with its importance, hard requirements and warnings. A deterministic validator corrects and bounds the answer. |
| **All of Catalonia, instantly** | 6,345 H3 hexagonal zones (~5 km²) × 86 Locatan indicators, scored in under 0.2 s. |
| **3D map and explained ranking** | Heat map of the whole region, a top 30 with at least 10 km between sites, and gold, silver and bronze pillars for the podium. The AI explains each of the top 10 zones, citing the real data. |
| **Estimated savings** | Compares the three best zones with an "average decision" (ranks 5–30) and estimates the cost difference. |
| **Comparison** | Up to 3 zones from the top 10 side by side, with metrics sorted by importance and the best value in each row highlighted. |
| **PDF report** | Summary, savings, workforce within 10, 25 and 50 km, the criteria applied and an appendix with the zone's 86 data points, each with its source, year, licence and confidence level. |
| **Reverse mode** | *"I have land in Tàrrega, what business should I start?"* Accepts a municipality, a county (comarca) or an address, profiles the place against the rest of Catalonia and suggests the businesses that fit best. |

## Screenshots

### Landing page
Describe the business in plain language, or name a place to find out what to start there.

![Landing page](docs/screenshots/landing.png)

### Zone detail
Savings broken down by metric, the AI's explanation with the data behind it, and the score for each criterion.

![Zone detail](docs/screenshots/site.png)

### Comparison
Up to three zones from the top 10, with metrics sorted by weight and the best value highlighted in each row.

![Zone comparison](docs/screenshots/compare.png)

### PDF report
Preliminary site study with a summary, savings, workforce, criteria and a data appendix with sources and licences.

![PDF report](docs/screenshots/report.png)

### Reverse mode
Profile of the place against the rest of Catalonia and the businesses that fit best, with their computed position in the ranking.

![Reverse mode: what to start in Tàrrega](docs/screenshots/reverse.png)

## Design principles

- **The AI interprets, weighs and explains; the code calculates.** Every score, ranking and figure comes from pure, tested functions. The AI never makes up a number.
- **Unknown data is never a zero.** Every value carries a status (`ok`, `absent`, `failed`, `out_of_coverage`, `licence_restricted`). When a value is missing, the zone is neither penalised nor rewarded; its confidence level drops instead.
- **"Absent" can be information.** No flood zone is good news; no coastline within 100 km is a distance. These rules are explicit in [`src/domain/scoring/absent.ts`](src/domain/scoring/absent.ts).
- **Data traceability.** Every figure in the report states its official source, year, licence and confidence.
- **No filler answers.** If the AI fails, the user sees a clear error instead of a generic recommendation.
- **Reproducible.** All agents use structured output (Zod), temperature 0 and a cache: the same request gives the same result.

---

## How it works

```mermaid
flowchart LR
    A[Business description] --> R{AI router}
    R -- "where should I set up?" --> I[AI interpreter<br/>criteria and weights]
    I --> V[Deterministic<br/>validator]
    V --> S[Scoring<br/>6,345 zones]
    D[(86 precomputed<br/>Locatan indicators)] --> S
    S --> T[Top 30<br/>spacing ≥ 10 km]
    T --> E[AI explainer<br/>top 10]
    T --> AH[Savings<br/>AI + calculation]
    E --> UI[3D map · panel · PDF]
    AH --> UI
    R -- "what should I start here?" --> P[Place profile]
    D --> P
    P --> O[AI opportunities<br/>+ computed fit]
    O --> UI
```

### 1. Data

The 86 indicators for the 6,345 zones are downloaded once from the Locatan API (`fetch/batch`) and cached. They include, among others:
- demographics, income and unemployment;
- distances to motorways, railways, ports and airports;
- electricity grid capacity;
- risks (flooding, Seveso industrial sites, earthquakes);
- climate, terrain and land use.

### 2. Interpretation

A **router** chooses the mode (find a location or find a business) and detects the place or address, which is geocoded. The **interpreter** produces the criteria: which indicator to use, in which direction (more is better or less is better), how important it is, and whether it is a hard requirement or only a warning. The **validator** removes non-existent indicators, bounds the weights and keeps the result consistent.

### 3. Scoring

Scoring is deterministic and lives in [`src/domain/scoring`](src/domain/scoring):
1. **Percentile normalisation:** each indicator is placed relative to the rest of Catalonia.
2. **Hierarchical weights:** importance of the group × importance of the criterion within the group.
3. **Requirements:** they rule zones out, and those zones are no longer drawn on the map.
4. **A score from 0 to 100 and a confidence level** based on the zone's data coverage.
5. **Top selection** with spatial spacing, so the result is not ten hexagons in the same town.

If the description names a region, only the ranking is filtered: the map always shows all of Catalonia.

### 4. Explanation and savings

- The **explainer** receives the real values of each top-10 zone and writes its strengths and weaknesses, citing the figures.
- For **savings**, the AI estimates which share of the business's costs depends on each metric (with caps). The code compares each podium zone with the median of ranks 5–30. If the result is below 2 %, it is not shown.

---

## Stack

| Layer | Technologies |
|---|---|
| Application | Next.js 16 (App Router), React, TypeScript, Tailwind CSS 4, shadcn/ui |
| Maps | MapLibre GL 6, deck.gl 9, h3-js, CARTO Dark Matter basemap, NASA Black Marble night globe |
| AI | Google Gemini through Mastra, structured output with Zod |
| Data | Locatan API (`fetch/batch`, `geocode`, `proximity`) |
| Quality | Vitest (117 tests), ESLint |

## Project structure

```
src/
  app/                    routes: landing, /analysis/[id] (map and panel), /report (PDF), /api
  agent/                  AI agents: router, interpreter, explainer, savings, opportunities
  domain/
    criteria/types.ts     data contract (Zod): Analysis, Criterion, Site, FieldValue…
    criteria/templates/   criteria templates by industry
    scoring/              normalisation, weights, absence rules, ranking, savings, fit
    place.ts              municipality and county lookup
  server/run-analysis.ts  orchestration of the full analysis
  lib/locatan/            typed Locatan REST client with on-disk cache
  components/             map (deck.gl), panel, comparison, opportunities
data/
  catalonia/grid.json     H3 grid of Catalonia
  locatan-licences.json   licence of each data source
scripts/                  Catalonia precomputation and command-line utilities
tests/                    unit tests
```

---

## Running locally

**Requirements:** Node 20+, a [Locatan API](https://www.locatan.com/platform/keys) key and a Google AI (Gemini) key.

```bash
npm install
cp .env.example .env.local      # set LOCATAN_API_KEY and GOOGLE_GENERATIVE_AI_API_KEY
npm run precompute              # downloads the indicators for all of Catalonia (free endpoint)
npm run dev                     # http://localhost:3000
```

`npm run precompute` only uses the free `fetch/batch` endpoint and takes a while. If it is interrupted, running it again resumes where it stopped.

| Command | What it does |
|---|---|
| `npm test` | Runs the tests |
| `npm run lint` | Lints the project |
| `npm run analysis` | Runs a full analysis from the terminal |
| `npm run interpret` | Tests only the interpretation of a description |
| `npm run stability` | Checks how stable the AI output is across runs |

Optional variables:
- `AGENT_MODEL` and `SAVINGS_MODEL`: change the Gemini model (default `gemini-flash-lite-latest`).
- `AI_CACHE=off`: turns off the AI response cache.

---

## Known limitations

- **Coverage:** full data depth is only available in Catalonia. Outside Catalonia, Locatan offers very few indicators.
- **AI-proposed weights:** the criteria weights are proposed by the AI and users cannot edit them yet.
- **Savings are an indicative estimate.** They are expressed as a percentage and based on a cost split proposed by the AI, not on a cost model of the business in euros.
- **Available land:** available industrial land and the land registry are not taken into account (there is no open data for them in Spain). A large warehouse may be recommended in a dense urban area.
- **Locatan features not available in Spain:** parcel search, cadastral enrichment and driving times.

## Next steps

- Editable criteria and weights, each with its justification.
- A breakdown of each zone's score by criterion (how many points each one contributes).
- Savings in euros based on user inputs (employees, shipments, floor area) and sourced unit costs.
- Expansion to other regions as Locatan's coverage grows.

---

## Data and licences

The geographic data comes from the [Locatan API](https://www.locatan.com/docs/), which aggregates official sources such as ICGC, Idescat, INE, Copernicus, JRC and CNMC. The licence of each source is listed in [`data/locatan-licences.json`](data/locatan-licences.json) and in the appendix of every PDF report.
