// SPDX-License-Identifier: Apache-2.0
export type SortBy = 'text' | 'startTime' | 'endTime' | 'duration';
export type SortOrder = 'asc' | 'desc';

export interface ColorMapping {
  text: string;
  color: string;
}

/** A point the user marked on the chart with the "Mark" tool. */
export interface MarkedPoint {
  /** Vertical position in chart pixels. */
  y: number;
  /** Time (epoch ms) the point was placed at. Its horizontal position is derived from this. */
  timestamp: number;
}

export interface Experiments {
  enabled: boolean;
  lockToExtents: boolean;
  relativeXAxis: boolean;
}

export interface PanelOptions {
  // Dimensions (names in the editor: Filter by, Row label, Compare by)
  textField?: string;
  textFieldChild?: string;
  startField?: string;
  endField?: string;
  colorByField?: string;
  /** "Compare by": field identifying the run, e.g. the app build. Values are picked in the panel toolbar. */
  groupByField?: string;
  labelFields?: string[];
  uniqueCountField?: string;

  // Display
  showYAxis: boolean;
  sortBy: SortBy;
  sortOrder: SortOrder;
  colors?: ColorMapping[];
  /** Border color of the reference build (optional; otherwise a palette color). */
  baselineBorderColor?: string;
  /** No longer used: every compared build now gets its own color. Kept so old dashboards still load. */
  targetBorderColor?: string;
  /** Explicit border colors per build. */
  buildColors?: ColorMapping[];
  /** Outline bars with their build's color in compare mode. Default on. */
  showBuildBorders?: boolean;

  experiments?: Experiments;

  // UI state persisted in the panel JSON when the dashboard is saved.
  selectedGroupsForFilter?: string[];
  /** Values of the Compare by field (e.g. builds) to show. The first one is the reference. */
  selectedBuilds?: string[];
  markedPoints?: MarkedPoint[];
}
