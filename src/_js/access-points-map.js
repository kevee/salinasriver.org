document.addEventListener('DOMContentLoaded', () => {
  const mapContainer = document.getElementById('access-points-map')
  if (!mapContainer) return

  // The production build shortens class names, so this script finds its
  // elements by data attribute, never by class.

  // Match the map height to the nav list height, but only when the two sit
  // side by side. Stacked on a phone, a map that tall is hard to scroll past.
  const nav = document.querySelector('[data-access-points-nav] nav')
  if (nav) {
    const sideBySide =
      mapContainer.getBoundingClientRect().top <
      nav.getBoundingClientRect().bottom
    if (sideBySide) {
      mapContainer.style.height = nav.offsetHeight + 'px'
    }
  }

  const map = new L.Map('access-points-map')

  new L.TileLayer(globalConfig.basemapTileUrl, {
    attribution: globalConfig.mapAttribution,
  }).addTo(map)

  const markers = {}
  const markerRadius = 10
  const defaultStyle = globalConfig.markerStyle(markerRadius)
  const highlightStyle = globalConfig.highlightMarkerStyle(markerRadius * 1.5)

  const allMarkersGroup = new L.FeatureGroup()
  const markersByCounty = {}

  for (const point of options.accessPoints) {
    if (!point.lat || !point.lon) continue

    const slug = point.slug
    const county = point.county

    const marker = new L.CircleMarker([point.lat, point.lon], defaultStyle)
    const title = point.translate[options.language]?.title || point.slug
    const url = `/${options.language}/access-points/${slug}/`
    marker.bindPopup(globalConfig.popupHtml(title, url))
    marker.addTo(map)
    allMarkersGroup.addLayer(marker)
    markers[slug] = marker

    if (county) {
      if (!markersByCounty[county]) markersByCounty[county] = new L.FeatureGroup()
      markersByCounty[county].addLayer(marker)
    }

    marker.on('mouseover', () => highlightAccessPoint(slug))
    marker.on('mouseout', () => unhighlightAccessPoint(slug))
  }

  if (allMarkersGroup.getLayers().length > 0) {
    map.fitBounds(allMarkersGroup.getBounds(), {
      padding: [20, 20],
    })
    map.zoomIn()
  }

  let activeCounty = null

  function resetCountyFilter() {
    activeCounty = null
    for (const point of options.accessPoints) {
      if (markers[point.slug]) markers[point.slug].addTo(map)
    }
    document.querySelectorAll('[data-county]').forEach((el) => {
      el.style.display = ''
    })
    document.querySelectorAll('[data-view-county]').forEach((btn) => {
      btn.textContent = btn.dataset.labelViewOnly
      btn.removeAttribute('data-active')
    })
    map.fitBounds(allMarkersGroup.getBounds(), { padding: [20, 20] })
  }

  function filterToCounty(county) {
    activeCounty = county
    for (const point of options.accessPoints) {
      if (!markers[point.slug]) continue
      if (point.county === county) {
        markers[point.slug].addTo(map)
      } else {
        map.removeLayer(markers[point.slug])
      }
    }
    document.querySelectorAll('[data-county]').forEach((el) => {
      el.style.display = el.dataset.county === county ? '' : 'none'
    })
    document.querySelectorAll('[data-view-county]').forEach((btn) => {
      if (btn.dataset.viewCounty === county) {
        btn.textContent = btn.dataset.labelViewAll
        btn.setAttribute('data-active', '')
      } else {
        btn.textContent = btn.dataset.labelViewOnly
        btn.removeAttribute('data-active')
      }
    })
    if (markersByCounty[county]?.getLayers().length > 0) {
      map.fitBounds(markersByCounty[county].getBounds(), { padding: [20, 20] })
    }
  }

  document.querySelectorAll('[data-view-county]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const county = btn.dataset.viewCounty
      if (activeCounty === county) {
        resetCountyFilter()
      } else {
        filterToCounty(county)
      }
    })
  })

  // Add the river layer after fitBounds so the map has an initialized view
  function riverStyle() {
    const zoom = map.getZoom()
    if (zoom < 11) {
      return {
        stroke: true,
        color: globalConfig.riverColor,
        weight: 4,
        fillColor: globalConfig.riverColor,
        fillOpacity: 1,
      }
    }
    return {
      stroke: false,
      fillColor: globalConfig.riverColor,
      fillOpacity: 0.5,
    }
  }

  const riverLayer = new L.GeoJSON(riverGeoJson, {
    style: riverStyle,
    interactive: false,
  }).addTo(map)
  riverLayer.bringToBack()

  map.on('zoom', () => {
    riverLayer.setStyle(riverStyle())
  })

  function highlightAccessPoint(slug) {
    if (markers[slug]) {
      markers[slug].setStyle(highlightStyle)
      markers[slug].setRadius(highlightStyle.radius)
      markers[slug].bringToFront()
    }

    const listItem = document.querySelector(
      `[data-access-point-slug="${slug}"]`,
    )
    if (listItem) {
      listItem.setAttribute('data-highlighted', '')
    }
  }

  function unhighlightAccessPoint(slug) {
    if (markers[slug]) {
      markers[slug].setStyle(defaultStyle)
      markers[slug].setRadius(defaultStyle.radius)
    }

    const listItem = document.querySelector(
      `[data-access-point-slug="${slug}"]`,
    )
    if (listItem) {
      listItem.removeAttribute('data-highlighted')
    }
  }

  const listItems = document.querySelectorAll('[data-access-point-slug]')
  listItems.forEach((item) => {
    const slug = item.dataset.accessPointSlug
    item.addEventListener('mouseenter', () => highlightAccessPoint(slug))
    item.addEventListener('mouseleave', () => unhighlightAccessPoint(slug))
  })
})
