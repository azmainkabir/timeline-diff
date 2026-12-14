// SPDX-License-Identifier: Apache-2.0
import React from 'react';
import { FieldType, SelectableValue, StandardEditorProps } from '@grafana/data';
import { MultiSelect, Select } from '@grafana/ui';

interface Settings {
  /** Only list fields of these types. All fields are listed when omitted. */
  filterByType?: FieldType[];
  /** Allow picking several fields. The value is then a string array. */
  multi?: boolean;
}

type Props = StandardEditorProps<string | string[] | undefined, Settings>;

/**
 * Panel option editor that lets the user pick one or more fields from the
 * panel's query result.
 */
export const FieldSelectEditor = ({ value, onChange, context, item }: Props) => {
  const settings: Settings = item.settings ?? {};

  const names = new Set<string>();
  for (const frame of context.data ?? []) {
    for (const field of frame.fields) {
      if (!settings.filterByType || settings.filterByType.includes(field.type)) {
        names.add(field.name);
      }
    }
  }
  const options: Array<SelectableValue<string>> = [...names].map((name) => ({ label: name, value: name }));

  if (settings.multi) {
    const current = Array.isArray(value) ? value : value ? [value] : [];
    return (
      <MultiSelect<string>
        options={options}
        value={current}
        isClearable
        placeholder="Choose fields"
        onChange={(selected) => onChange(selected.map((s) => s.value!).filter(Boolean))}
      />
    );
  }

  return (
    <Select<string>
      options={options}
      value={typeof value === 'string' ? value : null}
      isClearable
      placeholder="Auto"
      onChange={(selected) => onChange(selected?.value)}
    />
  );
};
