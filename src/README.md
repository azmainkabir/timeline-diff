# Timeline Diff

See **which step got slower**. Timeline Diff draws tasks or steps as bars on a timeline and
lets you compare runs side by side: builds, releases, devices or test runs.

![Comparing builds](img/screenshot-compare.png)

## What you can use it for

- **App performance:** the same action on two app builds, broken down by function.
- **CI/CD pipelines:** the stages of a fast run against a slow one.
- **Batch and ETL jobs:** last night's run against a normal night.
- **Request traces:** spans from two requests or two service versions.

## Data

Any query that returns one row per task or step, with these fields:

| Field              | Type                          | Example                   |
| ------------------ | ----------------------------- | ------------------------- |
| Name               | string                        | `NoiseReduction.apply()`  |
| Start time         | time, epoch ms or date string | `2025-01-01 10:05:00.797` |
| End time           | time, epoch ms or date string | `2025-01-01 10:05:01.317` |
| Group _(optional)_ | string                        | `2. ISP processing`       |
| Run _(optional)_   | string or number              | `v2.4.0`                  |

If a task has no end time, it is treated as still running and drawn up to the end of the time range.

## Setup

Under **Dimensions** in the panel options:

- **Filter by:** the field whose values you choose from in the panel toolbar, e.g. the operation.
- **Row label (optional):** the field that labels the rows, e.g. the function. Tasks with the
  same value share a row.
- **Compare by (optional):** the field whose values you compare, e.g. the build.
- **Start time / End time:** picked automatically from the first two time fields, or set them here.

Then pick what to draw in the panel toolbar. Nothing is drawn until at least one item is selected.

## Comparing runs

When **Compare by** is set, a selector with its values appears in the toolbar.

- **Two or more runs:** each step gets one row per run. Times are measured from each run's
  start, so the bars line up and you can compare their lengths.
  - The **first run you select is the reference**. Hover a bar to see the difference, e.g.
    `v2.3.0: 140 ms → v2.4.0: 520 ms (+380 ms, +271%)`.
  - Each run has its own border color, also used in the row labels and the legend. Set fixed
    colors under **Compare mode → Build colors**.
- **One run:** that run is shown on its own on the normal time axis.

## Marking times

In the single-run view, turn on **Mark** and click the chart to pin a time. Each mark shows its
time and the time since the previous mark, e.g. `+520 ms`, so two clicks measure a duration.
Click a mark to remove it.

![Single run with two marks measuring NoiseReduction.apply()](img/screenshot-single.png)

## More

- **Search** with plain text, whole word, case-sensitive or regex matching. Add or remove
  matches one at a time or all at once.
- **Color by** a field, with optional fixed colors per value.
- **Tooltips** show any extra fields as labels. A unique-count field adds how often its value
  occurs in a row.
- **Data links** open from a click on a bar.
- **Sort** by name, start time, end time or duration.
- **Drag** across the chart to zoom the dashboard time range.

The selected items, selected runs and marks are saved with the dashboard.

## Requirements

Grafana 13.2 or later.

## License

Apache License 2.0. Based on the
[Gantt panel](https://github.com/marcusolsson/grafana-gantt-panel) by Marcus Olsson; see NOTICE.
