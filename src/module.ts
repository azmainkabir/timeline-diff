// SPDX-License-Identifier: Apache-2.0
// Based on grafana-gantt-panel by Marcus Olsson (Apache-2.0), modified for Timeline Diff. See NOTICE.
import { FieldType, PanelPlugin } from '@grafana/data';
import { ColorEditor } from './components/ColorEditor';
import { FieldSelectEditor } from './components/FieldSelectEditor';
import { TimelinePanel } from './components/TimelinePanel';
import { PanelOptions } from './types';

export const plugin = new PanelPlugin<PanelOptions>(TimelinePanel).useFieldConfig().setPanelOptions((builder) => {
  return builder
    .addBooleanSwitch({
      path: 'experiments.enabled',
      name: 'Enable experiments',
      description: `Try out new features that we're working on. Be aware that experiments can be unstable and may break your panel. Use at your own risk.`,
      category: ['Experiments'],
      defaultValue: false,
    })
    .addBooleanSwitch({
      path: 'experiments.lockToExtents',
      name: 'Lock to extents',
      description: 'Locks the view to the oldest start time and the most recent end time. This disables zooming.',
      category: ['Experiments'],
      defaultValue: false,
      showIf: (options) => !!options.experiments?.enabled,
    })
    .addBooleanSwitch({
      path: 'experiments.relativeXAxis',
      name: 'Relative time',
      description: 'Displays the duration since the start of the first task.',
      category: ['Experiments'],
      defaultValue: false,
      showIf: (options) => !!options.experiments?.enabled,
    })
    .addCustomEditor({
      id: 'textField',
      path: 'textField',
      name: 'Filter by',
      description:
        'Field whose values fill the Search box and the item selector in the panel toolbar, e.g. the operation. Only tasks with a selected value are drawn. Also used as the row label when Row label is empty. Defaults to the first text field.',
      editor: FieldSelectEditor,
      category: ['Dimensions'],
      settings: {
        filterByType: [FieldType.string],
      },
    })
    .addCustomEditor({
      id: 'textFieldChild',
      path: 'textFieldChild',
      name: 'Row label (optional)',
      description:
        'Field used to label the rows, e.g. the function name. Tasks with the same value share a row. Defaults to the Filter by field.',
      editor: FieldSelectEditor,
      category: ['Dimensions'],
      settings: {
        filterByType: [FieldType.string],
      },
    })
    .addCustomEditor({
      id: 'groupByField',
      path: 'groupByField',
      name: 'Compare by',
      description:
        'Optional field whose values you compare, e.g. the app build. Its values appear in a selector in the panel toolbar. With two or more selected, each row is split into one row per value on a relative time axis, and the first one selected is the reference. With one selected, that run is shown on its own.',
      editor: FieldSelectEditor,
      category: ['Dimensions'],
      settings: {
        filterByType: [FieldType.string, FieldType.number],
      },
    })
    .addCustomEditor({
      id: 'startField',
      path: 'startField',
      name: 'Start time',
      description: 'Field to use for the start time. Defaults to the first time field.',
      editor: FieldSelectEditor,
      category: ['Dimensions'],
      settings: {
        filterByType: [FieldType.time, FieldType.string, FieldType.number],
      },
    })
    .addCustomEditor({
      id: 'endField',
      path: 'endField',
      name: 'End time',
      description: 'Field to use for the end time. Defaults to the second time field.',
      editor: FieldSelectEditor,
      category: ['Dimensions'],
      settings: {
        filterByType: [FieldType.time, FieldType.string, FieldType.number],
      },
    })
    .addCustomEditor({
      id: 'colorByField',
      path: 'colorByField',
      name: 'Color by',
      description: 'Field to use for colors. Defaults to the Filter by field.',
      editor: FieldSelectEditor,
      category: ['Dimensions'],
      settings: {
        filterByType: [FieldType.string, FieldType.number],
      },
    })
    .addCustomEditor({
      id: 'labelFields',
      path: 'labelFields',
      name: 'Labels',
      description: 'Fields to show as labels in the tooltip.',
      editor: FieldSelectEditor,
      category: ['Dimensions'],
      settings: {
        multi: true,
      },
    })
    .addCustomEditor({
      id: 'uniqueCountField',
      path: 'uniqueCountField',
      name: 'Unique instance counts field',
      description: 'Shows in the tooltip how many times the value of this field occurs in the row.',
      editor: FieldSelectEditor,
      category: ['Metrics'],
      settings: {
        filterByType: [FieldType.string],
      },
    })
    .addBooleanSwitch({
      path: 'showYAxis',
      name: 'Show Y-axis',
      defaultValue: true,
    })
    .addSelect({
      path: 'sortBy',
      name: 'Sort by',
      defaultValue: 'startTime',
      settings: {
        options: [
          { label: 'Text', value: 'text', description: 'Sort tasks alphabetically by their text' },
          { label: 'Start time', value: 'startTime', description: 'Sort tasks chronologically by their start time' },
          { label: 'End time', value: 'endTime', description: 'Sort tasks by end time' },
          { label: 'Duration', value: 'duration', description: 'Sort tasks by duration' },
        ],
      },
    })
    .addSelect({
      path: 'sortOrder',
      name: 'Sort order',
      defaultValue: 'asc',
      settings: {
        options: [
          {
            label: 'Ascending',
            value: 'asc',
            description: 'A-Z if sorting by text, or oldest to most recent if sorting by time',
          },
          {
            label: 'Descending',
            value: 'desc',
            description: 'Z-A if sorting by text, or most recent to oldest if sorting by time',
          },
        ],
      },
    })
    .addBooleanSwitch({
      path: 'showBuildBorders',
      name: 'Show build borders',
      description: 'Outline each bar with the color of its build, so builds can be told apart.',
      category: ['Compare mode'],
      defaultValue: true,
    })
    .addColorPicker({
      path: 'baselineBorderColor',
      name: 'Reference build color',
      description:
        'Border color of the reference build (the first one selected). Leave empty to use an automatic color.',
      category: ['Compare mode'],
      settings: { enableNamedColors: true },
      showIf: (options) => options.showBuildBorders !== false,
    })
    .addCustomEditor({
      id: 'buildColors',
      path: 'buildColors',
      name: 'Build colors',
      description:
        'Fixed border colors for specific builds (type the build name, e.g. v2.4.0). Other builds get automatic, distinct colors.',
      editor: ColorEditor,
      category: ['Compare mode'],
      showIf: (options) => options.showBuildBorders !== false,
    })
    .addCustomEditor({
      id: 'colors',
      path: 'colors',
      name: 'Color mappings',
      description: 'Fixed colors for specific "Color by" values. Other values get an automatic color.',
      editor: ColorEditor,
      showIf: (options, data) => {
        // Same logic as TimelinePanel uses to find the Color by field: only show
        // the mappings when that field is textual.
        if (!data || !data.length) {
          return false;
        }
        const frame = data[0];
        const textField = options.textField
          ? frame.fields.find((f) => f.name === options.textField)
          : frame.fields.find((f) => f.type === FieldType.string);
        const colorByField = options.colorByField
          ? frame.fields.find((f) => f.name === options.colorByField)
          : textField;
        return colorByField?.type === FieldType.string;
      },
    });
});
