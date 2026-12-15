// SPDX-License-Identifier: Apache-2.0
// Based on grafana-gantt-panel by Marcus Olsson (Apache-2.0), modified for Timeline Diff. See NOTICE.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { css, cx } from '@emotion/css';
import {
  AbsoluteTimeRange,
  dateTimeFormat,
  Field,
  formattedValueToString,
  GrafanaTheme2,
  TimeRange,
} from '@grafana/data';
import { Badge, Button, InlineSwitch, MultiSelect, useStyles2, useTheme2 } from '@grafana/ui';
import * as d3 from 'd3';
import humanizeDuration from 'humanize-duration';
import { PanelOptions, MarkedPoint } from '../types';
import { autoColor, escapeRegExp, graphTimeFormat, measureText } from '../utils';
import { TaskBar } from './TaskBar';

type Point = { x: number; y: number };

interface Props {
  textField: Field<string>;
  textFieldChild?: Field<string>;
  startField: Field<number | null>;
  endField: Field<number | null>;
  colorByField: Field;
  groupByField?: Field;
  labelFields: Field[];
  uniqueCountField?: Field;
  width: number;
  height: number;
  timeRange: TimeRange;
  timeZone: string;
  onChangeTimeRange: (timeRange: AbsoluteTimeRange) => void;
  options: PanelOptions;
  onOptionsChange: (options: PanelOptions) => void;
}

/** Height reserved above the chart for the search / filter toolbar. */
const TOOLBAR_HEIGHT = 40;
const SPACER_PREFIX = '__spacer__';
const POINT_HIT_RADIUS = 5;
const DATE_FORMAT = 'YYYY-MM-DD HH:mm:ss.SSS';

const isSpacer = (label: string) => label.startsWith(SPACER_PREFIX);

/**
 * Border colors for builds in compare mode. Chosen to stand apart from the
 * classic fill palette (blue / orange / purple / green) and from each other.
 */
const BUILD_PALETTE = ['#F2495C', '#FADE2A', '#33C4D6', '#FF8DF2', '#C8F2C2', '#8AB8FF', '#FFB357', '#B8B8B8'];
const LEGEND_HEIGHT = 22;

/** Durations for tooltips: milliseconds below one second, otherwise e.g. "1.25 seconds". */
const formatDuration = (ms: number) =>
  Math.abs(ms) < 1000 ? `${Math.round(ms)} ms` : humanizeDuration(ms, { largest: 2, maxDecimalPoints: 2 });

/** Compact durations for axis ticks, e.g. "3m 20s". */
const shortDuration = humanizeDuration.humanizer({
  language: 'short',
  languages: {
    short: {
      y: () => 'y',
      mo: () => 'mo',
      w: () => 'w',
      d: () => 'd',
      h: () => 'h',
      m: () => 'm',
      s: () => 's',
      ms: () => 'ms',
    },
  },
  spacer: '',
  delimiter: ' ',
  units: ['y', 'mo', 'w', 'd', 'h', 'm', 's', 'ms'],
  largest: 2,
  round: true,
});

/** A ref to attach to an element, and that element's current width. */
function useElementWidth<T extends HTMLElement>(): [(el: T | null) => void, number] {
  const [width, setWidth] = useState(0);
  const observer = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: T | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      observer.current = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
      observer.current.observe(el);
    }
  }, []);
  return [ref, width];
}

/**
 * How many selected values fit on one line of a MultiSelect this wide; the
 * rest collapse into a "+N" counter instead of wrapping out of the toolbar.
 * Undefined means they all fit.
 */
function chipsThatFit(labels: string[], width: number, font: string): number | undefined {
  if (!width) {
    return undefined;
  }
  // Clear button, "+N" counter, chevron and padding.
  let used = 96;
  for (let i = 0; i < labels.length; i++) {
    // Chip padding, its remove button and the gap to the next chip.
    used += measureText(labels[i], font) + 44;
    if (used > width) {
      return Math.max(1, i);
    }
  }
  return undefined;
}

export const TimelineChart = ({
  textField,
  textFieldChild,
  startField,
  endField,
  colorByField,
  groupByField,
  labelFields,
  uniqueCountField,
  width,
  height,
  timeRange,
  timeZone,
  onChangeTimeRange,
  options,
  onOptionsChange,
}: Props) => {
  const theme = useTheme2();
  const styles = useStyles2(getStyles);
  const [filterBoxRef, filterBoxWidth] = useElementWidth<HTMLDivElement>();
  const [buildsBoxRef, buildsBoxWidth] = useElementWidth<HTMLDivElement>();
  const { experiments, sortBy, sortOrder, showYAxis } = options;

  // ---------------------------------------------------------------- state
  const [selectedGroupsForFilter, setSelectedGroupsForFilter] = useState<string[]>(() => {
    // Older versions stored compare-mode items as "text (group)". Map them back to "text".
    const texts = new Set(textField.values.map((v) => String(v)));
    const migrated = (options.selectedGroupsForFilter ?? []).map((s) => {
      const m = s.match(/^(.*) \(([^()]*)\)$/);
      return !texts.has(s) && m && texts.has(m[1]) ? m[1] : s;
    });
    return Array.from(new Set(migrated));
  });
  const [buildsState, setBuildsState] = useState<string[] | undefined>(options.selectedBuilds);
  const [markedPoints, setMarkedPoints] = useState<MarkedPoint[]>(
    (options.markedPoints ?? []).filter((p) => typeof p?.timestamp === 'number')
  );
  const [crosshairEnabled, setCrosshairEnabled] = useState(false);
  const [mousePosition, setMousePosition] = useState<Point | null>(null);

  // Zoom (drag to select a time range)
  const [isMouseDown, setMouseDown] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [origin, setOrigin] = useState<Point>({ x: 0, y: 0 });
  const [coordinates, setCoordinates] = useState<Point>({ x: 0, y: 0 });

  // Search
  const [regex, setRegex] = useState('');
  const [debouncedRegex, setDebouncedRegex] = useState('');
  const [isCaseSensitive, setCaseSensitive] = useState(false);
  const [isMatchWholeWord, setMatchWholeWord] = useState(false);
  const [isRegexEnabled, setRegexEnabled] = useState(false);
  const [isDropdownVisible, setDropdownVisible] = useState(false);

  const svgRef = useRef<SVGSVGElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Persist UI state into the panel options so it's kept when the dashboard is saved.
  const updateSelected = (selected: string[]) => {
    setSelectedGroupsForFilter(selected);
    onOptionsChange({ ...options, selectedGroupsForFilter: selected });
  };
  const updateMarkedPoints = (points: MarkedPoint[]) => {
    setMarkedPoints(points);
    onOptionsChange({ ...options, markedPoints: points });
  };

  // Debounce the search input.
  useEffect(() => {
    const t = setTimeout(() => setDebouncedRegex(regex), 300);
    return () => clearTimeout(t);
  }, [regex]);

  // Close the search dropdown when clicking outside of it.
  useEffect(() => {
    if (!isDropdownVisible) {
      return;
    }
    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!searchRef.current?.contains(target) && !dropdownRef.current?.contains(target)) {
        setDropdownVisible(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [isDropdownVisible]);

  // ------------------------------------------------- builds / compare mode
  // The Compare by field identifies the run, e.g. the app build. The user picks
  // builds in the toolbar. With two or more, each function gets one row per
  // build on a relative time axis and the first build is the reference. With
  // one, that run is shown on its own on the normal time axis.
  const groupVals: Array<string | undefined> = groupByField
    ? groupByField.values.map((v: unknown) => (v == null ? undefined : String(v)))
    : [];
  const uniqueGroups = Array.from(new Set(groupVals.filter((v): v is string => v !== undefined))).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true })
  );
  const hasGroups = uniqueGroups.length > 0;
  const defaultBuilds = () => {
    const named = ['baseline', 'target']
      .map((n) => uniqueGroups.find((g) => g.toLowerCase() === n))
      .filter((g): g is string => g !== undefined);
    return named.length === 2 ? named : uniqueGroups.slice(0, 2);
  };
  const selectedBuilds = (buildsState ?? defaultBuilds()).filter((g) => uniqueGroups.includes(g));
  const updateBuilds = (builds: string[]) => {
    setBuildsState(builds);
    onOptionsChange({ ...options, selectedBuilds: builds });
  };
  const compareMode = selectedBuilds.length >= 2;
  const referenceGroup = selectedBuilds[0];
  const inSelectedBuilds = (idx: number) =>
    !hasGroups || (groupVals[idx] !== undefined && selectedBuilds.includes(groupVals[idx]!));

  const startValues = startField.values;
  const endValues = endField.values;
  // A missing end time means the task is still running: draw it up to the end of the time range.
  const runningEnd = timeRange.to.valueOf();
  const endOf = (idx: number) => endValues[idx] ?? runningEnd;

  // Earliest start per group; compare mode measures times relative to it.
  const refByGroup: Record<string, number> = {};
  if (compareMode) {
    startValues.forEach((v, i) => {
      const g = groupVals[i];
      if (g !== undefined && v != null && v < (refByGroup[g] ?? Infinity)) {
        refByGroup[g] = v;
      }
    });
  }

  // --------------------------------------------------------- filtering
  // Each selectable item maps to the rows it covers.
  const groupsForFilter: Record<string, number[]> = {};
  textField.values.forEach((val, idx) => {
    if (val == null || (hasGroups && groupVals[idx] === undefined)) {
      return;
    }
    (groupsForFilter[String(val)] ??= []).push(idx);
  });
  const filterKeys = Object.keys(groupsForFilter);

  const indexesForFilter = Array.from(new Set(selectedGroupsForFilter.flatMap((k) => groupsForFilter[k] ?? []))).filter(
    inSelectedBuilds
  );

  const from = timeRange.from.valueOf();
  const to = timeRange.to.valueOf();
  const lockToExtents = !!(experiments?.enabled && experiments.lockToExtents);

  // Hide tasks outside the dashboard time range.
  const visibleIndexes = indexesForFilter.filter((idx) => {
    const start = startValues[idx];
    if (start == null) {
      return false;
    }
    const end = endOf(idx);
    return lockToExtents || (start <= to && end >= from);
  });

  const fieldForVisualization = textFieldChild ?? textField;
  const labelOf = (idx: number) => String(fieldForVisualization.values[idx] ?? '');

  const sortedIndexes = [...visibleIndexes].sort((a, b) => {
    const [i, j] = sortOrder === 'desc' ? [b, a] : [a, b];
    switch (sortBy) {
      case 'text':
        return labelOf(i).localeCompare(labelOf(j));
      case 'startTime':
        return startValues[i]! - startValues[j]!;
      case 'endTime':
        return endOf(i) - endOf(j);
      case 'duration':
        return endOf(i) - startValues[i]! - (endOf(j) - startValues[j]!);
      default:
        return i - j;
    }
  });

  // ------------------------------------------------------------- rows
  const rowLabelOf = (idx: number) => (compareMode ? `${labelOf(idx)} (${groupVals[idx]})` : labelOf(idx));

  const groupedIndexes: Record<string, number[]> = {};
  const rowInfo: Record<string, { base: string; group?: string }> = {};
  const buckets: Record<string, string[]> = {};
  const bucketOrder: string[] = [];
  for (const idx of sortedIndexes) {
    const base = labelOf(idx);
    if (!base) {
      continue;
    }
    const full = rowLabelOf(idx);
    rowInfo[full] = { base, group: groupVals[idx] };
    (groupedIndexes[full] ??= []).push(idx);
    if (!buckets[base]) {
      buckets[base] = [];
      bucketOrder.push(base);
    }
    if (!buckets[base].includes(full)) {
      buckets[base].push(full);
    }
  }
  if (compareMode) {
    // Rows of each function follow the order the builds were selected in (reference first).
    const order = (label: string) => selectedBuilds.findIndex((g) => label.endsWith(`(${g})`));
    for (const base of bucketOrder) {
      buckets[base].sort((a, b) => order(a) - order(b));
    }
  }
  // In compare mode an empty spacer row separates the functions.
  const taskLabels = compareMode
    ? bucketOrder.flatMap((b, idx, arr) =>
        idx < arr.length - 1 ? [...buckets[b], `${SPACER_PREFIX}${idx}`] : buckets[b]
      )
    : bucketOrder.flatMap((b) => buckets[b]);

  // ----------------------------------------------------------- layout
  const fontSize = theme.typography.bodySmall.fontSize;
  const font = `${fontSize} ${theme.typography.fontFamily}`;
  const widestLabel = d3.max(taskLabels.filter((l) => !isSpacer(l)).map((l) => measureText(l, font))) ?? 0;

  const svgHeight = Math.max(height - TOOLBAR_HEIGHT, 0);
  const padding = {
    left: showYAxis ? widestLabel + 20 : 10,
    top: 0,
    bottom: 30 + (compareMode ? LEGEND_HEIGHT : 0),
    // Tick labels are centred on their tick: leave room for half of the last one.
    right: 30,
  };
  const chartWidth = Math.max(width - padding.left - padding.right, 1);
  const chartHeight = Math.max(svgHeight - padding.top - padding.bottom, 1);

  // ------------------------------------------------------------ scales
  const hasData = sortedIndexes.length > 0;
  const timeExtents: [number, number] = hasData
    ? [d3.min(sortedIndexes, (i) => startValues[i]!)!, d3.max(sortedIndexes, (i) => endOf(i))!]
    : [from, to];

  const getExtents = (): [Date, Date] => {
    let [min, max] = timeExtents;
    if (experiments?.enabled && !experiments.lockToExtents) {
      [min, max] = [from, to];
    }
    if (!(max > min)) {
      max = min + 1000;
    }
    return [new Date(min), new Date(max)];
  };

  const maxRelativeEnd = compareMode
    ? sortedIndexes.reduce((mx, i) => Math.max(mx, endOf(i) - refByGroup[groupVals[i]!]), 0)
    : 0;

  const scaleX: d3.ScaleLinear<number, number> | d3.ScaleTime<number, number> = compareMode
    ? d3
        .scaleLinear()
        .domain([0, Math.max(maxRelativeEnd, 1)])
        .range([0, chartWidth])
    : d3.scaleTime().domain(getExtents()).range([0, chartWidth]);

  const relativeAxis = !compareMode && !!(experiments?.enabled && experiments.relativeXAxis);
  const formatTick = (value: number, ticks: number) => {
    if (compareMode) {
      return shortDuration(value);
    }
    if (relativeAxis) {
      const duration = value - timeExtents[0];
      return duration < 0 ? '' : humanizeDuration(duration, { largest: 1 });
    }
    const [min, max] = scaleX.domain().map((v) => v.valueOf());
    return dateTimeFormat(value, { format: graphTimeFormat(ticks, min, max), timeZone });
  };
  // As many ticks as fit without their labels touching: measure a label at
  // the density a 90 px spacing would give, then space ticks by its width.
  const denseTicks = Math.max(2, Math.floor(chartWidth / 90));
  const labelWidth =
    d3.max(scaleX.ticks(denseTicks).map((t) => measureText(formatTick(t.valueOf(), denseTicks), font))) ?? 0;
  const tickCount = Math.max(2, Math.min(denseTicks, Math.floor(chartWidth / (labelWidth + 24))));
  const axisX = d3
    .axisBottom(scaleX as d3.AxisScale<d3.NumberValue>)
    .ticks(tickCount)
    .tickFormat((d) => formatTick(d.valueOf(), tickCount));

  // Limit bar height to 25% of the chart height.
  const barHeightLimit = 0.25;
  const scalePadding = Math.max((1 - barHeightLimit * taskLabels.length) / (1 + barHeightLimit), 0);
  const scaleY = d3.scaleBand().domain(taskLabels).range([0, chartHeight]).padding(scalePadding);
  const taskBarHeight = Math.max(scaleY.bandwidth() - 2, 1);

  const xToTime = (x: number) => scaleX.invert(x - padding.left).valueOf();
  const timeToX = (t: number) => scaleX(t) + padding.left;

  // Zoom is disabled in compare mode, when locked to extents, and while marking.
  const canZoom = !compareMode && !lockToExtents && !crosshairEnabled;
  const canMark = !compareMode && crosshairEnabled;

  const zoomWindow = {
    x: Math.min(origin.x, coordinates.x),
    y: 0,
    width: Math.abs(coordinates.x - origin.x),
    height: chartHeight,
  };

  // ------------------------------------------------------------ search
  const filteredRegexMatches = (() => {
    const value = debouncedRegex.trim();
    if (!value) {
      return [];
    }
    try {
      const source = isRegexEnabled ? value : escapeRegExp(value);
      const pattern = new RegExp(isMatchWholeWord ? `\\b${source}\\b` : source, isCaseSensitive ? '' : 'i');
      return filterKeys.filter((k) => pattern.test(k));
    } catch {
      return []; // invalid regular expression
    }
  })();

  const allMatchesSelected = filteredRegexMatches.every((m) => selectedGroupsForFilter.includes(m));
  const noMatchSelected = !filteredRegexMatches.some((m) => selectedGroupsForFilter.includes(m));

  // ------------------------------------------------------------ mouse
  const toChartCoords = (e: React.MouseEvent): Point | undefined => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) {
      return undefined;
    }
    return {
      x: Math.max(padding.left, Math.min(e.clientX - rect.left, chartWidth + padding.left)),
      y: Math.max(0, Math.min(e.clientY - rect.top, chartHeight)),
    };
  };

  const pointNear = (coord: Point) =>
    markedPoints.find(
      (p) => Math.abs(timeToX(p.timestamp) - coord.x) <= POINT_HIT_RADIUS && Math.abs(p.y - coord.y) <= POINT_HIT_RADIUS
    );

  const removePoint = (point: MarkedPoint) =>
    updateMarkedPoints(markedPoints.filter((p) => !(p.timestamp === point.timestamp && p.y === point.y)));

  // ------------------------------------------------------------ render
  // Compare mode: total time per (text, row label, group), to show the baseline/target difference.
  const durationKey = (idx: number, group: string | undefined) =>
    `${textField.values[idx]}\u0000${labelOf(idx)}\u0000${group}`;
  const totalDuration: Record<string, number> = {};
  if (compareMode) {
    startValues.forEach((start, idx) => {
      if (start != null && groupVals[idx] !== undefined) {
        const key = durationKey(idx, groupVals[idx]);
        totalDuration[key] = (totalDuration[key] ?? 0) + (endOf(idx) - start);
      }
    });
  }

  const renderComparison = (i: number) => {
    const group = groupVals[i];
    if (!compareMode || group === undefined) {
      return null;
    }
    if (group === referenceGroup) {
      return <div className={styles.tooltip.faint}>Reference build for the comparison</div>;
    }
    const base = totalDuration[durationKey(i, referenceGroup)];
    const target = totalDuration[durationKey(i, group)];
    if (base === undefined || target === undefined) {
      return null;
    }
    const diff = target - base;
    const pct = base > 0 ? Math.round((diff / base) * 100) : undefined;
    const sign = diff > 0 ? '+' : diff < 0 ? '−' : '±';
    const color =
      diff > 0 ? theme.colors.error.text : diff < 0 ? theme.colors.success.text : theme.colors.text.secondary;
    return (
      <div className={styles.tooltip.value}>
        {referenceGroup}: {formatDuration(base)} → {group}: {formatDuration(target)}{' '}
        <strong style={{ color }}>
          ({sign}
          {formatDuration(Math.abs(diff))}
          {pct !== undefined ? `, ${sign}${Math.abs(pct)}%` : ''})
        </strong>
      </div>
    );
  };

  const renderTooltip = (label: string, i: number, uniqueCount: number | null) => {
    const start = startValues[i];
    const end = endValues[i];
    return (
      <div>
        <div className={styles.tooltip.header}>{label}</div>
        {start != null && <div className={styles.tooltip.value}>Started at: {startField.display!(start).text}</div>}
        {end != null && <div className={styles.tooltip.value}>Ended at: {endField.display!(end).text}</div>}
        <div className={styles.tooltip.faint}>{formatDuration(endOf(i) - (start ?? 0))}</div>
        {renderComparison(i)}
        <div>
          {labelFields
            .filter((field) => field.values[i] != null)
            .map((field, key) => {
              const raw = field.values[i];
              const text = field.display ? formattedValueToString(field.display(raw)) : String(raw);
              return <Badge key={key} className={styles.tooltip.badge} text={`${field.name}: ${text}`} color="blue" />;
            })}
          {uniqueCount !== null && (
            <Badge className={styles.tooltip.badge} text={`Count: ${uniqueCount}`} color="purple" />
          )}
        </div>
      </div>
    );
  };

  const colorFor = (i: number) => {
    const value = colorByField.values[i];
    const mapping = options.colors?.find((c) => c.text !== '' && c.text === String(value));
    if (mapping) {
      return theme.visualization.getColorByName(mapping.color);
    }
    return autoColor(value, colorByField.display?.(value).color);
  };

  /**
   * Color of a build: an explicit "Build colors" mapping, then the reference
   * build color option, then a palette color fixed by the build's position in
   * the sorted list of builds (so it doesn't change with the selection order).
   */
  const buildColor = (group: string) => {
    const mapped = options.buildColors?.find((c) => c.text !== '' && c.text === group)?.color;
    const configured = mapped ?? (group === referenceGroup ? options.baselineBorderColor : undefined);
    if (configured) {
      return theme.visualization.getColorByName(configured);
    }
    return BUILD_PALETTE[Math.max(uniqueGroups.indexOf(group), 0) % BUILD_PALETTE.length];
  };

  const borderFor = (i: number) => {
    const group = groupVals[i];
    if (!compareMode || options.showBuildBorders === false || group === undefined) {
      return undefined;
    }
    return buildColor(group);
  };

  const renderLegend = () => {
    if (!compareMode) {
      return null;
    }
    let x = padding.left;
    const y = chartHeight + 30 + LEGEND_HEIGHT / 2;
    return (
      <g className={styles.legend}>
        {selectedBuilds.map((g) => {
          const text = g === referenceGroup ? `${g} (reference)` : g;
          const itemX = x;
          x += 22 + measureText(text, font) + 16;
          return (
            <g key={g} transform={`translate(${itemX}, ${y})`}>
              <rect x={0} y={-5} width={16} height={10} rx={2} fill="none" stroke={buildColor(g)} strokeWidth={2} />
              <text x={22} y={4}>
                {text}
              </text>
            </g>
          );
        })}
      </g>
    );
  };

  const renderTasks = () =>
    taskLabels
      .filter((label) => !isSpacer(label))
      .flatMap((label) => {
        const indexes = groupedIndexes[label] ?? [];

        // How often each value of the unique-count field occurs in this row.
        const uniqueCounts: Record<string, number> = {};
        if (uniqueCountField) {
          for (const idx of indexes) {
            const v = uniqueCountField.values[idx];
            if (v != null) {
              uniqueCounts[String(v)] = (uniqueCounts[String(v)] ?? 0) + 1;
            }
          }
        }

        return indexes.map((i) => {
          const ref = compareMode ? refByGroup[groupVals[i]!] : 0;
          const start = startValues[i]! - ref;
          const end = endOf(i) - ref;
          const pixelStartX = Math.max(scaleX(start), 0);
          const pixelEndX = Math.min(scaleX(end), chartWidth);
          const uniqueValue = uniqueCountField?.values[i];

          return (
            <TaskBar
              key={`${label}-${i}`}
              x={pixelStartX + padding.left}
              y={scaleY(label) ?? 0}
              width={Math.max(pixelEndX - pixelStartX - 2, 1)}
              height={taskBarHeight}
              color={colorFor(i)}
              borderColor={borderFor(i)}
              tooltip={renderTooltip(label, i, uniqueValue != null ? uniqueCounts[String(uniqueValue)] : null)}
              clickable={!canMark}
              links={textField.getLinks?.({ valueRowIndex: i }) ?? []}
            />
          );
        });
      });

  const renderSearchDropdown = () => {
    if (!isDropdownVisible || regex.trim() === '' || filteredRegexMatches.length === 0) {
      return null;
    }
    return (
      <div
        ref={dropdownRef}
        className={cx(styles.dropdown, styles.scrollbars)}
        style={{ maxHeight: Math.max(Math.min(600, height - TOOLBAR_HEIGHT - 10), 120) }}
      >
        <div className={styles.dropdownList}>
          {filteredRegexMatches.map((item) => {
            const isSelected = selectedGroupsForFilter.includes(item);
            return (
              <div key={item} className={styles.dropdownItem}>
                <span title={item} className={styles.ellipsis}>
                  {item}
                </span>
                <Button
                  size="sm"
                  variant={isSelected ? 'destructive' : 'primary'}
                  onClick={() =>
                    updateSelected(
                      isSelected
                        ? selectedGroupsForFilter.filter((s) => s !== item)
                        : [...selectedGroupsForFilter, item]
                    )
                  }
                >
                  {isSelected ? 'Remove' : 'Add'}
                </Button>
              </div>
            );
          })}
        </div>
        <div className={styles.dropdownFooter}>
          <Button
            size="sm"
            disabled={allMatchesSelected}
            onClick={() => updateSelected(Array.from(new Set([...selectedGroupsForFilter, ...filteredRegexMatches])))}
          >
            {allMatchesSelected ? 'All added' : 'Add all'}
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={noMatchSelected}
            onClick={() => updateSelected(selectedGroupsForFilter.filter((s) => !filteredRegexMatches.includes(s)))}
          >
            Remove all
          </Button>
        </div>
      </div>
    );
  };

  return (
    <div className={styles.root} style={{ width, height }}>
      {/* Toolbar */}
      <div className={cx(styles.toolbar, styles.scrollbars)}>
        {filterKeys.length > 0 && (
          <>
            <div ref={searchRef} className={styles.search}>
              <input
                className={styles.searchInput}
                type="text"
                placeholder="Search"
                value={regex}
                onChange={(e) => {
                  setRegex(e.target.value);
                  setDropdownVisible(true);
                }}
                onFocus={() => setDropdownVisible(true)}
              />
              <button
                className={cx(styles.toggle, isCaseSensitive && styles.toggleActive)}
                title="Match case"
                onClick={() => setCaseSensitive(!isCaseSensitive)}
              >
                Aa
              </button>
              <button
                className={cx(styles.toggle, isMatchWholeWord && styles.toggleActive)}
                title="Match whole word"
                onClick={() => setMatchWholeWord(!isMatchWholeWord)}
              >
                <u>ab</u>
              </button>
              <button
                className={cx(styles.toggle, isRegexEnabled && styles.toggleActive)}
                title="Use regular expression"
                onClick={() => setRegexEnabled(!isRegexEnabled)}
              >
                .*
              </button>
            </div>

            <div className={cx(styles.multiSelect, styles.scrollbars)} ref={filterBoxRef}>
              <MultiSelect<string>
                isClearable
                maxVisibleValues={chipsThatFit(selectedGroupsForFilter, filterBoxWidth, font)}
                placeholder="Select items to visualize"
                value={selectedGroupsForFilter}
                options={filterKeys.map((k) => ({ label: k, value: k }))}
                onChange={(values) => updateSelected(values.map((v) => v.value!).filter((v) => v !== undefined))}
              />
            </div>

            <Button size="sm" className={styles.noShrink} onClick={() => updateSelected(filterKeys)}>
              Select all
            </Button>
          </>
        )}

        {uniqueGroups.length > 1 && (
          <div className={cx(styles.builds, styles.scrollbars)} ref={buildsBoxRef}>
            <span className={styles.buildsLabel} title="The first selected value is the reference for the comparison">
              {groupByField?.name}
            </span>
            <MultiSelect<string>
              maxVisibleValues={chipsThatFit(selectedBuilds, buildsBoxWidth, font)}
              placeholder="Select builds"
              value={selectedBuilds}
              options={uniqueGroups.map((g) => ({ label: g, value: g }))}
              onChange={(values) => updateBuilds(values.map((v) => v.value!).filter((v) => v !== undefined))}
            />
          </div>
        )}

        {!compareMode && (
          <div className={styles.noShrink}>
            <InlineSwitch
              label="Mark"
              showLabel
              transparent
              value={crosshairEnabled}
              onChange={() => {
                setCrosshairEnabled(!crosshairEnabled);
                setMousePosition(null);
              }}
            />
          </div>
        )}
      </div>

      {renderSearchDropdown()}

      {indexesForFilter.length === 0 && (
        <div className={styles.emptyMessage}>
          {filterKeys.length === 0
            ? 'No tasks found in the data.'
            : hasGroups && selectedBuilds.length === 0
              ? `Select at least one ${groupByField?.name ?? 'build'} to visualize.`
              : 'Please select one or more items to visualize.'}
        </div>
      )}

      {/* Time under the cursor while marking */}
      {canMark && mousePosition && (
        <div className={styles.hoverTime}>
          {dateTimeFormat(xToTime(mousePosition.x), { format: DATE_FORMAT, timeZone })}
        </div>
      )}

      <svg
        ref={svgRef}
        width={width}
        height={svgHeight}
        style={{ cursor: canMark ? 'crosshair' : 'auto', display: 'block' }}
        onMouseDown={(e) => {
          const coord = toChartCoords(e);
          if (canZoom && coord) {
            setMouseDown(true);
            setOrigin(coord);
            setCoordinates(coord);
          }
        }}
        onMouseMove={(e) => {
          const coord = toChartCoords(e);
          if (!coord) {
            return;
          }
          setCoordinates(coord);
          if (canMark) {
            setMousePosition(pointNear(coord) ? null : coord);
          }
          if (isMouseDown && Math.hypot(origin.x - coord.x, origin.y - coord.y) > 5) {
            setDragging(true);
          }
        }}
        onMouseLeave={() => {
          setMousePosition(null);
          setMouseDown(false);
          setDragging(false);
        }}
        onMouseUp={() => {
          if (dragging && canZoom && zoomWindow.width > 0) {
            onChangeTimeRange({
              from: xToTime(zoomWindow.x),
              to: xToTime(zoomWindow.x + zoomWindow.width),
            });
          }
          setMouseDown(false);
          setDragging(false);
        }}
        onClick={(e) => {
          const coord = toChartCoords(e);
          if (!canMark || !coord) {
            return;
          }
          const existing = pointNear(coord);
          if (existing) {
            removePoint(existing);
          } else {
            updateMarkedPoints([...markedPoints, { y: coord.y, timestamp: xToTime(coord.x) }]);
          }
        }}
      >
        {/* Task bars */}
        <g>{renderTasks()}</g>

        {/* Horizontal task separator lines */}
        <g className={styles.gridLines}>
          {taskLabels
            .filter((label) => !isSpacer(label))
            .map((label) => {
              const y = (scaleY(label) ?? 0) + scaleY.bandwidth() / 2;
              return <line key={`sep-${label}`} x1={padding.left} x2={chartWidth + padding.left} y1={y} y2={y} />;
            })}
        </g>

        {/* Vertical time marker lines */}
        <g className={styles.gridLines}>
          {scaleX.ticks(tickCount).map((t, idx) => {
            const x = scaleX(t) + padding.left;
            return <line key={`tick-${idx}`} x1={x} x2={x} y1={0} y2={chartHeight} />;
          })}
        </g>

        {/* Crosshair */}
        {canMark && mousePosition && (
          <g className={styles.crosshair}>
            <line x1={mousePosition.x} x2={mousePosition.x} y1={0} y2={chartHeight} />
            <line x1={padding.left} x2={chartWidth + padding.left} y1={mousePosition.y} y2={mousePosition.y} />
          </g>
        )}

        {/* Marked points */}
        {!compareMode && (
          <g>
            {[...markedPoints]
              .sort((a, b) => a.timestamp - b.timestamp)
              .map((point, idx, sorted) => {
                const x = timeToX(point.timestamp);
                if (x < padding.left || x > padding.left + chartWidth) {
                  return null;
                }
                const y = Math.min(point.y, chartHeight);
                // Each mark also shows the time elapsed since the previous mark.
                const prev = idx > 0 ? sorted[idx - 1] : undefined;
                const text =
                  dateTimeFormat(point.timestamp, { format: DATE_FORMAT, timeZone }) +
                  (prev ? `  (+${formatDuration(point.timestamp - prev.timestamp)})` : '');
                const labelPadding = 10;
                const labelWidth = measureText(text, '10px Arial');
                const labelX = x + labelWidth + labelPadding > width ? x - labelWidth - labelPadding : x + labelPadding;
                return (
                  <g
                    key={`${point.timestamp}-${point.y}`}
                    className={styles.markedPoint}
                    onClick={(e) => {
                      e.stopPropagation();
                      removePoint(point);
                    }}
                  >
                    <title>Click to remove</title>
                    <line className={styles.markGuide} x1={x} x2={x} y1={0} y2={chartHeight} />
                    <circle cx={Math.round(x)} cy={Math.round(y)} r={POINT_HIT_RADIUS} fill="red" stroke="black" />
                    <text
                      x={Math.max(labelX, labelPadding)}
                      y={Math.max(y - 5, labelPadding)}
                      fontSize="10px"
                      className={styles.markedPointLabel}
                    >
                      {text}
                    </text>
                  </g>
                );
              })}
          </g>
        )}

        {/* Zoom window */}
        {canZoom && dragging && (
          <rect fill={theme.colors.text.primary} opacity={0.1} pointerEvents="none" {...zoomWindow} />
        )}

        {renderLegend()}

        {/* X-axis */}
        <g
          transform={`translate(${padding.left}, ${chartHeight})`}
          className={styles.axis}
          ref={(node) => {
            if (node) {
              d3.select(node).call(axisX);
            }
          }}
        />

        {/* Y-axis */}
        {showYAxis && (
          <g
            transform={`translate(${padding.left}, 0)`}
            className={styles.axis}
            ref={(node) => {
              if (!node) {
                return;
              }
              const axis = d3.axisLeft(scaleY).tickFormat((d) => (isSpacer(d) ? '' : d));
              const selection = d3.select(node);
              selection.call(axis);
              // Hide the tick lines of the spacer rows.
              selection
                .selectAll<SVGGElement, string>('.tick')
                .filter((d) => isSpacer(d))
                .select('line')
                .attr('display', 'none');
              // In compare mode, draw the "(build)" part of each label in the build's color.
              if (compareMode) {
                selection.selectAll<SVGTextElement, string>('.tick text').each(function (d) {
                  const info = rowInfo[d];
                  if (!info?.group) {
                    return;
                  }
                  const text = d3.select(this).text(null);
                  text.append('tspan').text(`${info.base} `);
                  text.append('tspan').attr('fill', buildColor(info.group)).text(`(${info.group})`);
                });
              }
            }}
          />
        )}
      </svg>
    </div>
  );
};

const getStyles = (theme: GrafanaTheme2) => ({
  root: css`
    position: relative;
    display: flex;
    flex-direction: column;
  `,
  toolbar: css`
    display: flex;
    align-items: center;
    gap: ${theme.spacing(1)};
    height: ${TOOLBAR_HEIGHT - 8}px;
    margin-bottom: 8px;
    flex-shrink: 0;
    overflow: auto hidden;
  `,
  noShrink: css`
    flex-shrink: 0;
  `,
  search: css`
    display: flex;
    align-items: center;
    gap: 4px;
    flex: 0 1 320px;
    min-width: 200px;
    height: 32px;
    padding-right: 6px;
    border: 1px solid ${theme.components.input.borderColor};
    border-radius: ${theme.shape.radius.default};
    background: ${theme.components.input.background};
  `,
  searchInput: css`
    flex: 1;
    min-width: 0;
    height: 100%;
    padding: 0 ${theme.spacing(1)};
    border: none;
    outline: none;
    background: transparent;
    color: ${theme.components.input.text};
    font-size: ${theme.typography.body.fontSize};
  `,
  toggle: css`
    border: none;
    border-radius: ${theme.shape.radius.default};
    padding: 2px 5px;
    font-size: 10px;
    cursor: pointer;
    color: ${theme.colors.text.secondary};
    background: ${theme.colors.action.hover};
  `,
  toggleActive: css`
    color: ${theme.colors.primary.contrastText};
    background: ${theme.colors.primary.main};
  `,
  builds: css`
    display: flex;
    align-items: center;
    flex: 1 1 260px;
    min-width: 200px;
    max-height: 32px;
    overflow-y: auto;
  `,
  buildsLabel: css`
    flex-shrink: 0;
    align-self: stretch;
    display: flex;
    align-items: center;
    padding: 0 ${theme.spacing(1)};
    border: 1px solid ${theme.components.input.borderColor};
    border-right: none;
    border-radius: ${theme.shape.radius.default} 0 0 ${theme.shape.radius.default};
    background: ${theme.colors.background.secondary};
    font-size: ${theme.typography.bodySmall.fontSize};
    font-weight: ${theme.typography.fontWeightMedium};
  `,
  multiSelect: css`
    flex: 1 1 300px;
    min-width: 200px;
    max-height: 32px;
    overflow-y: auto;
  `,
  dropdown: css`
    position: absolute;
    top: ${TOOLBAR_HEIGHT}px;
    left: 0;
    width: min(550px, 100%);
    z-index: 1000;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: ${theme.colors.background.secondary};
    border: 1px solid ${theme.colors.border.medium};
    border-radius: ${theme.shape.radius.default};
    box-shadow: ${theme.shadows.z3};
  `,
  dropdownList: css`
    flex: 1;
    overflow-y: auto;
    padding: ${theme.spacing(1)};
  `,
  dropdownItem: css`
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: ${theme.spacing(1)};
    padding: ${theme.spacing(0.5, 1)};
    margin-bottom: ${theme.spacing(0.5)};
    border: 1px solid ${theme.colors.border.weak};
    border-radius: ${theme.shape.radius.default};
    background: ${theme.colors.background.primary};
  `,
  dropdownFooter: css`
    display: flex;
    justify-content: space-between;
    gap: ${theme.spacing(1)};
    padding: ${theme.spacing(1)};
    border-top: 1px solid ${theme.colors.border.weak};
  `,
  ellipsis: css`
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  `,
  emptyMessage: css`
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    padding: ${theme.spacing(2)};
    text-align: center;
    color: ${theme.colors.text.secondary};
    background: ${theme.colors.background.secondary};
    border-radius: ${theme.shape.radius.default};
    pointer-events: none;
  `,
  hoverTime: css`
    position: absolute;
    top: ${TOOLBAR_HEIGHT + 4}px;
    right: 30px;
    padding: 4px 6px;
    background: rgba(0, 0, 0, 0.7);
    color: white;
    border-radius: ${theme.shape.radius.default};
    font-size: ${theme.typography.bodySmall.fontSize};
    z-index: 15;
    pointer-events: none;
  `,
  scrollbars: css`
    scrollbar-width: thin;
    scrollbar-color: ${theme.colors.primary.main} ${theme.colors.background.primary};
  `,
  axis: css`
    font-family: ${theme.typography.fontFamily};
    font-size: ${theme.typography.bodySmall.fontSize};
  `,
  gridLines: css`
    pointer-events: none;
    line {
      stroke: rgba(128, 128, 128, 0.25);
      stroke-width: 0.5px;
    }
  `,
  crosshair: css`
    pointer-events: none;
    line {
      stroke: ${theme.colors.text.secondary};
      stroke-width: 1px;
    }
  `,
  markedPoint: css`
    cursor: pointer;
  `,
  legend: css`
    font-family: ${theme.typography.fontFamily};
    font-size: ${theme.typography.bodySmall.fontSize};
    text {
      fill: ${theme.colors.text.secondary};
    }
  `,
  markGuide: css`
    stroke: red;
    stroke-width: 1px;
    stroke-dasharray: 3 3;
    opacity: 0.6;
    pointer-events: none;
  `,
  markedPointLabel: css`
    fill: ${theme.colors.text.primary};
    paint-order: stroke;
    stroke: ${theme.colors.background.primary};
    stroke-width: 3px;
  `,
  tooltip: {
    header: css`
      font-weight: ${theme.typography.fontWeightMedium};
      font-size: ${theme.typography.body.fontSize};
      margin-bottom: ${theme.spacing(1)};
    `,
    value: css`
      margin-bottom: ${theme.spacing(0.5)};
    `,
    faint: css`
      margin-bottom: ${theme.spacing(0.5)};
      color: ${theme.colors.text.secondary};
    `,
    badge: css`
      margin: 0 ${theme.spacing(0.5)} ${theme.spacing(0.5)} 0;
      max-width: 100%;
      overflow: hidden;
    `,
  },
});
