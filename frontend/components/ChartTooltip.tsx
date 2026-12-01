"use client";

import type { CSSProperties } from "react";

export interface ChartTooltipEntry {
  key: string;
  label: string;
  value: string;
  color?: string;
  muted?: boolean;
}

export function tooltipTop(
  cursorTop: number,
  containerHeight: number,
  entryCount: number,
): number {
  const estimatedHeight = Math.min(340, 48 + entryCount * 18);
  return Math.max(
    8,
    Math.min(cursorTop + 10, containerHeight - estimatedHeight - 8),
  );
}

export function ChartTooltip({
  title,
  entries,
  left,
  top,
  flip,
}: {
  title: string;
  entries: ChartTooltipEntry[];
  left: number;
  top: number;
  flip: boolean;
}) {
  if (entries.length === 0) return null;

  return (
    <div
      className={`chart-tooltip${flip ? " is-flipped" : ""}`}
      style={{ left, top } as CSSProperties}
      role="tooltip"
    >
      <div className="chart-tooltip-title">{title}</div>
      <ul className="chart-tooltip-list">
        {entries.map((entry) => (
          <li
            key={entry.key}
            className={entry.muted ? "is-empty" : undefined}
          >
            <span
              className="chart-tooltip-swatch"
              style={{ background: entry.color ?? "var(--muted)" }}
              aria-hidden="true"
            />
            <span className="chart-tooltip-label">{entry.label}</span>
            <strong className="chart-tooltip-value">{entry.value}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
