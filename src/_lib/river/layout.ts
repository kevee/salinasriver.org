/**
 * Pure layout for the river flow diagram. No network and no DOM, so every
 * rule here can be tested directly (see layout.test.ts).
 *
 * The diagram is a list of rows, like a git commit graph. Each row has a
 * mainstem lane and a tributary lane. A row's drawing is split at its node:
 * the "head" runs from the top of the row down to the node, and the "tail"
 * runs from the node to the bottom of the row and stretches with the text.
 */

/**
 * Flow at a row, in cfs:
 * - a number is a measurement (0 is a dry river)
 * - null means the station measures flow but has no current reading
 * - undefined means the station does not measure flow (a lake, a marker)
 */
type Flow = number | null | undefined

type LayoutRow = {
  id: string
  lane: 'main' | 'tributary'
  flow: Flow
  /** Last row of a tributary: its tail curves into the mainstem. */
  joins?: boolean
  /**
   * A place on the mainstem that the river runs past, such as an access
   * point. It measures nothing and never changes how wide the river is drawn.
   */
  passes?: boolean
}

/** A stretch of river between two heights of a row. */
type Segment = {
  /** Flow at the upstream end. Null when unknown. */
  from: number | null
  /** Flow at the downstream end. Null when unknown. */
  to: number | null
}

type LaneSegments = {
  head: Segment | null
  tail: Segment | null
}

type RowLayout = {
  id: string
  main: LaneSegments
  tributary: LaneSegments
  /** True when the tributary tail is the curve into the mainstem. */
  joins: boolean
}

const GRAPH_WIDTH = 110
const MAIN_X = 32
const TRIBUTARY_X = 78
/** Drawn size of a reservoir tank, in pixels. */
const TANK_SIZE = 60
/** Height of the fixed head drawing. The node sits at its bottom edge. */
const HEAD_HEIGHT = 24
/** The shorter head of a row the river runs past, which has less to say. */
const PASS_HEAD_HEIGHT = 16
/** The tail is drawn in a 100-unit tall box and stretched to the row. */
const TAIL_HEIGHT = 100

const MIN_WIDTH = 3
const MAX_WIDTH = 34
/** Width of the line drawn for a dry or unmeasured reach. */
const LINE_WIDTH = 3
/** Chosen so about 800 cfs reaches the maximum width. */
const WIDTH_SCALE = 1.2

/**
 * Ribbon width in pixels for a flow. Width grows with the square root of
 * flow, so a flood does not swamp the picture and low flows stay visible.
 */
const ribbonWidth = (cfs: number): number => {
  if (cfs <= 0) return 0
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, WIDTH_SCALE * Math.sqrt(cfs)))
}

type SegmentState = 'water' | 'dry' | 'unknown'

const segmentState = (segment: Segment): SegmentState => {
  if (segment.from === null || segment.to === null) return 'unknown'
  if (segment.from <= 0 && segment.to <= 0) return 'dry'
  return 'water'
}

/**
 * Works out the segments for one lane's chain of rows (the mainstem, or one
 * tributary), top to bottom.
 *
 * - A measured row draws its own flow at its node.
 * - Between two measured rows the ribbon tapers, meeting halfway.
 * - A row that does not measure flow takes the flow above it on the way in
 *   and the flow below it on the way out. That is how a lake shows inflow
 *   above and release below.
 * - `holds[i]` keeps row i's flow all the way to the next row. The mainstem
 *   uses it where tributary rows sit in between; layoutRows then widens the
 *   mainstem at each confluence.
 */
const chainSegments = (flows: Flow[], holds: boolean[]): LaneSegments[] => {
  const nearest = (index: number, step: 1 | -1): Flow => {
    for (let i = index + step; i >= 0 && i < flows.length; i += step) {
      if (flows[i] !== undefined) return flows[i]
    }
    return undefined
  }

  /** Flow where row i meets row i + 1. */
  const boundary = (i: number): number | null => {
    const above = flows[i]
    const below = flows[i + 1]
    if (above === undefined) {
      const down = nearest(i, 1)
      const up = nearest(i, -1)
      return down !== undefined ? down : up !== undefined ? up : null
    }
    if (below === undefined || holds[i]) return above
    if (above === null) return below
    if (below === null) return above
    return (above + below) / 2
  }

  return flows.map((flow, i) => {
    const isFirst = i === 0
    const isLast = i === flows.length - 1
    const into = isFirst ? null : boundary(i - 1)
    const out = isLast ? null : boundary(i)
    return {
      head: isFirst
        ? null
        : { from: into, to: flow === undefined ? into : flow },
      tail: isLast
        ? null
        : { from: flow === undefined ? out : flow, to: out },
    }
  })
}

/** Lays out the rows that are stations: everything the river does not pass. */
const layoutStations = (rows: LayoutRow[]): RowLayout[] => {
  const layouts: RowLayout[] = rows.map((row) => ({
    id: row.id,
    main: { head: null, tail: null },
    tributary: { head: null, tail: null },
    joins: false,
  }))

  // The mainstem chain
  const mainIndexes = rows.flatMap((row, i) => (row.lane === 'main' ? [i] : []))
  const holds = mainIndexes.map(
    (rowIndex, i) =>
      i < mainIndexes.length - 1 && mainIndexes[i + 1] - rowIndex > 1,
  )
  const mainSegments = chainSegments(
    mainIndexes.map((i) => rows[i].flow),
    holds,
  )
  mainIndexes.forEach((rowIndex, i) => {
    layouts[rowIndex].main = mainSegments[i]
    const through = mainSegments[i].tail
    if (!through) return
    // The mainstem passes through the tributary rows below it. Where a
    // tributary joins, the mainstem widens by the tributary's flow: a rough
    // estimate that keeps the picture continuous until the next gauge.
    let carry = through.to
    let passed = false
    for (let r = rowIndex + 1; r < rows.length && rows[r].lane !== 'main'; r++) {
      const before = carry
      const joining = rows[r].joins ? rows[r].flow : undefined
      if (carry !== null && typeof joining === 'number') carry += joining
      layouts[r].main = {
        head: { from: before, to: before },
        tail: { from: before, to: carry },
      }
      passed = true
    }
    // The next gauge on the mainstem tapers in from the estimate
    const next = mainIndexes[i + 1]
    const nextHead = next !== undefined ? mainSegments[i + 1].head : null
    if (passed && nextHead) nextHead.from = carry
  })

  // Each tributary is a run of tributary rows that ends at a join
  let group: number[] = []
  rows.forEach((row, rowIndex) => {
    if (row.lane !== 'tributary') return
    group.push(rowIndex)
    if (!row.joins) return
    const flows = group.map((i) => rows[i].flow)
    const segments = chainSegments(
      flows,
      flows.map(() => false),
    )
    group.forEach((i, j) => {
      layouts[i].tributary = segments[j]
    })
    // The last row's tail is the curve into the mainstem
    const last = flows[flows.length - 1]
    const joinFlow = last === undefined ? null : last
    layouts[rowIndex].tributary.tail = { from: joinFlow, to: joinFlow }
    layouts[rowIndex].joins = true
    group = []
  })

  return layouts
}

/**
 * Lays out every row of the diagram.
 *
 * Stations are laid out first, as if nothing else were there. The rows the
 * river runs past are then threaded onto the mainstem below their station.
 * Between two mainstem stations they share the taper, so the ribbon narrows
 * or widens evenly through them. Below a tributary row they keep the width
 * the mainstem has there, so a confluence still widens in its own row.
 */
const layoutRows = (rows: LayoutRow[]): RowLayout[] => {
  const stations = layoutStations(rows.filter((row) => !row.passes))
  const layouts: RowLayout[] = []
  let station = 0
  let i = 0
  while (i < rows.length) {
    if (!rows[i].passes) {
      layouts.push(stations[station++])
      i++
      continue
    }
    let end = i
    while (end < rows.length && rows[end].passes) end++
    const count = end - i
    const above = i > 0 ? layouts[layouts.length - 1] : undefined
    const through = above ? above.main.tail : null
    const tapers = rows[i - 1]?.lane === 'main'
    /** Flow after `step` of the run's `count + 1` stretches of river. */
    const flowAt = (step: number): number | null => {
      if (!through) return null
      if (!tapers || step === count + 1) return through.to
      if (through.from === null || through.to === null) return null
      return through.from + ((through.to - through.from) * step) / (count + 1)
    }
    if (above && through && tapers) {
      above.main.tail = { from: through.from, to: flowAt(1) }
    }
    for (let step = 1; step <= count; step++) {
      const flow = flowAt(step)
      layouts.push({
        id: rows[i + step - 1].id,
        // With no station above, there is no river to draw yet
        main: through
          ? {
              head: { from: flow, to: flow },
              tail: { from: flow, to: flowAt(step + 1) },
            }
          : { head: null, tail: null },
        tributary: { head: null, tail: null },
        joins: false,
      })
    }
    i = end
  }
  return layouts
}

const round = (value: number) => Math.round(value * 100) / 100

const line = (x: number, y0: number, y1: number, state: SegmentState) =>
  `<line class="rf-${state}" x1="${x}" y1="${y0}" x2="${x}" y2="${y1}" vector-effect="non-scaling-stroke"/>`

/** Draws one vertical segment in a lane, between two heights. */
const drawSegment = (
  x: number,
  segment: Segment | null,
  y0: number,
  y1: number,
): string => {
  if (!segment) return ''
  const state = segmentState(segment)
  if (state !== 'water') return line(x, y0, y1, state)
  // A ribbon that tapers to a dry end keeps a hairline, so it never vanishes
  const top = Math.max(ribbonWidth(segment.from as number), LINE_WIDTH - 1) / 2
  const bottom = Math.max(ribbonWidth(segment.to as number), LINE_WIDTH - 1) / 2
  const points = [
    [x - top, y0],
    [x + top, y0],
    [x + bottom, y1],
    [x - bottom, y1],
  ]
    .map(([px, py]) => `${round(px)},${py}`)
    .join(' ')
  return `<polygon class="rf-water" points="${points}"/>`
}

/** Draws the curve that carries a tributary into the mainstem. */
const drawJoin = (segment: Segment): string => {
  const state = segmentState(segment)
  const width =
    state === 'water' ? round(ribbonWidth(segment.from as number)) : LINE_WIDTH
  const d = `M${TRIBUTARY_X} 0 C${TRIBUTARY_X} 55 ${MAIN_X} 45 ${MAIN_X} ${TAIL_HEIGHT}`
  return `<path class="rf-join rf-join-${state}" d="${d}" stroke-width="${width}" vector-effect="non-scaling-stroke"/>`
}

const svg = (name: string, height: number, stretch: boolean, content: string) =>
  `<svg class="rf-${name}" viewBox="0 0 ${GRAPH_WIDTH} ${height}" width="${GRAPH_WIDTH}"${
    stretch ? ' preserveAspectRatio="none"' : ` height="${height}"`
  } aria-hidden="true" focusable="false">${content}</svg>`

/**
 * Renders a row's drawing as two SVG elements. The drawing is decoration:
 * everything it shows is also in the row's text. `headHeight` is where the
 * row's node sits, and must match the row's --rf-node-y in the stylesheet.
 */
const renderRow = (layout: RowLayout, headHeight = HEAD_HEIGHT): string => {
  const head =
    drawSegment(MAIN_X, layout.main.head, 0, headHeight) +
    drawSegment(TRIBUTARY_X, layout.tributary.head, 0, headHeight)
  const tributaryTail = layout.tributary.tail
  const tail =
    (tributaryTail
      ? layout.joins
        ? drawJoin(tributaryTail)
        : drawSegment(TRIBUTARY_X, tributaryTail, 0, TAIL_HEIGHT)
      : '') + drawSegment(MAIN_X, layout.main.tail, 0, TAIL_HEIGHT)
  return (
    svg('head', headHeight, false, head) + svg('tail', TAIL_HEIGHT, true, tail)
  )
}

/**
 * Renders a reservoir as a tank filled to its share of capacity, with tick
 * marks at the levels that matter to the people who run it.
 */
const renderTank = (percent: number | null, marks: number[] = []): string => {
  // Drawn in a 40-unit box and scaled up to TANK_SIZE
  const size = 40
  const inset = 5
  const inner = size - inset * 2
  const level =
    percent === null ? 0 : Math.max(0, Math.min(100, percent)) / 100
  const water = round(inner * level)
  const ticks = marks
    .filter((mark) => mark > 0 && mark < 100)
    .map((mark) => {
      const y = round(inset + inner * (1 - mark / 100))
      return `<line class="rf-tank-mark" x1="${size - inset - 9}" y1="${y}" x2="${size - inset + 4}" y2="${y}"/>`
    })
    .join('')
  return (
    `<svg class="rf-tank${percent === null ? ' rf-tank-unknown' : ''}" viewBox="0 0 ${size} ${size}" width="${TANK_SIZE}" height="${TANK_SIZE}" aria-hidden="true" focusable="false">` +
    `<rect class="rf-tank-body" x="${inset}" y="${inset}" width="${inner}" height="${inner}" rx="3"/>` +
    `<rect class="rf-tank-water" x="${inset}" y="${round(inset + inner - water)}" width="${inner}" height="${water}"/>` +
    `<rect class="rf-tank-outline" x="${inset}" y="${inset}" width="${inner}" height="${inner}" rx="3"/>` +
    ticks +
    `</svg>`
  )
}

export {
  ribbonWidth,
  segmentState,
  chainSegments,
  layoutRows,
  renderRow,
  renderTank,
  GRAPH_WIDTH,
  MAIN_X,
  TRIBUTARY_X,
  TANK_SIZE,
  HEAD_HEIGHT,
  PASS_HEAD_HEIGHT,
  MIN_WIDTH,
  MAX_WIDTH,
}

export type { Flow, LayoutRow, Segment, LaneSegments, RowLayout, SegmentState }
