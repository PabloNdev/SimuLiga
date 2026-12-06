"use client";

import { useLocale } from "@/lib/i18n";

export function LoadingState({
  title,
  note,
}: {
  title?: string;
  note?: string;
}) {
  const { tr } = useLocale();
  return (
    <div className="loading-state" role="status" aria-live="polite">
      <span className="loading-dots" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <strong>{title ?? tr("Simulando temporadas", "Simulating seasons")}</strong>
      {note ? <span>{note}</span> : null}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const { tr } = useLocale();
  return (
    <div className="error-state" role="alert">
      <strong>{tr("No se pudo cargar", "Could not load")}</strong>
      <span>{message}</span>
      {onRetry ? (
        <button type="button" className="btn" onClick={onRetry}>
          {tr("Reintentar", "Retry")}
        </button>
      ) : null}
    </div>
  );
}

export function SkeletonPanel({ height = 280 }: { height?: number }) {
  return (
    <div className="panel" aria-hidden="true">
      <div className="panel-head">
        <div className="skeleton skeleton-line short" />
      </div>
      <div className="panel-body">
        <div className="skeleton" style={{ height }} />
      </div>
    </div>
  );
}
