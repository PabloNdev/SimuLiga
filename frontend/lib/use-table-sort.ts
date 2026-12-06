"use client";

import { useCallback, useState } from "react";

export type SortDirection = "asc" | "desc";

export interface SortState<K extends string> {
  key: K | null;
  direction: SortDirection;
}

export type SortValue = string | number | null | undefined;

export function compareSortValues(
  a: SortValue,
  b: SortValue,
  direction: SortDirection,
): number {
  const aNull = a === null || a === undefined || (typeof a === "number" && !Number.isFinite(a));
  const bNull = b === null || b === undefined || (typeof b === "number" && !Number.isFinite(b));
  if (aNull && bNull) return 0;
  if (aNull) return 1;
  if (bNull) return -1;

  let diff: number;
  if (typeof a === "string" && typeof b === "string") {
    diff = a.localeCompare(b, "es", { sensitivity: "base" });
  } else {
    diff = Number(a) - Number(b);
  }
  return direction === "asc" ? diff : -diff;
}

export function sortRowsBy<T, K extends string>(
  rows: readonly T[],
  sort: SortState<K>,
  getValue: (row: T, key: K) => SortValue,
): T[] {
  if (sort.key === null) return [...rows];
  const activeKey = sort.key;
  const { direction } = sort;
  return [...rows].sort((a, b) =>
    compareSortValues(getValue(a, activeKey), getValue(b, activeKey), direction),
  );
}

export function useTableSort<K extends string>(
  defaultKey: K | null = null,
  defaultDirection: SortDirection = "asc",
) {
  const [sort, setSort] = useState<SortState<K>>({
    key: defaultKey,
    direction: defaultDirection,
  });

  const toggleSort = useCallback(
    (key: K, initialDirection: SortDirection = "desc") => {
      setSort((current) => {
        if (current.key === key) {
          return {
            key,
            direction: current.direction === "asc" ? "desc" : "asc",
          };
        }
        return { key, direction: initialDirection };
      });
    },
    [],
  );

  return { sort, toggleSort, setSort };
}
