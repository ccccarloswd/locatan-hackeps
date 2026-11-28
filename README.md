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

## 2. Funcionalidades

| # | Funcionalidad | Ruta / carpeta | Prioridad |
|---|---|---|---|
| F1 | **Encargo → criterios (IA):** el usuario escribe; el agente devuelve una `Interpretation` (tipo de negocio, supuestos, preguntas, criterios con `rationale`). Criterios editables con sliders. Plantillas = conocimiento previo opcional | `/new`, `src/agent` | Imprescindible |
| F2 | **Búsqueda en dos fases:** cuadrícula H3 sobre la región → `fetch/batch` de Locatan → filtros (hard) → puntuación (soft) | `src/domain/screening`, `src/domain/scoring`, `/api/analysis` | Imprescindible |
| F3 | **Mapa + ranking explicado:** hexágonos rojo→verde, top N, desglose por criterio, "por qué este sitio" redactado por la IA con citas; datos ausentes = "desconocido", nunca 0 | `/analysis/[id]`, `src/components/map`, `src/components/analysis` | Imprescindible |
| F4 | **Comparador** de 2–4 sitios lado a lado | `/analysis/[id]/compare` | Si da tiempo |
| F5 | **Dossier PDF** con todas las fuentes, año, licencia y confianza | `/analysis/[id]/report`, `src/report` | Imprescindible |
| F6 | **Chat de seguimiento:** "prioriza la red eléctrica", "descarta X" → el agente recalcula | panel en `/analysis/[id]`, `src/components/chat`, `/api/agent` | Si da tiempo |
| F7 | **Modo inverso (ayuntamientos):** "¿para qué negocios es bueno mi municipio?" | `/municipality/[id]` | Extra |

**Lo que impresiona es la IA**, no las plantillas: mostrar la traza del agente pensando (`agentTrace`), criterios con su porqué, criterios que la IA añade por su cuenta (`origin: "ai"`), explicaciones redactadas, chat que recalcula.

---

## 3. Diseño visual (se pule al final, juntos)

- **Mapa:** MapLibre GL + deck.gl. Estilo base **oscuro y plano** (CARTO Dark Matter / MapTiler Dataviz Dark), cámara en **perspectiva 3/4** (`pitch` 50–60°, `bearing` ligero). Sin terreno 3D: solo nuestros elementos tienen relieve.
- **Mapa de calor:** `H3HexagonLayer` coloreado por puntuación en gradiente **rojo → ámbar → verde** (con diferencia de luminosidad, apto para daltónicos); opcionalmente extruido por puntuación.
- **Elementos en relieve:** `ScenegraphLayer` con modelos glTF (fábrica, nave, granja…) en los mejores sitios → `public/models/`. Respaldo: columnas extruidas.
- **Extras:** `flyTo` animado al sitio elegido, arcos animados a la infraestructura más cercana (`InfraArcsLayer`), hexágonos que "crecen" al calcular.
- Referencia de estilo: proyecto "PiggyBack Ride" de HackEPS 2025 (mapa oscuro 3/4 con modelos 3D). Nosotros añadimos datos: hexágonos de puntuación, columnas, arcos.
- UI: Tailwind + shadcn/ui, animaciones con Motion, gráficos con Recharts, PDF con react-pdf.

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

- Modelo: `google/gemini-3.8-flash` (constante en `src/agent/model.ts`, cambiable con `AGENT_MODEL`): mejor criterio pero ~50 s y caídas puntuales (503). Alternativa: `gemini-flash-lite-latest` (~10 s, peor criterio). `gemini-3.1-pro` no tiene cuota gratuita. Clave: `GOOGLE_GENERATIVE_AI_API_KEY`. `gemini-2.5-*` ya no está disponible para cuentas nuevas.
- Gemini dio 503 (saturado) el 28/11 → **la búsqueda y la puntuación NO dependen del LLM**; la IA interpreta, explica y conversa. Si falla, la app debe seguir funcionando (mocks / criterios de plantilla).
- Herramientas Mastra: `createTool({ id, description, inputSchema, execute })`. Salida estructurada con Zod (`Interpretation`). Docs locales: `node_modules/@mastra/core/dist/docs/`.

## 7. Premios secundarios MLH (sin forzar nada)
Mastra (agente) · Gemini (modelo) · Auth0 (login, al final) · Tiger Data (Postgres, si hace falta BD) · post en DEV después del hackathon.

---

## 8. Estado y tareas

### Hecho
- [x] Repo, estructura de carpetas, dependencias
- [x] Conexión Locatan (REST probada; MCP con respaldo REST) y agente Mastra mínimo (`npm run smoke:agent`) — PR #1
- [x] Datos reales de 253 celdas + contrato de datos + 6 plantillas + 9 mocks (`npm run sample:fetch`, `npm run sample:mocks`) — PR #2

### Reparto
**Carlos — datos, backend e IA**
- [ ] `src/lib/locatan`: cliente REST tipado (fetch, fetch/batch con reintentos para `failed`) + caché en disco/memoria
- [ ] `src/domain/scoring`: normalización y puntuación reales + tests (vitest)
- [ ] `src/domain/screening`: cuadrícula H3 por región + fetch por lotes + filtros hard
- [ ] `src/agent`: agente "intérprete" (brief → `Interpretation` con salida estructurada), agente "explicador" (top N → `SiteExplanation` con citas)
- [ ] `/api/analysis`: orquesta interpretar → buscar → puntuar → explicar, devolviendo `Analysis` (y progreso para la traza)
- [ ] `/api/agent`: chat que modifica criterios y recalcula (F6)

**Miquel — mapa e interfaz (con los mocks de `data/sample/mocks/`)**
- [ ] `src/components/map`: MapLibre oscuro en 3/4 + `ScoreHexLayer` (H3, rojo→verde) leyendo `Analysis.sites`
- [ ] `/new`: caja de encargo + plantillas como sugerencias + vista de la `Interpretation` (criterios con su porqué, sliders de pesos, supuestos, preguntas)
- [ ] `/analysis/[id]`: mapa + ranking + panel del sitio (desglose, explicación, citas) + traza del agente animada
- [ ] Estados: `in-progress`, `error`, `no-results` (hay mocks para cada uno)
- [ ] `/analysis/[id]/report`: dossier PDF
- [ ] `/analysis/[id]/compare` (si da tiempo)

**Juntos al final:** diseño visual (3D, modelos, animaciones, landing), demo y pitch, entrega.

### Pendientes apuntados
- [ ] Plantilla `rural-tourism`: usa `tree_cover_pct`, que no tiene datos en Cataluña → cambiar por `ndvi_current` (vegetación).
- [ ] Revisar que todas las plantillas solo usen campos de `src/lib/locatan/fields.ts` (los precalculados).
- [ ] Modelo del agente: ahora `gemini-flash-lite-latest`. `gemini-3.8-flash` razona mejor pero tarda ~50-200 s y su plan gratuito solo da **20 peticiones/día** (se agotó el 28/11). Para la demo: valorar activar facturación en Google AI Studio o reutilizar interpretaciones guardadas.
- [ ] **Suelo industrial:** una nave de 15.000 m² salió en 1.ª posición en Barcelona ciudad, donde no hay suelo disponible. Locatan no tiene "suelo industrial disponible" → añadir un requisito/aviso (p. ej. excluir `land_cover_class = built_up` con densidad de población muy alta) o que la IA lo tenga en cuenta para naves grandes.
- [ ] **Estabilidad de la IA (cuando tengamos el modelo definitivo):** ya hay temperatura 0 y caché (misma propuesta = mismo resultado). Con Lite, 3 ejecuciones sin caché dan región/requisitos/top 5 distintos (`AI_CACHE=off npm run stability -- 3 "..."`). Si el modelo final sigue variando: (1) reglas frontera aplicadas en el validador (p. ej. requisito de pendiente ≤ 15° → aviso), (2) región por tabla fija provincia → comarcas, (3) consenso de 3 respuestas en paralelo.
- [ ] **Top repetido:** varias celdas del mismo municipio copan el top 10 → valorar máximo 2 por municipio en el top que se muestra/explica.

### Punto de unión
La interfaz carga un mock (`data/sample/mocks/analysis.agrifood.json`). Cuando `/api/analysis` esté listo, se cambia la carga por la llamada: **mismo tipo `Analysis`**, la interfaz no se toca.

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
