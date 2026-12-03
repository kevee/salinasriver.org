/**
 * A model of the Salinas River system, listed upstream to downstream.
 *
 * The river flow diagram is drawn from this list. To add a gauge, a
 * tributary or a reservoir, add a station here; the layout and the page
 * follow from it.
 */

type ReservoirId = 'santaMargarita' | 'nacimiento' | 'sanAntonio'

type StationKind =
  | 'gauge' // a USGS stream gauge
  | 'reservoir' // a lake behind a dam
  | 'release' // water leaving a dam, gauged or not
  | 'marker' // a place on the river with no measurement

type StationText = {
  name: string
  /** A short line of context shown under the name. */
  note?: string
  /** Text of the link to the station's page. Required when `link` is set. */
  linkText?: string
}

type Station = {
  id: string
  kind: StationKind
  /** The mainstem, or a tributary drawn in the side lane. */
  lane: 'main' | 'tributary'
  /** USGS site number, when the station is gauged. */
  usgs?: number
  /** Name of the matching entry in data/gauges.ts, for flood thresholds. */
  gauge?: string
  reservoir?: ReservoirId
  /** True on the last station of a tributary, where it meets the mainstem. */
  joins?: boolean
  /** True where the river ends. Drawn as the river mouth. */
  mouth?: boolean
  /**
   * Miles up the Salinas from its mouth, measured along the river. On a
   * tributary, only the last station has one: where the tributary joins.
   * Access points are placed between stations by river mile. To measure a
   * new station, run scripts/calculate-river-miles.mjs with its coordinates.
   */
  riverMile?: number
  /** Site path of a page that explains this station, without the language. */
  link?: string
  translate: { en: StationText; es: StationText }
}

const stations: Station[] = [
  {
    id: 'santaMargaritaLake',
    kind: 'reservoir',
    lane: 'main',
    reservoir: 'santaMargarita',
    riverMile: 157.8,
    translate: {
      en: { name: 'Santa Margarita Lake', note: 'Behind Salinas Dam' },
      es: { name: 'Lago Santa Margarita', note: 'Detrás de la presa Salinas' },
    },
  },
  {
    id: 'santaMargarita',
    kind: 'gauge',
    lane: 'main',
    usgs: 11145500,
    riverMile: 147.9,
    translate: {
      en: { name: 'Santa Margarita' },
      es: { name: 'Santa Margarita' },
    },
  },
  {
    id: 'paso',
    kind: 'gauge',
    lane: 'main',
    usgs: 11147500,
    gauge: 'paso',
    riverMile: 124.7,
    translate: {
      en: { name: 'Paso Robles' },
      es: { name: 'Paso Robles' },
    },
  },
  {
    id: 'nacimientoInflow',
    kind: 'gauge',
    lane: 'tributary',
    usgs: 11148900,
    translate: {
      en: {
        name: 'Nacimiento River',
        note: 'Flowing into Lake Nacimiento',
      },
      es: {
        name: 'Río Nacimiento',
        note: 'Entrada al lago Nacimiento',
      },
    },
  },
  {
    id: 'nacimientoLake',
    kind: 'reservoir',
    lane: 'tributary',
    usgs: 11149300,
    reservoir: 'nacimiento',
    translate: {
      en: { name: 'Lake Nacimiento' },
      es: { name: 'Lago Nacimiento' },
    },
  },
  {
    id: 'nacimientoRelease',
    kind: 'release',
    lane: 'tributary',
    usgs: 11149400,
    reservoir: 'nacimiento',
    joins: true,
    link: '/overview/dam-release',
    riverMile: 107.6,
    translate: {
      en: {
        name: 'Nacimiento Dam release',
        note: 'Joins the Salinas south of Bradley',
        linkText: 'Dam release schedule',
      },
      es: {
        name: 'Desembalse de la presa de Nacimiento',
        note: 'Se une al Salinas al sur de Bradley',
        linkText: 'Calendario de desembalses',
      },
    },
  },
  {
    id: 'sanAntonioInflow',
    kind: 'gauge',
    lane: 'tributary',
    usgs: 11149900,
    translate: {
      en: {
        name: 'San Antonio River',
        note: 'Flowing into Lake San Antonio',
      },
      es: {
        name: 'Río San Antonio',
        note: 'Entrada al lago San Antonio',
      },
    },
  },
  {
    id: 'sanAntonioLake',
    kind: 'reservoir',
    lane: 'tributary',
    usgs: 11150100,
    reservoir: 'sanAntonio',
    translate: {
      en: { name: 'Lake San Antonio' },
      es: { name: 'Lago San Antonio' },
    },
  },
  {
    id: 'sanAntonioRelease',
    kind: 'release',
    lane: 'tributary',
    reservoir: 'sanAntonio',
    joins: true,
    link: '/overview/dam-release',
    riverMile: 103.3,
    translate: {
      en: {
        name: 'San Antonio Dam release',
        note: 'Joins the Salinas south of Bradley',
        linkText: 'Dam release schedule',
      },
      es: {
        name: 'Desembalse de la presa de San Antonio',
        note: 'Se une al Salinas al sur de Bradley',
        linkText: 'Calendario de desembalses',
      },
    },
  },
  {
    id: 'bradley',
    kind: 'gauge',
    lane: 'main',
    usgs: 11150500,
    gauge: 'bradley',
    riverMile: 96.4,
    translate: {
      en: { name: 'Bradley' },
      es: { name: 'Bradley' },
    },
  },
  {
    id: 'sanLorenzo',
    kind: 'gauge',
    lane: 'tributary',
    usgs: 11151300,
    joins: true,
    riverMile: 68.3,
    translate: {
      en: { name: 'San Lorenzo Creek', note: 'Joins at King City' },
      es: { name: 'Arroyo San Lorenzo', note: 'Se une en King City' },
    },
  },
  {
    id: 'kingCity',
    kind: 'gauge',
    lane: 'main',
    usgs: 11151540,
    gauge: 'kingCity',
    riverMile: 67.4,
    translate: {
      en: { name: 'King City' },
      es: { name: 'King City' },
    },
  },
  {
    id: 'soledad',
    kind: 'gauge',
    lane: 'main',
    usgs: 11151700,
    gauge: 'soledad',
    riverMile: 46.3,
    translate: {
      en: { name: 'Soledad' },
      es: { name: 'Soledad' },
    },
  },
  {
    id: 'arroyoSeco',
    kind: 'gauge',
    lane: 'tributary',
    usgs: 11152050,
    joins: true,
    riverMile: 45.4,
    translate: {
      en: { name: 'Arroyo Seco', note: 'Joins below Soledad' },
      es: { name: 'Arroyo Seco', note: 'Se une abajo de Soledad' },
    },
  },
  {
    id: 'chualar',
    kind: 'gauge',
    lane: 'main',
    usgs: 11152300,
    gauge: 'chualar',
    riverMile: 28,
    translate: {
      en: { name: 'Chualar' },
      es: { name: 'Chualar' },
    },
  },
  {
    id: 'spreckels',
    kind: 'gauge',
    lane: 'main',
    usgs: 11152500,
    gauge: 'spreckles',
    riverMile: 13.4,
    translate: {
      en: { name: 'Spreckels', note: 'The last gauge before the ocean' },
      es: { name: 'Spreckels', note: 'El último medidor antes del mar' },
    },
  },
  {
    id: 'diversionFacility',
    kind: 'marker',
    lane: 'main',
    link: '/overview/rubber-dam',
    riverMile: 5,
    translate: {
      en: {
        name: 'Salinas River Diversion Facility',
        note: 'The rubber dam. Not gauged.',
        linkText: 'About the rubber dam',
      },
      es: {
        name: 'Instalación de desvío del río Salinas',
        note: 'El dique de goma. Sin medidor.',
        linkText: 'Acerca del dique de goma',
      },
    },
  },
  {
    id: 'mouth',
    kind: 'marker',
    lane: 'main',
    mouth: true,
    riverMile: 0,
    translate: {
      en: { name: 'Salinas River Lagoon and Monterey Bay' },
      es: { name: 'Laguna del río Salinas y bahía de Monterey' },
    },
  },
]

export { stations }

export type { Station, StationKind, StationText, ReservoirId }
