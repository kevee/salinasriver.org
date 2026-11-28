---
title: Dam release
layout: default
breadcrumbs:
  - name: Home
    link: /
  - name: Overview
    link: /overview
---

# Nacimiento and San Antonio release schedule

Most of the water-related activities on the southern Salinas depend on dam release from the Nacimiento reservoir, and to a lesser extent the San Antonio reservoir. While you can get [real-time flow information from the USGS](https://waterdata.usgs.gov/nwis/uv?site_no=11150500), if you are planning a trip in the future you should consider the following dam release schedule.

This is the **draft release schedule for {{ releaseSchedule.year }}**.

| Month | Combined release (<abbr title="Cubic-feet per second">cfs</abbr>) |
| --- | --- |
{%- for entry in releaseSchedule.months %}
| {{ entry.month | monthName | capitalize }} | {{ entry.combined }} |
{%- endfor %}

<small>From the [{{ releaseSchedule.sourceName }} {{ releaseSchedule.year }} draft release schedule]({{ releaseSchedule.sourceUrl }}). CFS is defined as "Mean daily flow for the month." This is draft data dated {{ releaseSchedule.draftDate | formatDate }} and is subject to change.</small>

{% assign bradleyFlow = "bradley" | gauge: "cfs" -%}
The water flows down the Nacimiento and San Antonio Rivers, both of which join up with the Salinas just south of the town of Bradley. When the [river guage at Bradley](https://waterdata.usgs.gov/monitoring-location/USGS-11150500/) is over 400 cfs{% if bradleyFlow != nil %} (it is currently {{ bradleyFlow | formatNumber }}){% endif %}, the water can sometimes reach beyond King City.

The [river flow page](/en/river-flow/) shows what the dams are releasing today next to this schedule.
