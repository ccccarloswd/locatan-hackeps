# Locatan HackEPS — Buscador de emplazamientos

Describe tu proyecto (planta solar, nave logística, centro de datos…) y obtén los mejores
emplazamientos de Cataluña, puntuados, explicados y con cada dato citado a su fuente (Locatan).

## Arrancar

```bash
npm install
cp .env.example .env.local   # rellena las claves
npm run dev                  # http://localhost:3000
```

## Estructura

```
src/
  app/                          rutas (Next.js App Router)
    new/                        F1 encargo + plantillas
    analysis/[id]/              F1-F3 mapa, ranking, criterios, chat (F6)
    analysis/[id]/compare/      F4 comparador
    analysis/[id]/report/       F5 dossier
    municipality/[id]/          F7 modo inverso (ayuntamientos)
    api/analysis/               endpoint que lanza el análisis
    api/agent/                  endpoint del agente / chat
  lib/locatan/                  cliente tipado de la API de Locatan + caché
  domain/
    criteria/                   esquema Criterion/Analysis (Zod)
    criteria/templates/         plantillas por sector (JSON)
    screening/                  fase 1 municipios, fase 2 cuadrícula H3, filtros
    scoring/                    normalización y puntuación (funciones puras)
  agent/                        Mastra: encargo→criterios, explicador, chat
  agent/tools/                  herramientas propias del agente
  report/                       generación del PDF
  db/                           esquema y conexión Postgres
  components/
    map/                        MapLibre + deck.gl (vista 3/4)
    map/layers/                 ScoreHexLayer, SiteModelsLayer, InfraArcsLayer
    analysis/  compare/  chat/  charts/  ui/ (shadcn)
public/models/                  modelos glTF de los marcadores 3D
docs/                           documentación (catálogo de campos de Locatan)
scripts/                        scripts sueltos (pruebas de la API, generación de tipos)
tests/                          tests (vitest)
```

## Flujo de trabajo

- `main` siempre funciona. Cada tarea en una rama `feat/...` o `fix/...` y PR a `main`.
- PRs pequeños y frecuentes; el otro revisa rápido (o merge directo si es urgente).
- Nunca subir `.env.local` ni claves.
