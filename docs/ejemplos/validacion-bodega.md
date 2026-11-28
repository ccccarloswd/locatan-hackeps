# Ejemplo de validación: bodega con enoturismo

> La respuesta de la IA de este ejemplo está **escrita a mano** (todavía no llamamos a Gemini) con 4 errores típicos metidos a propósito. La validación se ejecuta **de verdad** sobre los datos reales de Locatan descargados.

## 1. Propuesta del cliente (entrada)

> *"Queremos abrir una bodega de vino natural con enoturismo, 8 trabajadores. Zona del Priorat o del Penedès."*

## 2. Respuesta de la IA (simulada)

| Tipo | Contenido |
|---|---|
| Comarcas | `Priorat`, `Penedès Viticola` ❌ (no existe) |
| Criterios | Entorno (crítico), Logística (alto), Riesgos (alto), Servicios (medio) |
| Métricas | Radiación solar (crítica, más es mejor) · Lluvia (alta, menos es mejor) · Pendiente (media, **más es mejor**) · `vineyard_area_ha` ❌ (no existe) · Vía rápida · Aeropuerto · Alojamiento cercano · Valor del suelo |
| Restricciones | Pendiente ≤ 3° (**exclude**) · Suelo `vineyard` o `cropland` (exclude) ❌ (`vineyard` no existe) · Sin zona inundable alta (exclude) |

## 3. Qué dice la validación

### Primer intento → ❌ se devuelve a la IA para que corrija
**Errores (los corrige la IA):**
- La comarca "Penedès Viticola" no existe. Elige solo de la lista de comarcas.
- La métrica "vineyard_area_ha" no existe en el catálogo.
- Categorías inexistentes en "land_cover_class": vineyard. Valores válidos: cropland, tree_cover, shrubland, grassland, built_up, bare, water, wetland.

### Segundo intento (la IA corrige) → ✅ válido
**Arreglos automáticos (los hace nuestro código):**
- Métrica quitada por falta de datos (0 % de zonas): `land_value_eur_m2` (solo existe en Barcelona).

**Información (no cambia nada; se mostrará en la traza y en la interfaz):**
- "Pendiente máxima ≤ 3°" (exclude): no la cumplen 36 de 39 zonas (92 %).
- "Suelo agrícola" (exclude): no la cumplen 26 de 39 zonas (67 %).
- "Sin inundación" (exclude): no la cumplen 0 de 39 zonas.

> Un requisito que descarta mucho **se mantiene**: si el negocio lo necesita, está bien que descarte. Que sea requisito (`exclude`) o aviso (`warn`) lo decide la IA según la propuesta, no el porcentaje.

## 4. Resultado final (lo que recibe la puntuación)

| Tipo | Criterio | Regla |
|---|---|---|
| **Descarta** | Pendiente máxima | ≤ 3° |
| **Descarta** | Suelo agrícola | = cultivo |
| **Descarta** | Sin inundación | zona inundable ≠ alta |
| Entorno · crítica | Radiación solar | más es mejor |
| Entorno · alta | Lluvia anual | menos es mejor |
| Entorno · media | Pendiente | más es mejor |
| Logística · alta | Distancia a vía rápida | menos es mejor |
| Logística · media | Aeropuerto | menos es mejor |
| Servicios · media | Alojamiento cercano | menos es mejor |

Región: **Priorat, Alt Penedès**.

## 5. Lo que la validación NO detecta (todavía)

- **Contradicciones de razonamiento:** la pendiente puntúa "más es mejor" (laderas para la viña) pero a la vez hay un aviso por pendiente > 3° (bodega llana). Las dos cosas tienen sentido por separado (viña en ladera, edificio en llano), pero juntas confunden.
- **Criterios declarados sin métricas** (Riesgos): no rompen nada (no pesan), pero la IA los ha pensado y no los ha usado.
- Si la IA elige mal la dirección (p. ej. "más lluvia es mejor"), no hay forma automática de saberlo: para eso está el `rationale` visible y que el usuario pueda corregir.
