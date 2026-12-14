// SPDX-License-Identifier: Apache-2.0
/**
 * Small helpers that replace the unmaintained `grafana-plugin-support` package
 * the original plugin depended on.
 */
import { dateTimeParse, Field, FieldType, getDisplayProcessor, GrafanaTheme2 } from '@grafana/data';

/**
 * Converts a time, number (epoch ms) or string (date text) field into a time
 * field with a display processor, so it can be used for start/end times.
 */
export const toTimeField = (
  field: Field | undefined,
  timeZone: string,
  theme: GrafanaTheme2
): Field<number | null> | undefined => {
  if (!field) {
    return undefined;
  }

  let values: Array<number | null>;
  switch (field.type) {
    case FieldType.time:
    case FieldType.number:
      values = field.values.map((v: unknown) => (v == null ? null : Number(v)));
      break;
    case FieldType.string:
      values = field.values.map((v: unknown) => {
        if (v == null || v === '') {
          return null;
        }
        // Numeric strings are treated as epoch milliseconds.
        if (/^-?\d+(\.\d+)?$/.test(String(v))) {
          return Number(v);
        }
        const parsed = dateTimeParse(String(v), { timeZone });
        return parsed.isValid() ? parsed.valueOf() : null;
      });
      break;
    default:
      return undefined;
  }

  const timeField: Field<number | null> = {
    ...field,
    type: FieldType.time,
    values,
  };
  timeField.display = getDisplayProcessor({ field: timeField, theme, timeZone });
  return timeField;
};

let canvas: HTMLCanvasElement | undefined;

/** Measures the rendered width of a piece of text. */
export const measureText = (text: string, font: string): number => {
  if (!canvas) {
    canvas = document.createElement('canvas');
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return text.length * 7;
  }
  ctx.font = font;
  return ctx.measureText(text).width;
};

/** Escapes a string so it can be used literally inside a RegExp. */
export const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Automatic bar color for a value. This is the same formula the original
 * plugin used, so existing dashboards keep their colors.
 */
export const autoColor = (value: unknown, displayColor?: string): string => {
  const base = displayColor?.startsWith('#') ? parseInt(displayColor.slice(1), 16) : 0;
  const hash = String(value)
    .split('')
    .reduce((acc: number, char: string) => acc * 31 + char.charCodeAt(0), 0);
  const hue = Math.abs((Number.isNaN(base) ? 0 : base) + hash * 17) % 360;
  return `hsl(${Number.isFinite(hue) ? hue : 0}, 70%, 50%)`;
};

/**
 * Picks a tick label format from the visible time span. Port of the
 * `graphTimeFormat` helper that older versions of @grafana/ui exported.
 */
export const graphTimeFormat = (ticks: number, min: number, max: number): string => {
  if (!ticks || !(max > min)) {
    return 'HH:mm';
  }
  const range = max - min;
  const secPerTick = range / ticks / 1000;
  const oneDay = 86400000;
  const oneYear = 31536000000;

  if (secPerTick < 1) {
    return 'HH:mm:ss.SSS';
  }
  if (secPerTick <= 45) {
    return 'HH:mm:ss';
  }
  if (range <= oneDay) {
    return 'HH:mm';
  }
  if (secPerTick <= 80000) {
    return 'MM/DD HH:mm';
  }
  if (range <= oneYear || secPerTick <= 2000000) {
    return 'MM/DD';
  }
  return 'YYYY-MM';
};
