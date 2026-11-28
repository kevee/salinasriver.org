---
title: Desembalse de la presa de Nacimiento
layout: default
breadcrumbs:
  - name: Inicio
    link: /
  - name: Resumen
    link: /overview
---

# Desembalse de la presa de Nacimiento

La mayoría de las actividades relacionadas con el agua en el sur del Salinas dependen de la descarga de la presa del lago Nacimiento. Sin la presa, el río Salinas sólo tendría caudal durante la estación húmeda, entre diciembre y mayo. Aunque puede obtener [información sobre el caudal en tiempo real del USGS](https://waterdata.usgs.gov/nwis/uv?site_no=11150500), si está planeando un viaje en el futuro debe tener en cuenta el calendario de desembalse de la presa.

Este es el **calendario preliminar de desembalses para {{ releaseSchedule.year }}**.

| Mes | Liberación combinada (<abbr title="Pies cúbicos por segundo">pcs</abbr>) |
| --- | --- |
{%- for entry in releaseSchedule.months %}
| {{ entry.month | monthName | capitalize }} | {{ entry.combined }} |
{%- endfor %}

<small>Del [calendario de desembalses preliminar para {{ releaseSchedule.year }} de la Agencia de Recursos Hídricos del Condado de Monterey]({{ releaseSchedule.sourceUrl }}). CFS se define como "caudal medio diario del mes." Estos son datos preliminares con fecha del {{ releaseSchedule.draftDate | formatDate }} y están sujetos a cambios.</small>

{% assign bradleyFlow = "bradley" | gauge: "cfs" -%}
El agua baja por el río Nacimiento y se une al Salinas justo al sur de la ciudad de Bradley. Cuando el [medidor fluvial en Bradley](https://waterdata.usgs.gov/monitoring-location/USGS-11150500/) supera los 400 pcs{% if bradleyFlow != nil %} (actualmente es {{ bradleyFlow | formatNumber }}){% endif %}, el agua puede llegar a veces más allá de King City.

La [página de caudal del río](/es/river-flow/) muestra lo que las presas están desembalsando hoy junto a este calendario.
