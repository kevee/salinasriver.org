/** How the current flow compares with the range recommended for a place. */
type FlowStatus = 'good' | 'below' | 'above' | 'none'

/**
 * Rates a flow against an access point's or a trip's recommended range.
 * Returns null with no current reading: a missing reading is never "no flow".
 */
const flowStatus = (
  cfs: number | null | undefined,
  flowLow: number,
  flowHigh: number,
): FlowStatus | null => {
  if (cfs == null) return null
  if (cfs <= 0) return 'none'
  if (cfs < flowLow) return 'below'
  if (cfs > flowHigh) return 'above'
  return 'good'
}

export { flowStatus }

export type { FlowStatus }
