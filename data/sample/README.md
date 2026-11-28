# Datos de prueba

| Archivo | Qué es |
|---|---|
| `locatan-raw.json` | Respuestas **reales** de Locatan (`/v1/fetch/batch`, gratis) para 253 celdas H3 (res 7): 176 en Lleida (Segrià, Noguera, Pla d'Urgell, Garrigues) y 61 en el Camp de Tarragona. 40 campos por celda. Se regenera con `npm run sample:fetch`. |
| `mocks/analysis.*.json` | `Analysis` completos (ver `src/domain/criteria/types.ts`) construidos a partir de los datos reales. Se regeneran con `npm run sample:mocks` (no llama a ninguna API). |

## Mocks

| Mock | Para probar |
|---|---|
| `analysis.agrifood` | **Principal.** Planta agroalimentaria en Lleida, con chat, criterio añadido por la IA y casos raros: sitio con 3 datos ausentes, sitio con un dato `failed`, sitio con todo en confianza baja |
| `analysis.logistics` / `livestock` / `residence` / `industry` / `tourism` | Otros sectores y zonas |
| `analysis.in-progress` | Pantalla mientras la IA trabaja (`status: "screening"`, traza parcial, sin sitios) |
| `analysis.error` | Fallo de Locatan / LLM |
| `analysis.no-results` | Todos los sitios descartados por restricciones |

La puntuación y las explicaciones de los mocks son **provisionales** (script sencillo). La puntuación real va en `src/domain/scoring` y las explicaciones las redacta el agente.

## Lo que devuelve Locatan en estas zonas (para tenerlo en cuenta)

- Completos: terreno, clima, población, paro, renta, distancias (carretera, tren, subestación, servicios), criminalidad.
- Casi completos: capacidad de red (0–25 MW, `out_of_coverage` en algunas celdas), alquiler estimado, uso del suelo.
- Escasos: inundación (solo donde hay riesgo), Seveso.
- Vacíos o fallando: Natura 2000 (`failed`), riesgo de incendio, valor del suelo, población activa, precio de venta (solo Lleida ciudad).
