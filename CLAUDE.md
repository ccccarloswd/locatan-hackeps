@AGENTS.md

# Instrucciones para agentes de IA

- Lee `README.md` entero antes de empezar: contiene la idea, el reparto de tareas, el contrato de datos y las reglas de Locatan.
- El contrato de datos es `src/domain/criteria/types.ts`. Toda la interfaz consume un `Analysis`; usa los mocks de `data/sample/mocks/` mientras el backend no esté listo.
- **Nunca** hagas llamadas de pago a Locatan (`/v1/search`, `/v1/parcels/search`, `/v1/enrich`, proximity en coche, Managed Agent) sin preguntar. Fetch, fetch/batch, geocode, catálogo y proximity en línea recta son gratis.
- Un dato con `status` distinto de `ok` es desconocido, nunca 0.
- No uses solar ni centros de datos como ejemplo principal (diferenciación respecto al enunciado del reto).
- Responde y documenta en español.
