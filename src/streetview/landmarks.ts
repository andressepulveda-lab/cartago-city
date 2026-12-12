/**
 * Lugares emblemáticos para el panel de Street View.
 *
 * Las coordenadas son aproximadas (WGS84). Salen del mismo extracto de
 * OpenStreetMap que usa el juego (recuadro oeste −75.928, sur 4.740,
 * este −75.898, norte 4.764), pasadas a latitud y longitud con la
 * proyección local de `scripts/bake_map.py` y redondeadas a 5 decimales
 * (cerca de un metro). No son un levantamiento de campo: se pueden corregir.
 *
 * `id` es el id de fachada que ya usa el juego. `gameId` es el id interno
 * de `public/map/cartago.json`. La cercanía se mide en el mundo 3D, en la
 * puerta del lugar. `lat`/`lng` solo le dicen a Street View dónde buscar.
 * `radius` es el radio, en metros, de `StreetViewService.getPanorama`.
 */

export interface StreetLandmark {
  id: string
  gameId: string
  name: string
  /** Marcadas a propósito: no tratarlas como una medición exacta. */
  approximate: true
  lat: number
  lng: number
  radius: number
  approach: number
}

export const STREET_LANDMARKS: StreetLandmark[] = [
  {
    id: "plaza-de-bolivar",
    gameId: "bolivar",
    name: "Plaza de Bolívar",
    approximate: true,
    lat: 4.74968,
    lng: -75.91318,
    radius: 120,
    approach: 60,
  },
  {
    id: "casa-del-virrey",
    gameId: "virrey",
    name: "Casa del Virrey",
    approximate: true,
    lat: 4.74972,
    lng: -75.91478,
    radius: 80,
    approach: 36,
  },
  {
    id: "catedral",
    gameId: "catedral",
    name: "Catedral de Nuestra Señora del Carmen",
    approximate: true,
    lat: 4.74877,
    lng: -75.91581,
    radius: 80,
    approach: 40,
  },
  {
    id: "galeria",
    gameId: "galeria",
    name: "Galería (plaza de mercado)",
    approximate: true,
    lat: 4.75139,
    lng: -75.9235,
    radius: 80,
    approach: 40,
  },
  {
    id: "puente",
    gameId: "puente",
    name: "Puente sobre el río La Vieja",
    approximate: true,
    lat: 4.75807,
    lng: -75.89906,
    radius: 120,
    approach: 48,
  },
  {
    id: "santiago-plaza",
    gameId: "santiago",
    name: "Centro Comercial Santiago Plaza",
    approximate: true,
    lat: 4.74254,
    lng: -75.91593,
    radius: 80,
    approach: 40,
  },
  {
    id: "coliseo",
    gameId: "coliseo",
    name: "Coliseo",
    approximate: true,
    lat: 4.75246,
    lng: -75.91114,
    radius: 80,
    approach: 40,
  },
  {
    id: "alcaldia",
    gameId: "alcaldia",
    name: "Alcaldía",
    approximate: true,
    lat: 4.74789,
    lng: -75.9096,
    radius: 80,
    approach: 36,
  },
  {
    id: "parque-isleta",
    gameId: "isleta",
    name: "Parque de la Isleta",
    approximate: true,
    lat: 4.75247,
    lng: -75.91065,
    radius: 120,
    approach: 70,
  },
  {
    id: "san-jorge",
    gameId: "sanjorge",
    name: "Iglesia San Jorge",
    approximate: true,
    lat: 4.7491,
    lng: -75.91354,
    radius: 80,
    approach: 36,
  },
]
