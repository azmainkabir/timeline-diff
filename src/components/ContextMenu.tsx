// SPDX-License-Identifier: Apache-2.0
// Based on grafana-gantt-panel by Marcus Olsson (Apache-2.0), modified for Timeline Diff. See NOTICE.
import React from 'react';
import {
  ContextMenu as GrafanaContextMenu,
  MenuGroup as GrafanaMenuGroup,
  MenuItem as GrafanaMenuItem,
  MenuItemProps,
} from '@grafana/ui';

export interface MenuGroup {
  label: string;
  items: MenuItemProps[];
}

interface Props {
  x: number;
  y: number;
  onClose: () => void;
  renderMenuItems: () => MenuGroup[];
  renderHeader: () => React.ReactNode;
}

/**
 * Thin wrapper around the grafana/ui ContextMenu that takes menu groups as data.
 *
 * The original plugin also shipped a LegacyContextMenu for Grafana < 8. That
 * fallback is gone, since this build targets current Grafana versions only.
 */
export const ContextMenu = ({ x, y, onClose, renderMenuItems, renderHeader }: Props) => (
  <GrafanaContextMenu
    x={x}
    y={y}
    onClose={onClose}
    renderHeader={renderHeader}
    renderMenuItems={() =>
      renderMenuItems().map((group, index) => (
        <GrafanaMenuGroup key={`${group.label}${index}`} label={group.label} ariaLabel={group.label}>
          {group.items.map((item, i) => (
            <GrafanaMenuItem key={`${item.label}${i}`} {...item} />
          ))}
        </GrafanaMenuGroup>
      ))
    }
  />
);
