"use client";

import { useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";

export interface ChartHoverState {
  index: number;
  left: number;
  top: number;
  height: number;
  flip: boolean;
}

/**
 * Tracks the nearest x index and the pointer position inside a chart wrapper.
 * The chart passes its viewBox width so the pointer can be converted from CSS
 * pixels to SVG coordinates before resolving the index.
 */
export function useChartHover(
  viewWidth: number,
  resolveIndex: (viewX: number) => number | null,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hover, setHover] = useState<ChartHoverState | null>(null);

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const node = containerRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const left = event.clientX - rect.left;
    const top = event.clientY - rect.top;
    const index = resolveIndex((left / rect.width) * viewWidth);
    if (index == null) {
      setHover(null);
      return;
    }
    setHover({
      index,
      left,
      top,
      height: rect.height,
      flip: left > rect.width * 0.62,
    });
  }

  function onPointerLeave() {
    setHover(null);
  }

  return {
    containerRef,
    hover,
    onPointerMove,
    onPointerLeave,
    onPointerCancel: onPointerLeave,
  };
}
