# Locatan HackEPS — Encuentra dónde implantar tu negocio

> **Para humanos y para IAs:** este README es la fuente de verdad del proyecto. Léelo entero antes de implementar nada.
> Hackathon HackEPS 2026 (Lleida) · Reto **Locatan** (500 €) · Entrega: **29/11/2026 a las 11:00** · Equipo: `ccccarloswd` (Carlos) y `miquelescalona` (Miquel).

---

## 1. La idea

**Describes tu proyecto en lenguaje natural y en minutos obtienes los mejores emplazamientos de Cataluña, puntuados, explicados por una IA y con cada dato citado a su fuente oficial.**

Ejemplo: *"Planta de procesado de fruta, 40 trabajadores, mucha potencia eléctrica para cámaras frigoríficas, acceso rápido a la autovía, cerca de zonas de cultivo"* → la IA interpreta el encargo, lo traduce a criterios medibles, analiza cientos de zonas con datos reales de Locatan y devuelve un mapa 3D con el ranking, el porqué de cada sitio y un dossier PDF.

### Público y negocio
- **Cliente principal:** consultoras de implantación e ingenierías que asesoran a **muchos tipos de negocio** (fábricas, granjas, pymes, logística, residencias, talleres, turismo…). Hoy tardan semanas y miles de euros en un estudio de emplazamiento.
- **Otros:** pymes que se quieren implantar o ampliar (pago por informe) y ayuntamientos / diputaciones / ACCIÓ que quieren atraer inversión (modo inverso).
- **Modelo:** suscripción para consultoras (~200–500 €/mes/usuario), pago por dossier (~50–150 €), licencia institucional. Coste de datos por análisis < 1 € (Fetch de Locatan es gratis).

### Por qué pagarían (lo que no consiguen de otra forma)
| Alternativa | Problema |
|---|---|
| Consultora tradicional | Semanas y miles de € por estudio; la mayor parte es recopilar datos |
| SIG (QGIS/ArcGIS) | Técnico especializado cruzando ICGC, Idescat, INE, Copernicus, JRC, CNMC, Mossos… días por proyecto |
| ChatGPT | Inventa cifras, no cita, no calcula sobre el territorio |
| API de Locatan a pelo | Datos sí, pero para programadores: no interpreta, no puntúa, no explica, no genera informe |

**Nuestro valor:** del encargo al resultado en minutos y sin saber SIG · conocimiento de cada sector · **todo verificable** (cada cifra con fuente, año, licencia y confianza → defendible ante un banco o una administración) · la **IA es la protagonista** (interpreta, decide criterios con su porqué, explica, conversa).

### Diferenciación (importante)
El enunciado de Locatan ya sugiere "ubicar placas solares o centros de datos". **No somos eso.** No usar solar/CPD como ejemplo principal en plantillas, demo ni pitch. Somos una herramienta para consultoras que sirve a cualquier tipo de negocio.

---

## 2. Funcionalidades (estado a 29/11)

| # | Funcionalidad | Dónde | Estado |
|---|---|---|---|
| F1 | **Propuesta → criterios (IA):** Gemini interpreta el texto y devuelve 7 grupos de criterios con importancia, requisitos (`exclude`) y avisos (`warn`). Un validador corrige y limita a la IA | `src/agent/interpreter*`, `validate-interpretation.ts` | ✅ |
| F2 | **Puntuación de TODA Cataluña:** 6.345 zonas H3 (res 7, ~5 km²) × 86 datos precalculados de Locatan. Percentiles, pesos jerárquicos, confianza. < 0,2 s. Si el prompt nombra una región, solo acota el top (el mapa siempre es completo) | `src/domain/scoring`, `src/server/run-analysis.ts` | ✅ |
| F3 | **Mapa + ranking explicado:** mapa de calor azul, top con separación ≥ 10 km, pilares oro/plata/bronce, 2D/3D, explicaciones de la IA con datos citados | `/analysis/[id]`, `src/components/map`, `src/components/panel` | ✅ |
| F3b | **Ahorro estimado** del top 3 frente a la "decisión media" (puestos 5–30): la IA asigna qué % del coste depende de cada métrica; el cálculo es determinista (mejora acotada ±50 %). Se oculta si < 2 % o si la IA falla | `src/agent/savings.ts`, `src/domain/scoring/savings.ts` | ✅ |
| F4 | **Comparador** de hasta 3 zonas del top 10 (arrastrar o clic), métricas ordenadas por peso con la mejor marcada | `src/components/compare` | ✅ |
| F5 | **Estudio preliminar en PDF** (imprimir → guardar como PDF): resumen, ahorro, mano de obra en 10/25/50 km, criterios, requisitos y anexo con los 86 datos (fuente, año, licencia, confianza) | `/analysis/[id]/report/[h3]` | ✅ |
| F6 | Chat de seguimiento | — | ❌ descartado |
| F7 | **Modo inverso:** "estoy en X (municipio, comarca o dirección), ¿qué monto?". Un enrutador IA decide el modo; perfil del lugar frente a Cataluña, negocios propuestos por la IA con su encaje calculado, mapa con la comarca resaltada | `src/agent/router.ts`, `opportunities.ts`, `src/components/opportunities` | ✅ |
| — | **Landing y animaciones:** globo nocturno girando (NASA Black Marble), carga con el globo y zoom a Cataluña → mapa de calor → vista 3/4 | `src/app/page.tsx`, `src/components/map/globe.tsx` | ✅ |

**Principio:** la IA interpreta, pondera y explica; **todas las cifras las calcula código determinista** con datos de Locatan. Si la API de IA falla → error claro, sin plan B inventado.

---

## 3. Diseño visual

- **Mapa:** MapLibre GL 6 + deck.gl 9 (`MapboxOverlay`), CARTO Dark Matter sin carreteras; ríos, fronteras y nombres por encima del calor.
- **Mapa de calor:** ráster propio (núcleo gaussiano, `src/components/map/heat-raster.ts`) en **rampa azul secuencial** (validada para daltónicos). Las zonas descartadas no se pintan.
- **Top:** pilares (`ColumnLayer`) y balizas giratorias; **oro, plata, bronce** para el top 3 y gris para el resto. Arranca en 2D y pasa a 3/4 tras la intro.
- **Landing:** fondo oscuro con halos azul/oro, globo nocturno, entrada escalonada. Nombre provisional "EMPLAZA".
- Colores clave: azul `#3987e5`, oro `#D4AF37`, fondo `#0b0b0f`.

---

## 4. Stack y estructura

Next.js 16 (App Router, TS) · Tailwind 4 · shadcn/ui · MapLibre + deck.gl + h3-js · **Mastra** (agente) + **Gemini** · Zod · react-pdf · (Auth0, Postgres/Tiger Data: opcionales al final).

> ⚠️ Next.js 16 tiene cambios respecto a versiones anteriores: leer `AGENTS.md` y `node_modules/next/dist/docs/` antes de escribir código de Next.

```
src/
  app/
    new/                        F1 encargo
    analysis/[id]/              F1-F3 mapa, ranking, criterios, chat (F6)
    analysis/[id]/compare/      F4
    analysis/[id]/report/       F5
    municipality/[id]/          F7
    api/analysis/               lanza el análisis (devuelve Analysis)
    api/agent/                  agente / chat
  domain/
    criteria/types.ts           ★ CONTRATO DE DATOS (Zod). Todo gira alrededor de `Analysis`
    criteria/templates/         6 plantillas JSON + index.ts
    screening/                  F2: cuadrícula H3, fetch por lotes, filtros
    scoring/                    F2: normalización y puntuación (funciones puras + tests)
  agent/
    locatan-mcp.ts              cliente MCP de Locatan (clave en cabecera, protocolo legacy, solo herramientas gratis)
    tools/locatan-fetch.ts      herramienta REST /v1/fetch (respaldo si el MCP cae)
  lib/locatan/                  cliente REST tipado + caché
  report/                       PDF
  db/                           (opcional) Postgres
  components/map/ (+layers/)    MapLibre + deck.gl
  components/{analysis,compare,chat,charts,ui}
data/sample/                    ★ datos reales de Locatan + mocks (ver data/sample/README.md)
scripts/                        fetch-sample, build-mocks, agent-smoke
docs/locatan-fields.json        catálogo público de 274 campos de Locatan
```

### Contrato de datos (`src/domain/criteria/types.ts`)
- `FieldValue` — dato citado: `status` (`ok|absent|out_of_coverage|failed|licence_restricted`), `value`, `unit`, `source`, `vintage`, `confidence`.
- `Criterion` — `field` (clave Locatan), `kind` (`hard` descarta / `soft` puntúa), `op`+`threshold` o `direction`+`weight`, **`rationale`** y **`origin`** (`ai|template|user`).
- `Interpretation` — salida estructurada del agente: `summary`, `businessType`, `templateId`, `region`, `assumptions`, `clarifyingQuestions`, `criteria`.
- `Site` — celda H3 con `values`, `excludedBy`, `score` 0–100, `confidence` 0–1, `rank`, `breakdown`, `explanation` (IA).
- `Analysis` — `brief`, `status`, `interpretation`, `sites`, `agentTrace`, `chat`, `stats`.

**Regla:** un dato `absent/failed/out_of_coverage` es **desconocido**, nunca 0. No descarta un sitio; baja su `confidence`.

---

## 5. Locatan: lo que hay que saber

- Docs: https://www.locatan.com/docs/ · índice para IAs: https://www.locatan.com/docs/llms.txt · OpenAPI: https://www.locatan.com/docs/openapi.json
- Auth: `Authorization: Bearer $LOCATAN_API_KEY` (en `.env.local`, nunca en git). Saldo: `GET /v1/account`.
- **GRATIS:** `POST /v1/fetch`, `POST /v1/fetch/batch` (≤25 puntos), `/v1/geocode`, catálogo, cobertura, `/v1/proximity` en línea recta, `/v1/rent-reference`.
- **DE PAGO — NO USAR SIN PREGUNTAR AL EQUIPO** (saldo: 1 €): `/v1/search` (0,05 €/página), `/v1/parcels/search`, `/v1/enrich` (0,25 €), proximity en coche (0,02 €), Managed Agent.
- Cada campo tiene un `grain`: `point` (celda raster/polígono o distancia calculada en el punto), `unit` (estadística del municipio/sección censal), `street` (solo Barcelona). Los precios son **medias de zona**, no de un solar.
- Cobertura rica en **Cataluña y Andorra**; en el resto de UE solo terreno, inundación, sismo, viento, suelo y cobertura del suelo.
- Datos reales en Lleida/Tarragona (ver `data/sample/README.md`): completos terreno, clima, población, paro, renta, distancias, criminalidad; capacidad de red **de demanda** (consumo, no vertido) 0–25 MW; vacíos Natura 2000 (`failed`), incendio, valor del suelo.
- `fetch/batch` tarda 20–50 s por lote de 25 → **cachear** y precalcular la zona de la demo.
- **MCP:** `https://www.locatan.com/mcp`. Mastra necesita `protocolVersion: "legacy"`. El 28/11 a mediodía devolvía HTTP 500 ("container is not running") → por eso existe la herramienta REST de respaldo. El agente solo tiene acceso a herramientas gratuitas (`FREE_LOCATAN_TOOLS`).

## 6. IA (Gemini vía Mastra)

- Modelo **en uso: `google/gemini-flash-lite-latest`** (`src/agent/model.ts`, cambiable con `AGENT_MODEL`; el ahorro admite `SAVINGS_MODEL`). Pendiente decidir el modelo final con los créditos (50 $).
- Agentes: **enrutador** (modo directo/inverso), **intérprete** (criterios), **explicador** (top 10), **ahorro** (pesos de coste), **oportunidades** (modo inverso). Todos con salida estructurada (Zod), temperatura 0 y **caché en `.cache/ai`** (misma propuesta = misma respuesta; `AI_CACHE=off` la desactiva).
- Con Lite el resultado varía entre ejecuciones sin caché → para la demo, usar análisis ya guardados.

## 7. Premios secundarios MLH (sin forzar nada)
Mastra (agente) · Gemini (modelo) · Auth0 (login, al final) · Tiger Data (Postgres, si hace falta BD) · post en DEV después del hackathon.

---

## 8. Estado

### Hecho (todo en `main`/rama de integración)
- Pipeline completo: landing → enrutador → interpretación → puntuación de 6.345 zonas → explicaciones → ahorro → mapa + panel.
- Comparador, estudio PDF con licencias (`data/locatan-licences.json`), modo inverso con dirección (geocode gratis) y comarca resaltada.
- 117 tests (`npm test`).

### Locatan: qué usamos y qué no
- **Usamos (gratis):** `fetch/batch` (datos precalculados en `.cache/locatan/fetch-cache.json`), `geocode`, `proximity` labor shed en línea recta (población 10/25/50 km en el PDF).
- **De pago, probado y NO disponible en Cataluña (29/11):** búsqueda de parcelas (`parcel_search: false` en ES), Enrich (403 `licence_restricted`: catastro español), proximidad en coche (503: sin motor de rutas), conjuntos `@hospitals`, `@substations`… (no cargados). No se ha gastado ningún crédito.
- "absent" con significado: `flood_zone`, `flood_depth_*`, Seveso (10 km) y **`coast_distance_m` (> 100 km)** → `src/domain/scoring/absent.ts`.

### Validación con casos reales (para el pitch)
- **Prefabricats Pujol** (prefabricados de hormigón, sede en Mollerussa, ~250 M€ 2025, invierte 40 M€ en les Borges Blanques): con un prompt sin lugares (análisis `5a92382b`), **Mollerussa sale 3.ª del top** (4.ª de 788 municipios) y **les Borges Blanques 14.ª** (top 2 %).
- **Torrons Vicens** (turrones) dejó Reus para concentrar la producción en Agramunt: nuestro ranking pone Agramunt por delante de Reus (análisis `2ca954ce`).

### Pendientes
- [ ] Modelo de IA definitivo (y quizá solo para la interpretación).
- [ ] Nombres de campos técnicos en español en el anexo del PDF y en "resto de datos" del comparador.
- [ ] Nombre definitivo del producto (ahora "EMPLAZA") y enlaces del menú de la landing.
- [ ] Suelo industrial: una nave enorme puede salir en zona urbana densa (Locatan no tiene "suelo industrial disponible").
- [ ] Plantilla `rural-tourism` usa `tree_cover_pct` (sin datos) → cambiar por `ndvi_current`.

---

## 9. Arrancar

```bash
npm install
cp .env.example .env.local     # LOCATAN_API_KEY y GOOGLE_GENERATIVE_AI_API_KEY (pedirlas al compañero)
npm run dev                    # http://localhost:3000
npm run smoke:agent            # prueba agente + Gemini + Locatan
npm run sample:mocks           # regenera mocks desde data/sample/locatan-raw.json
```

## 10. Normas de trabajo
- `main` siempre funciona. Una rama por tarea (`feat/...`, `fix/...`) y PR pequeño a `main`.
- No subir `.env.local` ni claves. No hacer llamadas de pago a Locatan sin preguntar.
- Si cambias el contrato (`types.ts`), avisa al otro y regenera los mocks.
