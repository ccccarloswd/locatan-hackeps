@AGENTS.md

# Instructions for AI agents

- Read the whole `README.md` before you start: it describes the product, the architecture and the data contract.
- The data contract is `src/domain/criteria/types.ts`. The whole interface consumes an `Analysis`; use the mocks in `data/sample/mocks/` while the backend is not ready.
- **Never** make paid Locatan calls (`/v1/search`, `/v1/parcels/search`, `/v1/enrich`, driving-mode proximity, Managed Agent) without asking. Fetch, fetch/batch, geocode, the catalogue and straight-line proximity are free.
- A value whose `status` is not `ok` is unknown, never 0.
- Do not use solar farms or data centres as the main example (to stand apart from the challenge brief).
- Reply to the user in Spanish. Repository documentation is written in English.
