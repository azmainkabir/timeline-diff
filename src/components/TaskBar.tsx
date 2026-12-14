// SPDX-License-Identifier: Apache-2.0
// Based on grafana-gantt-panel by Marcus Olsson (Apache-2.0), modified for Timeline Diff. See NOTICE.
import React, { useState } from 'react';
import { css } from '@emotion/css';
import { Field, GrafanaTheme2, LinkModel } from '@grafana/data';
import { Tooltip, useStyles2 } from '@grafana/ui';
import { ContextMenu } from './ContextMenu';

interface Props {
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  /** Optional outline color (baseline/target border). No outline when empty. */
  borderColor?: string;
  tooltip: React.ReactElement;
  links: Array<LinkModel<Field>>;
  /** When false (e.g. while marking), clicks pass through to the chart instead of opening the menu. */
  clickable?: boolean;
}

const BORDER_WIDTH = 2;

/** A single task bar. Hover shows the tooltip; click opens a menu with data links. */
export const TaskBar = ({ x, y, width, height, color, borderColor, tooltip, links, clickable = true }: Props) => {
  const styles = useStyles2(getStyles);
  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null);

  return (
    <>
      {menuPos && (
        <ContextMenu
          x={menuPos.x}
          y={menuPos.y}
          onClose={() => setMenuPos(null)}
          renderHeader={() => <div className={styles.menuHeader}>{tooltip}</div>}
          renderMenuItems={() =>
            [
              {
                label: 'Data links',
                items: links.map((link) => ({
                  label: link.title,
                  ariaLabel: link.title,
                  url: link.href,
                  target: link.target,
                  icon: link.target === '_self' ? ('link' as const) : ('external-link-alt' as const),
                  onClick: link.onClick,
                })),
              },
            ].filter((group) => group.items.length)
          }
        />
      )}
      <Tooltip content={tooltip}>
        <g
          className={styles.task}
          onClick={(e) => {
            if (!clickable) {
              return;
            }
            // Don't let the click reach the chart (zoom / mark handlers).
            e.stopPropagation();
            setMenuPos({ x: e.clientX, y: e.clientY });
          }}
        >
          <rect
            fill={color}
            x={x}
            y={y}
            width={width}
            height={Math.max(height, 1)}
            rx={2}
            ry={2}
            stroke={borderColor || 'none'}
            strokeWidth={borderColor ? BORDER_WIDTH : 0}
          />
        </g>
      </Tooltip>
    </>
  );
};

const getStyles = (theme: GrafanaTheme2) => ({
  task: css`
    cursor: pointer;
  `,
  menuHeader: css`
    padding: ${theme.spacing(0.5, 1)};
  `,
});
