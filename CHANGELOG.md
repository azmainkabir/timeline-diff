# Changelog

## 1.0.0 (Unreleased)

First release of Timeline Diff.

- Timeline of tasks or steps from any query result with a name, a start time and an end time.
- **Compare by:** pick two or more runs (builds, releases, devices…) in the panel toolbar. Each
  step gets one row per run on a relative time axis. The first run selected is the reference,
  and tooltips show the difference against it.
- Each run gets its own border color, used in the row labels and a legend. Colors can be set
  per run.
- With a single run selected, the run is shown on its own on a clock axis. The **Mark** tool
  pins times and shows the time between marks.
- Search (plain text, whole word, case-sensitive, regex) and an item selector to choose which
  steps are drawn.
- Row labels, color by field, fixed color mappings, tooltip label fields, unique-count badges,
  data links, sorting, and drag to zoom.
