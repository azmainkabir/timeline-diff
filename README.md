# Timeline Diff – Grafana panel plugin

Timeline Diff draws tasks or steps on a timeline and compares runs, such as builds, releases or
devices, so you can see which step got slower. User documentation (data format, setup and
features) is in [src/README.md](src/README.md).

- Plugin ID: `myorg-timelinediff-panel`
- License: Apache-2.0, see [LICENSE](LICENSE) and [NOTICE](NOTICE)

## Screenshots

![Comparing three builds: v2.4.0's NoiseReduction.apply() is 380 ms slower](src/img/screenshot-compare.png)

Compare mode: three builds of a camera app side by side (v2.3.0 is the reference). The hover card shows the difference from
the reference build.

![Single run with two marks](src/img/screenshot-single.png)

Single run: two marks measure the 520 ms spent in `NoiseReduction.apply()`.

## Development

Requirements: Node.js 24 or later, and Docker Desktop.

```bash
npm install        # first time only
npm run dev        # builds into dist/ and rebuilds whenever you save
docker compose up  # in a second terminal: Grafana at http://localhost:3000 (admin / admin)
```

Open **Dashboards → Timeline Diff demo – camera app builds**. It uses TestData sample data: the
same photo taken with four app builds (v2.2.0 – v2.5.0), with the time each function took.
v2.4.0 has a slow `NoiseReduction.apply()`. v2.5.0 fixes it but makes `HDRMerge.fuse()` slower.
The bottom panel follows a single build, with marks placed around the slow function.
The demo is in `provisioning/dashboards/dashboard.json`.

| Command             | What it does                                 |
| ------------------- | -------------------------------------------- |
| `npm run build`     | Production build in `dist/`                  |
| `npm run typecheck` | TypeScript check                             |
| `npm run lint`      | ESLint                                       |
| `npm run e2e`       | Playwright tests against the running Grafana |

Restart Grafana (`docker compose restart`) after changing `src/plugin.json` or the provisioning files.

### Without Docker

```bash
brew install grafana
npm run build
cp -R dist "$(brew --prefix)/var/lib/grafana/plugins/myorg-timelinediff-panel"
```

Then add this to `$(brew --prefix)/etc/grafana/grafana.ini` and run `brew services restart grafana`:

```ini
[plugins]
allow_loading_unsigned_plugins = myorg-timelinediff-panel
```

## Code layout

| File                                                      | Purpose                                                     |
| --------------------------------------------------------- | ----------------------------------------------------------- |
| `src/module.ts`                                           | Panel options (the editor)                                  |
| `src/components/TimelinePanel.tsx`                        | Finds the fields in the query result                        |
| `src/components/TimelineChart.tsx`                        | Chart, toolbar, compare mode, marks                         |
| `src/components/TaskBar.tsx`                              | One bar, with its tooltip and data-link menu                |
| `src/components/FieldSelectEditor.tsx`, `ColorEditor.tsx` | Custom option editors                                       |
| `src/utils.ts`                                            | Time-field conversion, text measuring, tick formats, colors |

The saved option keys `textField`, `textFieldChild` and `groupByField` belong to the options
shown as _Filter by_, _Row label_ and _Compare by_. They keep their old names so saved
dashboards still work.

## History

Timeline Diff began as a customized fork of the
[Gantt panel](https://github.com/marcusolsson/grafana-gantt-panel) by Marcus Olsson (Apache-2.0).
It was rebuilt on the current `@grafana/create-plugin` tooling and Grafana 13 APIs, and the
helpers from the unmaintained `grafana-plugin-support` package were replaced with local code.
Compare mode with any number of runs, per-run colors, marks with elapsed time and the search
toolbar were added. The recovered sources this rebuild started from are in the parent folder.
