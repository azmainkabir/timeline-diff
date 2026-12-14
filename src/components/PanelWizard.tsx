// SPDX-License-Identifier: Apache-2.0
import React from 'react';
import { css } from '@emotion/css';
import { Field, FieldType, GrafanaTheme2 } from '@grafana/data';
import { useStyles2 } from '@grafana/ui';

export interface Usage {
  schema: Array<{ type: FieldType; description: string }>;
}

interface Props extends Usage {
  /** Fields found in the query result, if any. */
  fields?: Field[];
}

/** Help text shown when the query result can't be visualized yet. */
export const PanelWizard = ({ schema, fields }: Props) => {
  const styles = useStyles2(getStyles);

  return (
    <div className={styles.root}>
      <h4>{fields ? 'Configure the panel dimensions' : 'No data'}</h4>
      <p>This panel needs a query result with the following fields:</p>
      <ul>
        {schema.map((s, i) => (
          <li key={i}>
            <code>{s.type}</code> – {s.description}
          </li>
        ))}
      </ul>
      {fields && (
        <>
          <p>Fields in the current result:</p>
          <ul>
            {fields.map((f, i) => (
              <li key={i}>
                <code>{f.type}</code> – {f.name}
              </li>
            ))}
          </ul>
          <p>Pick the fields under “Dimensions” in the panel options.</p>
        </>
      )}
    </div>
  );
};

const getStyles = (theme: GrafanaTheme2) => ({
  root: css`
    padding: ${theme.spacing(2)};
    overflow: auto;
    height: 100%;
    color: ${theme.colors.text.secondary};
  `,
});
