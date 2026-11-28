/**
 * POLÍTICA DE CAMPOS: limita la libertad de la IA donde se puede equivocar.
 * "Mejor ser generales que específicos mal hechos".
 */

/**
 * Campos cuya dirección NO depende del negocio: siempre es la misma.
 * Si la IA pone la contraria, el validador la corrige.
 */
export const FIXED_DIRECTION: Record<string, "higher_better" | "lower_better"> = {
  crime_rate_permille: "lower_better",
  flood_depth_100y_m: "lower_better",
  flood_depth_100y_jrc_m: "lower_better",
  seismic_pga_eshm20_g: "lower_better",
  distance_to_nearest_seveso_m: "higher_better",
  grid_capacity_available_mw: "higher_better",
  at_risk_of_poverty_pct: "lower_better",
};

/**
 * Campos ESPECIALIZADOS (agronomía, clima fino, suelo): su dirección depende de conocimiento experto
 * que la IA no tiene garantizado (¿más lluvia es mejor para la viña? ¿pH alto o bajo?).
 * No se usan para puntuar; se muestran como contexto en la ficha del sitio y en el dossier.
 */
export const CONTEXT_ONLY = new Set<string>([
  "rainfall_mm_year",
  "temp_avg_c",
  "soil_ph",
  "soil_organic_carbon_g_kg",
  "bedrock_depth_m",
  "ndvi_current",
  "ndvi_change_5y",
  "mean_wind_speed_100m_ms",
  "wind_capacity_factor_pct",
]);
