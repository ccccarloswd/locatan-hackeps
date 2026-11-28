/**
 * Campos de Locatan que PRECALCULAMOS para toda Cataluña: los útiles para cualquier tipo de
 * negocio. Se han descartado los inútiles para puntuar (nombres de bares, alturas de
 * aerogeneradores, metadatos de radios de búsqueda, duplicados de inundación, campos que
 * Locatan aún no sirve como zoning_class, campos solo de Andorra o solo de Barcelona) y los que
 * en la prueba del 28/11 no devolvieron ningún dato en Cataluña (tree_cover_pct, wildfire_risk_class...).
 *
 * El agente SOLO puede elegir métricas de esta lista.
 */
export const PRECOMPUTED_FIELDS = [
  // Situación (contexto)
  "municipality", "comarca",
  // Terreno y suelo
  "elevation_m", "slope_deg", "aspect_cardinal", "land_cover_class", "land_use_class", 
  "ndvi_current", "ndvi_change_5y", "soil_texture_class", "soil_ph", "soil_organic_carbon_g_kg", "bedrock_depth_m",
  // Agua y costa
  "water_distance_m", "coast_distance_m",
  // Riesgos
  "flood_zone", "flood_depth_100y_m", "flood_depth_100y_jrc_m", "within_floodplain_jrc",
  "seismic_pga_eshm20_g", "landslide_hazard_class", "rockfall_hazard_class",
  "collapse_hazard_class", "ground_hazard_class", "wildfire_high_risk_municipality",
  "wildfire_burned_since_1986", "distance_to_nearest_seveso_m", "nearest_seveso_tier",
  "nearest_natura2000_distance_m",
  // Energía
  "grid_capacity_available_mw", "grid_capacity_substation_name", "grid_capacity_node_distance_m",
  "nearest_substation_distance_m", "nearest_substation_voltage_kv", "substations_within_5km_count",
  "nearest_hv_line_distance_m", "max_hv_line_voltage_kv_within_5km", "hv_lines_within_5km_count",
  "nearest_gas_pipeline_distance_m", "gas_pipelines_within_5km_count", "nearest_transformer_distance_m",
  "mean_wind_speed_100m_ms", "wind_capacity_factor_pct",
  // Clima
  "solar_mj_m2_year", "rainfall_mm_year", "temp_avg_c",
  // Conectividad
  "nearest_major_road_distance_m", "nearest_major_road_class", "nearest_major_road_name",
  "nearest_rail_line_distance_m", "nearest_long_haul_rail_corridor_distance_m",
  "nearest_airport_distance_m", "airports_within_25km_count", "nearest_port_distance_m",
  // Servicios
  "nearest_school_distance_m", "nearest_pharmacy_distance_m", "nearest_grocery_store_distance_m",
  "nearest_shopping_centre_distance_m", "nearest_fire_station_distance_m", "nearest_fuel_station_distance_m",
  "nearest_bank_distance_m", "nearest_restaurant_distance_m", "nearest_lodging_distance_m", "poi_count_1km",
  // Personas
  "population", "population_density_km2", 
  "mean_age_years", "higher_ed_pct", "foreign_born_pct", 
  "unemployment_rate_pct", "employment_rate_pct", "unemployed_registered_people",
  // Economía y mercado
  "gross_income_per_household_eur", "net_income_per_capita_eur", "gdp_per_capita_eur", "at_risk_of_poverty_pct",
  "gini_index", "rent_est_eur_m2_month", "rent_eur_month", "sale_price_mean_eur_m2", "land_value_eur_m2",
  "rented_dwellings_pct", "tourist_dwellings", "dwellings_started_year", 
  // Agua y seguridad
  "water_l_per_cap_day", "crime_rate_permille",
] as const;

export type PrecomputedField = (typeof PRECOMPUTED_FIELDS)[number];
