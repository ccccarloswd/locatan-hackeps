# Emplaza

**Describe tu negocio y descubre dónde implantarlo.** Emplaza convierte una descripción en lenguaje natural en un estudio de emplazamiento sobre **toda Cataluña**: puntúa las 6.345 zonas del territorio con datos oficiales, muestra el resultado en un mapa 3D, explica cada recomendación y genera un informe en PDF con la fuente de cada cifra.

> *"Planta de procesado de fruta, 40 trabajadores, mucha potencia eléctrica para las cámaras frigoríficas y acceso rápido a la autovía."*
> → criterios medibles → 6.345 zonas puntuadas en < 0,2 s → ranking explicado → informe PDF.

Proyecto desarrollado para el reto **Locatan** de la HackEPS 2026 (Lleida).

![Mapa de aptitud de Cataluña con el top de emplazamientos y el ahorro estimado](docs/screenshots/analysis.png)

![Next.js](https://img.shields.io/badge/Next.js-16-black) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6) ![Tests](https://img.shields.io/badge/tests-117%20passing-2ea44f) ![Gemini](https://img.shields.io/badge/IA-Gemini-8e75b2)

---

## Qué hace

| Funcionalidad | Descripción |
|---|---|
| **De texto a criterios** | Un agente de IA traduce la descripción del negocio en 7 grupos de criterios con su importancia, sus requisitos obligatorios y sus avisos. Un validador determinista corrige y acota la respuesta. |
| **Toda Cataluña, al instante** | 6.345 zonas hexagonales H3 (~5 km²) × 86 indicadores de Locatan, puntuadas en menos de 0,2 s. |
| **Mapa 3D y ranking explicado** | Mapa de calor del territorio, top 30 con una separación mínima de 10 km y pilares oro, plata y bronce para el podio. La IA explica cada zona del top 10 citando los datos reales. |
| **Ahorro estimado** | Compara las tres mejores zonas con una "decisión media" (puestos 5–30) y estima la diferencia de coste. |
| **Comparador** | Hasta 3 zonas del top 10, lado a lado, con las métricas ordenadas por importancia y la mejor de cada fila marcada. |
| **Informe en PDF** | Resumen, ahorro, mano de obra disponible a 10, 25 y 50 km, criterios aplicados y un anexo con los 86 datos de la zona, cada uno con su fuente, año, licencia y nivel de confianza. |
| **Modo inverso** | *"Tengo un terreno en Tàrrega, ¿qué negocio monto?"* Acepta un municipio, una comarca o una dirección; calcula el perfil del lugar frente al resto de Cataluña y propone los negocios que mejor encajan. |

## Capturas

### Portada
Se describe el negocio en lenguaje natural, o se indica un lugar para saber qué montar en él.

![Portada](docs/screenshots/landing.png)

### Detalle de una zona
Ahorro estimado desglosado por métrica, explicación de la IA con los datos que la sostienen y nota por criterio.

![Detalle de una zona](docs/screenshots/site.png)

### Comparador
Hasta tres zonas del top 10, con las métricas ordenadas por peso y el mejor valor marcado en cada fila.

![Comparador de zonas](docs/screenshots/compare.png)

### Informe en PDF
Estudio preliminar de emplazamiento con resumen, ahorro, mano de obra, criterios y anexo de datos con su fuente y licencia.

![Informe en PDF](docs/screenshots/report.png)

### Modo inverso
Perfil del lugar frente al resto de Cataluña y negocios que mejor encajan, con su posición calculada en el ranking.

![Modo inverso: qué montar en Tàrrega](docs/screenshots/reverse.png)

## Principios de diseño

- **La IA interpreta, pondera y explica; el código calcula.** Todas las puntuaciones, rankings y cifras salen de funciones puras y testeadas. La IA nunca inventa un número.
- **Un dato desconocido nunca es un 0.** Cada valor lleva un estado (`ok`, `absent`, `failed`, `out_of_coverage`, `licence_restricted`). Si falta, la zona no se penaliza ni se premia: baja su nivel de confianza.
- **"Ausente" puede ser información.** Que no haya zona inundable es una buena noticia; que no haya costa en 100 km es una distancia. Estas reglas están explícitas en [`src/domain/scoring/absent.ts`](src/domain/scoring/absent.ts).
- **Trazabilidad de los datos.** Cada cifra del informe indica su fuente oficial, año, licencia y confianza.
- **Sin respuestas de relleno.** Si falla la IA, se muestra un error claro en lugar de una recomendación genérica.
- **Reproducible.** Todos los agentes usan salida estructurada (Zod), temperatura 0 y caché: la misma propuesta da el mismo resultado.

---

## Cómo funciona

```mermaid
flowchart LR
    A[Descripción del negocio] --> R{Enrutador IA}
    R -- "¿dónde lo monto?" --> I[Intérprete IA<br/>criterios y pesos]
    I --> V[Validador<br/>determinista]
    V --> S[Puntuación<br/>6.345 zonas]
    D[(86 indicadores<br/>Locatan precalculados)] --> S
    S --> T[Top 30<br/>separación ≥ 10 km]
    T --> E[Explicador IA<br/>top 10]
    T --> AH[Ahorro<br/>IA + cálculo]
    E --> UI[Mapa 3D · panel · PDF]
    AH --> UI
    R -- "¿qué monto aquí?" --> P[Perfil del lugar]
    D --> P
    P --> O[Oportunidades IA<br/>+ encaje calculado]
    O --> UI
```

### 1. Datos

Los 86 indicadores de las 6.345 zonas se descargan una sola vez de la API de Locatan (`fetch/batch`) y se guardan en caché. Incluyen, entre otros:
- demografía, renta y paro;
- distancias a autopista, ferrocarril, puerto y aeropuerto;
- capacidad de la red eléctrica;
- riesgos (inundación, Seveso, sismo);
- clima, terreno y usos del suelo.

### 2. Interpretación

Un **enrutador** decide el modo (buscar ubicación o buscar negocio) y detecta el lugar o la dirección, que se geocodifica. El **intérprete** genera los criterios: qué indicador usar, en qué sentido (más es mejor o menos es mejor), su importancia, y si es un requisito obligatorio o solo un aviso. El **validador** elimina indicadores inexistentes, limita los pesos y garantiza la coherencia.

### 3. Puntuación

Es determinista y está en [`src/domain/scoring`](src/domain/scoring):
1. **Normalización por percentiles:** cada indicador se sitúa respecto al resto de Cataluña.
2. **Pesos jerárquicos:** importancia del grupo × importancia del criterio dentro del grupo.
3. **Requisitos:** descartan zonas, que dejan de pintarse en el mapa.
4. **Nota de 0 a 100 y nivel de confianza** según la cobertura de datos de la zona.
5. **Selección del top** con separación espacial, para no devolver diez hexágonos del mismo pueblo.

Si la descripción menciona una región, solo se filtra el ranking: el mapa siempre muestra toda Cataluña.

### 4. Explicación y ahorro

- El **explicador** recibe los valores reales de cada zona del top 10 y redacta sus puntos fuertes y débiles citando las cifras.
- Para el **ahorro**, la IA estima qué parte del coste del negocio depende de cada métrica (con topes). El código compara cada zona del podio con la mediana de los puestos 5–30. Si el resultado es inferior al 2 %, no se muestra.

---

## Stack

| Capa | Tecnologías |
|---|---|
| Aplicación | Next.js 16 (App Router), React, TypeScript, Tailwind CSS 4, shadcn/ui |
| Mapas | MapLibre GL 6, deck.gl 9, h3-js, mapa base CARTO Dark Matter, globo nocturno NASA Black Marble |
| IA | Google Gemini mediante Mastra, salida estructurada con Zod |
| Datos | API de Locatan (`fetch/batch`, `geocode`, `proximity`) |
| Calidad | Vitest (117 tests), ESLint |

## Estructura

```
src/
  app/                    rutas: landing, /analysis/[id] (mapa y panel), /report (PDF), /api
  agent/                  agentes de IA: enrutador, intérprete, explicador, ahorro, oportunidades
  domain/
    criteria/types.ts     contrato de datos (Zod): Analysis, Criterion, Site, FieldValue…
    criteria/templates/   plantillas de criterios por sector
    scoring/              normalización, pesos, reglas de ausencia, ranking, ahorro, encaje
    place.ts              resolución de municipios y comarcas
  server/run-analysis.ts  orquestación del análisis completo
  lib/locatan/            cliente REST tipado de Locatan con caché en disco
  components/             mapa (deck.gl), panel, comparador, oportunidades
data/
  catalonia/grid.json     rejilla H3 de Cataluña
  locatan-licences.json   licencias de cada fuente de datos
scripts/                  precálculo de Cataluña y utilidades de línea de comandos
tests/                    tests unitarios
```

---

## Ejecutar en local

**Requisitos:** Node 20+, una clave de la [API de Locatan](https://www.locatan.com/platform/keys) y una clave de Google AI (Gemini).

```bash
npm install
cp .env.example .env.local      # rellenar LOCATAN_API_KEY y GOOGLE_GENERATIVE_AI_API_KEY
npm run precompute              # descarga los indicadores de toda Cataluña (endpoint gratuito)
npm run dev                     # http://localhost:3000
```

`npm run precompute` usa solo el endpoint gratuito `fetch/batch` y tarda un rato. Si se interrumpe, al relanzarlo continúa donde se quedó.

| Comando | Qué hace |
|---|---|
| `npm test` | Ejecuta los tests |
| `npm run lint` | Lint del proyecto |
| `npm run analysis` | Lanza un análisis completo desde la terminal |
| `npm run interpret` | Prueba solo la interpretación de una descripción |
| `npm run stability` | Comprueba la estabilidad de la IA entre ejecuciones |

Variables opcionales:
- `AGENT_MODEL` y `SAVINGS_MODEL`: cambian el modelo de Gemini (por defecto `gemini-flash-lite-latest`).
- `AI_CACHE=off`: desactiva la caché de respuestas de la IA.

---

## Limitaciones conocidas

- **Cobertura:** la profundidad de datos es completa solo en Cataluña. Fuera de Cataluña, Locatan ofrece muy pocos indicadores.
- **Pesos propuestos por la IA:** los pesos de los criterios los propone la IA y por ahora el usuario no puede editarlos.
- **El ahorro es una estimación orientativa.** Está expresado en porcentaje y se basa en un reparto de costes propuesto por la IA, no en un modelo de costes del negocio en euros.
- **Suelo disponible:** no se tiene en cuenta el suelo industrial disponible ni el catastro (no hay datos abiertos en España). Una nave grande puede recomendarse en una zona urbana densa.
- **Funciones de Locatan no disponibles en España:** búsqueda de parcelas, enriquecimiento catastral y tiempos en coche.

## Próximos pasos

- Criterios y pesos editables, con la justificación de cada uno.
- Desglose de la nota de cada zona por criterio (cuántos puntos aporta cada uno).
- Ahorro en euros a partir de datos del usuario (empleados, envíos, superficie) y costes unitarios con fuente.
- Ampliación a otras regiones a medida que crezca la cobertura de Locatan.

---

## Datos y licencias

Los datos geográficos proceden de la [API de Locatan](https://www.locatan.com/docs/), que agrega fuentes oficiales: ICGC, Idescat, INE, Copernicus, JRC, CNMC, entre otras. La licencia de cada fuente se detalla en [`data/locatan-licences.json`](data/locatan-licences.json) y en el anexo de cada informe PDF.
