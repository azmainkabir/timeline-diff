// SPDX-License-Identifier: Apache-2.0
// Based on grafana-gantt-panel by Marcus Olsson (Apache-2.0), modified for Timeline Diff. See NOTICE.
import React from 'react';
import { Field, FieldType, PanelProps } from '@grafana/data';
import { useTheme2 } from '@grafana/ui';
import { PanelOptions } from '../types';
import { toTimeField } from '../utils';
import { TimelineChart } from './TimelineChart';
import { PanelWizard, Usage } from './PanelWizard';

const usage: Usage = {
  schema: [
    { type: FieldType.string, description: 'Task name' },
    { type: FieldType.time, description: 'Task start time' },
    { type: FieldType.time, description: 'Task end time' },
  ],
};

type Props = PanelProps<PanelOptions>;

export const TimelinePanel = ({
  options,
  data,
  width,
  height,
  timeRange,
  onChangeTimeRange,
  timeZone,
  onOptionsChange,
}: Props) => {
  const theme = useTheme2();

  // TODO: Support multiple data frames.
  const frame = data.series[0];

  if (!frame) {
    return (
      <div style={{ width, height }}>
        <PanelWizard {...usage} />
      </div>
    );
  }

  const byName = (name?: string) => (name ? frame.fields.find((f) => f.name === name) : undefined);

  // Use the field the user picked, otherwise guess from the field type.
  const textField = (byName(options.textField) ?? frame.fields.find((f) => f.type === FieldType.string)) as
    Field<string> | undefined;
  const textFieldChild = byName(options.textFieldChild) as Field<string> | undefined;

  const startField = toTimeField(
    byName(options.startField) ?? frame.fields.find((f) => f.type === FieldType.time),
    timeZone,
    theme
  );
  const endField = toTimeField(
    byName(options.endField) ??
      frame.fields.filter((f) => f.name !== startField?.name).find((f) => f.type === FieldType.time),
    timeZone,
    theme
  );

  if (!textField || !startField || !endField) {
    return (
      <div style={{ width, height }}>
        <PanelWizard
          {...usage}
          fields={frame.fields.map((field) => {
            if (startField && startField.name === field.name) {
              return startField;
            }
            if (endField && endField.name === field.name) {
              return endField;
            }
            return field;
          })}
        />
      </div>
    );
  }

  const colorByField = byName(options.colorByField) ?? textField;
  const groupByField = byName(options.groupByField);
  const labelFields = (options.labelFields ?? []).map(byName).filter((f): f is Field => !!f);
  const uniqueCountField = byName(options.uniqueCountField);

  return (
    <TimelineChart
      textField={textField}
      textFieldChild={textFieldChild}
      startField={startField}
      endField={endField}
      colorByField={colorByField}
      groupByField={groupByField}
      labelFields={labelFields}
      uniqueCountField={uniqueCountField}
      timeRange={timeRange}
      timeZone={timeZone}
      width={width}
      height={height}
      onChangeTimeRange={onChangeTimeRange}
      options={options}
      onOptionsChange={onOptionsChange}
    />
  );
};
