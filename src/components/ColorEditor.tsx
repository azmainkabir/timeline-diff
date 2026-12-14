// SPDX-License-Identifier: Apache-2.0
// Based on grafana-gantt-panel by Marcus Olsson (Apache-2.0), modified for Timeline Diff. See NOTICE.
import React, { FormEvent } from 'react';
import { css } from '@emotion/css';
import { GrafanaTheme2, StandardEditorProps } from '@grafana/data';
import { Button, ColorPicker, IconButton, Input, useStyles2 } from '@grafana/ui';
import { ColorMapping } from '../types';

type Props = StandardEditorProps<ColorMapping[] | undefined>;

/** Panel option editor for mapping "Color by" values to colors. */
export const ColorEditor = ({ value, onChange }: Props) => {
  const styles = useStyles2(getStyles);
  const colors = value ?? [];

  const onTextChange = (index: number) => (event: FormEvent<HTMLInputElement>) => {
    const text = event.currentTarget.value;
    onChange(colors.map((v, i) => (i === index ? { ...v, text } : v)));
  };

  const onColorChange = (index: number) => (color: string) => {
    onChange(colors.map((v, i) => (i === index ? { ...v, color } : v)));
  };

  const onRemoveColor = (index: number) => {
    onChange(colors.filter((_, i) => i !== index));
  };

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        icon="plus"
        fullWidth
        className={styles.addButton}
        onClick={() => onChange([...colors, { text: '', color: 'green' }])}
      >
        Add color mapping
      </Button>
      <div>
        {colors.map(({ text, color }, i) => (
          <Input
            key={i}
            type="text"
            className={styles.row}
            placeholder="Value"
            value={text}
            onChange={onTextChange(i)}
            prefix={
              <div className={styles.picker}>
                <ColorPicker color={color} onChange={onColorChange(i)} />
              </div>
            }
            suffix={<IconButton name="trash-alt" tooltip="Remove mapping" onClick={() => onRemoveColor(i)} />}
          />
        ))}
      </div>
    </>
  );
};

const getStyles = (theme: GrafanaTheme2) => ({
  addButton: css`
    margin-bottom: ${theme.spacing(1)};
  `,
  row: css`
    margin-bottom: ${theme.spacing(1)};
  `,
  picker: css`
    padding: 0 ${theme.spacing(1)};
  `,
});
