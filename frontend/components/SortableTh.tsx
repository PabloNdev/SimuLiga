"use client";

import type { ReactNode } from "react";
import type { SortDirection, SortState } from "@/lib/use-table-sort";

export function SortableTh<K extends string>({
  column,
  sort,
  onSort,
  initialDirection = "desc",
  className,
  children,
  suffix,
  title,
}: {
  column: K;
  sort: SortState<K>;
  onSort: (key: K, initialDirection?: SortDirection) => void;
  initialDirection?: SortDirection;
  className?: string;
  children: ReactNode;
  suffix?: ReactNode;
  title?: string;
}) {
  const isActive = sort.key === column;
  const ariaSort = isActive
    ? sort.direction === "asc"
      ? "ascending"
      : "descending"
    : "none";

  return (
    <th
      scope="col"
      className={[className, "sort-th", isActive ? "is-sorted" : ""]
        .filter(Boolean)
        .join(" ")}
      aria-sort={ariaSort}
      title={title}
    >
      <span className="sort-th-inner">
        <button
          type="button"
          className="sort-btn"
          onClick={() => onSort(column, initialDirection)}
        >
          <span>{children}</span>
          <span className="sort-indicator" aria-hidden="true">
            {isActive ? (sort.direction === "asc" ? "▲" : "▼") : "⇅"}
          </span>
        </button>
        {suffix}
      </span>
    </th>
  );
}
