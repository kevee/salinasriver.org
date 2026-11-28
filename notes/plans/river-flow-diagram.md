# River flow diagram plan

Nobody publishes a single picture of how water moves through the Salinas River today. You have to read three agency websites and a handful of PDFs to learn whether the reservoirs are releasing, and how far that water gets before the river goes dry. This plan adds one page that shows it at a glance, in English and Spanish.

**Note:** Research was done on 2026-11-28. Station readings and agency URLs quoted here were live on that date.

## What we are building

A new **River flow** page with a vertical, subway-style diagram of the whole river, from Santa Margarita Lake at the top to the ocean at the bottom.

The mainstem is a blue ribbon. Its width scales with the flow at each gauge, so you can see the river gain water below the dams and lose it on the way to the coast. A dry reach turns into a dashed line.

Reservoirs are drawn as tanks filled to their current storage. Each dam shows what is flowing in, what is being released, and how the release compares with the agency's plan for the month.

The diagram is drawn from data at build time. There is no fixed background image, no charting library and no client-side JavaScript. We decided against live in-browser refetching, tap-for-detail and animation for this version.

## What we learned from existing diagrams

The closest model is the Murray–Darling Basin Authority's [River Murray system view](https://riverdata.mdba.gov.au/system-view). It draws the river as a straight line with tributaries joining from the side and gauges as stations. Its weakness is that the picture is a static PNG with value boxes laid on top, and an offline gauge shows an empty box.

These are the patterns we are borrowing:

- **Straight-line river ---** [MDBA](https://riverdata.mdba.gov.au/system-view) and Daniel Huffman's [river transit maps](https://somethingaboutmaps.wordpress.com/2011/01/28/on-river-maps/) drop geography in favor of order. Huffman uses dashed lines for intermittent rivers, which suits the Salinas.
- **Width shows flow ---** the Pacific Institute's [American Rivers graphic](https://pacinst.org/american-rivers-a-graphic/) scales line width to the square root of flow, so a flood does not swamp the picture.
- **Reservoirs as tanks ---** Reclamation's [teacup diagrams](https://www.usbr.gov/pn/hydromet/boipaytea.html) and California's [reservoir tank graphs](https://cdec.water.ca.gov/resapp/RescondMain) fill a shape to current storage. California adds a reference line, which gives "34% full" some meaning.
- **Planned is not promised ---** the [TVA lake pages](https://www.tva.com/environment/lake-levels) and [Dreamflows schedules](https://www.dreamflows.com/schedules.php) show planned releases next to observed ones, with a standing warning that plans change.
- **Plain-language status ---** the UK's [river level pages](https://check-for-flooding.service.gov.uk/station/7267) write out the reading, the time it was taken and what it means.

And these are the failures we are avoiding:

- **Pictures with no text ---** the USBR, CDEC and MDBA diagrams are bitmaps with empty or generic alt text.
- **Fixed widths ---** none of the government diagrams work on a phone.
- **Color as the only cue ---** status shown by color alone fails WCAG.
- **Silent gaps ---** a missing reading should say so, with the time of the last good one.

The [W3C guidance on complex images](https://www.w3.org/WAI/tutorials/images/complex/) asks for the same information in text next to any data-dense graphic. Our design goes one step further and makes the text the diagram.

## The river model

Stations run upstream to downstream. Indented rows are tributaries that join the mainstem.

| Station | What it shows | Source |
|---|---|---|
| Santa Margarita Lake (Salinas Dam) | Storage, % full, elevation | SLO County real-time page |
| Salinas River near Santa Margarita | Flow | USGS 11145500 (new) |
| Paso Robles | Flow | USGS 11147500 (existing) |
| ↳ Nacimiento River above the lake | Inflow | USGS 11148900 (new) |
| ↳ Lake Nacimiento | Elevation, storage, % full | USGS 11149300 (new), CDEC NCM |
| ↳ Nacimiento Dam release | Actual release, planned release | USGS 11149400 (new), release schedule |
| ↳ San Antonio River above the lake | Inflow | USGS 11149900 (new) |
| ↳ Lake San Antonio | Elevation, storage, % full | USGS 11150100 (new), CDEC ATN |
| ↳ San Antonio Dam release | Planned release only | Release schedule |
| Bradley | Flow | USGS 11150500 (existing) |
| ↳ San Lorenzo Creek | Flow | USGS 11151300 (new) |
| King City | Flow | USGS 11151540 (existing) |
| Soledad | Flow | USGS 11151700 (existing) |
| ↳ Arroyo Seco | Flow | USGS 11152050 (new) |
| Chualar | Flow | USGS 11152300 (existing) |
| Spreckels | Flow | USGS 11152500 (existing) |
| Salinas River Diversion Facility | Marker only, links to the rubber dam page | None |
| Lagoon and ocean | Marker only | None |

The Estrella River is left out. USGS stopped measuring its flow in 2019 and only reports stage.

## Data sources and their limits

### USGS

USGS is retiring the `waterservices.usgs.gov` endpoint the site uses today. The shutdown date is February 22, 2027, and USGS says it will degrade the service before then. See the [decommission notice](https://waterdata.usgs.gov/blog/api-waterservices-decom/).

Because of this, the first step is to move [fetch-gauges.ts](../../src/_lib/data/fetch-gauges.ts) to the new [Water Data API](https://api.waterdata.usgs.gov/docs/ogcapi/). The existing site needs this whether or not we build the diagram.

We confirmed that one request to `latest-continuous` returns every station at once, each value with its observation time and a `Provisional` flag. The `daily` collection gives daily mean flow, which we need for the release comparison. An API key is optional and raises the rate limit.

USGS reports reservoir elevation only. It does not publish storage for any of the three lakes.

### CDEC

California's [CDEC](https://cdec.water.ca.gov/) has daily storage for Nacimiento (`NCM`) and San Antonio (`ATN`). It lags by one to two days, so the tank shows the storage date next to the percentage.

CDEC has no inflow, outflow or planned-release data for these reservoirs.

### Monterey County Water Resources Agency

Planned releases exist only as one PDF a year, the [reservoir release schedule](https://www.countyofmonterey.gov/government/government-links/water-resources-agency/projects-facilities/dams-and-reservoirs/historical-data). It gives a planned monthly average in cfs for each reservoir. There are no daily targets.

The county's website blocks scripts, so we cannot fetch it at build time. The numbers are already hand-entered in [dam-release.md](../../src/en/overview/dam-release.md) as a combined figure.

Because of these limits, we keep the schedule as a hand-maintained data file and update it when the agency publishes a new one. The diagram and the existing dam release page both read from that file.

San Antonio Dam has no public gauge on its release. Actual releases appear only in the county's weekly PDF.

### San Luis Obispo County

Santa Margarita Lake has no current USGS or CDEC data. The only live source is the county's [real-time page](https://wr.slocountywater.org/site/?site_id=25&site=2d50a617-2e23-4efc-a9be-e3a2c4a7100b), which we would scrape at build time.

Daily releases from Salinas Dam are published monthly as a PDF, a month behind. We show the lake level and let the Santa Margarita gauge downstream stand in for what the dam is passing.

## How planned vs. actual works

The plan is a monthly average, so comparing it with a single day's reading would mislead. For Nacimiento, the dam row shows three numbers:

- **Planned ---** this month's planned average from the schedule, labeled as planned and subject to change.
- **Month to date ---** the average of USGS daily means for the month so far. This is the fair comparison.
- **Now ---** the latest reading below the dam.

Today those would read 60 cfs planned, 62.4 cfs month to date and 60.2 cfs now.

San Antonio shows the planned figure with a note that the release is not publicly gauged, and a link to the county's weekly report.

## How the diagram is drawn

The diagram is an ordered list, with one row per station. Each row has a small SVG on the left that draws its piece of the river, and real HTML text on the right. It works the way a git commit graph does: a mainstem lane, a tributary lane, and a curve where they join.

We chose this over one large SVG for three reasons. HTML text wraps, so longer Spanish labels and 200% zoom do not break the layout. A screen reader gets a real list in river order without a separate data table. And the layout is a single column that fits a phone as is.

The drawing rules:

- **Ribbon width ---** proportional to the square root of cfs, with a minimum and a maximum. The ribbon tapers between gauges, so a losing reach visibly narrows.
- **Dry reach ---** a dashed line, with "0 cfs, dry" in text.
- **No reading ---** a grey dotted line, with "No reading since…" in text. A missing value is never drawn as zero.
- **Reservoir tank ---** filled to % of capacity, with marks for minimum pool and the spillway. Elevation and "feet below full" are text.
- **Freshness ---** every reading shows the time USGS observed it, not the time the site was built, plus a provisional-data note.
- **Summary ---** one generated sentence above the diagram, such as "The reservoirs are releasing 70 cfs. Water is reaching Soledad, and the river is dry at Chualar and Spreckels."

Colors come from the existing tokens in [site-styles.webc](../../src/_components/layout/site-styles.webc). The ribbon uses `--main-blue`, which clears the 3:1 contrast WCAG asks for graphics.

## Build steps

### 1. Sync with main

Done. This branch is at the same commit as `origin/main`.

### 2. Move the gauge fetch to the new USGS API

- Rewrite [fetch-gauges.ts](../../src/_lib/data/fetch-gauges.ts) against `api.waterdata.usgs.gov/ogcapi/v1`, keeping `@11ty/eleventy-fetch` for caching.
- Keep `cfs` and `height` so the existing `gauge` and `flowStatus` filters in [index.ts](../../src/_lib/data/index.ts) keep working. Add `observedAt` and `provisional`.
- Return `null` for a missing value instead of `0`, and check the consumers: [flow-badge.webc](../../src/_components/common/flow-badge.webc), the access point and trip pages, and the `isFlooding` computed value.
- Catch fetch failures. Today a USGS outage fails the build in CI, because there is no saved cache to fall back on.
- Read an optional `USGS_API_KEY` from the environment and add it as a repository secret in [build.yml](../../.github/workflows/build.yml).
- Move the per-photo daily lookup in `process-photos.ts` to the new `daily` collection, since it uses the same retiring service.

### 3. Add the new data

- **Stations ---** extend [gauges.ts](../../src/_lib/data/gauges.ts) with the new USGS sites, a station type, and elevation parameter `62614` for the two reservoir gauges. That is the datum the county uses.
- **Daily means ---** fetch month-to-date daily flow for the Nacimiento release gauge.
- **Storage ---** a new `fetch-reservoirs.ts` that reads CDEC for `NCM` and `ATN`, and scrapes the SLO County page for Santa Margarita. Each source fails on its own without failing the build.
- **Capacities ---** a small data file with full pool, spillway and minimum pool for each reservoir, with the source of each figure.
- **Release schedule ---** `src/_data/releaseSchedule.json`, with planned monthly cfs per reservoir, the source link and the draft date.

### 4. Model the river and compute the layout

- A `river-system.ts` file that lists the stations in order, with tributaries, their joins and bilingual names.
- A pure layout function that takes the model and the readings and returns, for each row, the ribbon widths, lane positions and line style. No DOM, no network, so we can test it directly.
- A summary function that turns the readings into the one-sentence status in each language.

### 5. Build the components and page

- `river-diagram.webc`, plus row components for a gauge, a reservoir and a marker, in `src/_components/common/`.
- `page-river-flow.webc` in `src/_components/pages/`, with mirrored pages at `src/en/river-flow.webc` and `src/es/river-flow.webc`.
- A new `riverFlow` group in [en.json](../../src/_data/locales/en.json) and [es.json](../../src/_data/locales/es.json) for every label, unit, status phrase and disclaimer.
- Pass the page's locale to `formatNumber`. It uses the build machine's locale today.

### 6. Wire it into the site

- Add **River flow** to the header nav in [site-header.webc](../../src/_components/layout/header/site-header.webc) and the homepage nav in `page-homepage.webc`.
- Render the table on both dam release pages from `releaseSchedule.json`. This also fixes the `{{guages.bradley.cfs}}` tag there, which is misspelled and renders empty.
- Link each reservoir and the diversion facility to its overview page.

## Verification

The river is in one state on any given day, so we cannot see every case with live data. We add a `RIVER_FIXTURE` environment variable that feeds the diagram canned readings.

- **Fixtures ---** render summer releases, a winter flood, a fully dry lower river, and an outage where USGS, CDEC and SLO County each fail in turn.
- **Layout tests ---** run the pure layout and summary functions under Node's built-in test runner with `tsx`. This adds no dependency.
- **Preview ---** start the `eleventy-dev` server and check both languages at phone and desktop widths, and at 200% zoom.
- **Accessibility ---** read the page's accessibility tree to confirm the list order and that every graphic has a text equivalent, then check contrast on the ribbon, tank and status text.
- **Regression ---** confirm access point and trip pages still show the same flow badges after the API move.
- **Build ---** run `npm run build` clean, and once with the network blocked to confirm an outage degrades the page instead of failing the build.

## Open decisions

- **San Antonio actual releases ---** we plan to show planned only. You have a contact at the agency from the [June email](../research/water-agency-releases.md), and it is worth asking whether they can publish the daily figure somewhere a script can read.
- **Scraping SLO County ---** the Santa Margarita numbers depend on a page with no API. We should check the county's terms or ask before relying on it. If you would rather not scrape, the lake becomes a marker with a link.
- **Rebuild frequency ---** the site builds four times a day, so a reading can be about ten hours old. An hourly build would suit a "current state" page better, at the cost of more USGS requests and Actions minutes.
