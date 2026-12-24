import { useI18nStore } from "../../stores/useI18nStore";
import { useToastStore, type ToastType } from "../../stores/useToastStore";

const STYLE: Record<ToastType, string> = {
  success: "bg-emerald-950/95 border-emerald-700 text-emerald-100",
  error: "bg-rose-950/95 border-rose-700 text-rose-100",
  info: "bg-[var(--ls-control)]/95 border-[var(--ls-border-control)] text-[var(--ls-text)]",
};

function Icon({ type }: { type: ToastType }) {
  if (type === "success")
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="20 6 9 17 4 12" />
      </svg>
    );
  if (type === "error")
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <line x1="12" y1="8" x2="12" y2="12" />
        <line x1="12" y1="16" x2="12.01" y2="16" />
      </svg>
    );
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="16" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12.01" y2="8" />
    </svg>
  );
}

export function ToastContainer() {
  const { t: labels } = useI18nStore();
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);

  // Keyboard dismissal handler
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && toasts.length > 0) {
      dismiss(toasts[0].id);
    }
  };

  return (
    <div 
      className="fixed top-4 right-4 z-[60] flex flex-col gap-2 pointer-events-none"
      onKeyDown={handleKeyDown}
      tabIndex={toasts.length > 0 ? 0 : undefined}
      role="region"
      aria-label={labels.notificationRegion}
      aria-live="polite"
      aria-atomic="true"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.type === "error" ? "alert" : "status"}
          aria-live={t.type === "error" ? "assertive" : "polite"}
          aria-atomic="true"
          onClick={() => { if (!t.persistent) dismiss(t.id); }}
          onKeyDown={(e) => { if (!t.persistent && (e.key === "Enter" || e.key === " ")) dismiss(t.id); }}
          tabIndex={0}
          className={`pointer-events-auto cursor-pointer flex items-start gap-2 px-3.5 py-2.5 rounded-lg shadow-xl border text-sm max-w-xs animate-[toastIn_.18s_ease-out] motion-reduce:animate-none backdrop-blur-sm ${STYLE[t.type]}`}
        >
          <span className="shrink-0 mt-0.5"><Icon type={t.type} /></span>
          <span className="flex-1 leading-snug break-words whitespace-pre-wrap select-text">{t.message}</span>
          {t.persistent && <button type="button" aria-label={labels.dismissNotification} onClick={() => dismiss(t.id)}>×</button>}
        </div>
      ))}
    </div>
  );
}
