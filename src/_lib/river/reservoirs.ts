import type { ReservoirId } from './system.js'

/**
 * Fixed facts about each reservoir. None of these come from a live feed, so
 * each one names the document it was read from.
 */
type Reservoir = {
  id: ReservoirId
  /** Storage when full, in acre-feet. */
  capacity: number
  /** Water surface elevation when full, in feet. */
  fullElevation: number
  /** Storage levels marked on the tank, in acre-feet. */
  marks: {
    /** Below this, the agency stops normal releases. */
    minimumPool?: number
    /** Above this, water is in the flood pool. */
    spillway?: number
  }
  /** Where the live storage figure comes from. */
  storageSource: { name: { en: string; es: string }; url: string }
  /** Where the capacity and pool figures come from. */
  capacitySource: string
}

const MCWRA_DAMS =
  'https://www.countyofmonterey.gov/government/government-links/water-resources-agency/projects-facilities/dams-and-reservoirs'

const SLO_SALINAS_RESERVOIR =
  'https://wr.slocountywater.org/site/?site_id=25&site=2d50a617-2e23-4efc-a9be-e3a2c4a7100b'

const reservoirs: Record<ReservoirId, Reservoir> = {
  santaMargarita: {
    id: 'santaMargarita',
    // 2024 bathymetric resurvey, at the spillway
    capacity: 22320,
    fullElevation: 1303.59,
    marks: {},
    storageSource: {
      name: {
        en: 'San Luis Obispo County',
        es: 'Condado de San Luis Obispo',
      },
      url: SLO_SALINAS_RESERVOIR,
    },
    capacitySource: SLO_SALINAS_RESERVOIR,
  },
  nacimiento: {
    id: 'nacimiento',
    // Full at 800 ft, the top of the inflatable spillway gates
    capacity: 377900,
    fullElevation: 800,
    marks: {
      // 687.8 ft
      minimumPool: 22300,
      // 787.75 ft, the concrete spillway. Full pool less the 66,587 AF flood pool.
      spillway: 311313,
    },
    storageSource: {
      name: { en: 'CDEC', es: 'CDEC' },
      url: 'https://cdec.water.ca.gov/dynamicapp/QueryDaily?s=NCM',
    },
    capacitySource: MCWRA_DAMS,
  },
  sanAntonio: {
    id: 'sanAntonio',
    // Full at the 780 ft spillway
    capacity: 335000,
    fullElevation: 780,
    marks: {
      // 666 ft
      minimumPool: 23000,
    },
    storageSource: {
      name: { en: 'CDEC', es: 'CDEC' },
      url: 'https://cdec.water.ca.gov/dynamicapp/QueryDaily?s=ATN',
    },
    capacitySource: MCWRA_DAMS,
  },
}

/** CDEC station codes for the reservoirs CDEC reports daily storage for. */
const cdecStations: Partial<Record<ReservoirId, string>> = {
  nacimiento: 'NCM',
  sanAntonio: 'ATN',
}

export { reservoirs, cdecStations, SLO_SALINAS_RESERVOIR }

export type { Reservoir }
