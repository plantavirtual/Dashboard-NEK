/* La limpieza, las estimaciones y la normalización viven en src/data/registros.ts y corren una sola vez en el worker,
   antes de que el mapa o el tablero lean los datos. Este archivo solo las reexporta para el tablero. */
export * from "../data/registros";
