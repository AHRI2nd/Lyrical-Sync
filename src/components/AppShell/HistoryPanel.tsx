import { useEffect, useId, useRef, useState } from "react";
import { useLrcStore } from "../../stores/useLrcStore";
import { useShallow } from "zustand/react/shallow";
import { useI18nStore } from "../../stores/useI18nStore";
import { isComposingKeyEvent } from "../../utils/keybindings";
import { ChevronDownIcon } from "./icons";

// Undo/redo 스택(_history/_future)을 하나의 타임라인으로 보여주고 임의 시점으로 점프.
// LangDropdown.tsx와 동일한 바깥 클릭 닫힘 패턴.
export function HistoryPanel() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const historyId = useId();
  const { t } = useI18nStore();
  const language = useI18nStore((s) => s.language);
  const { _history, _future, jumpToHistory } = useLrcStore(
    useShallow((s) => ({
      _history: s._history, _future: s._future, jumpToHistory: s.jumpToHistory,
    }))
  );

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const disabled = _history.length === 0 && _future.length === 0;
  const currentIndex = _history.length;

  // 과거(오래된 순) → 현재(가상 엔트리) → 미래(가까운 순) 하나의 타임라인.
  // jumpToHistory의 index 규약과 정확히 일치: index === currentIndex면 현재.
  const rows: { index: number; label: string; timestamp: number; isCurrent: boolean }[] = [
    ..._history.map((entry, i) => {
      const action = _history[i - 1];
      return {
        index: i,
        label: action ? formatLabel(t, action.label, action.count) : t.historyStart,
        timestamp: action?.timestamp ?? entry.timestamp,
        isCurrent: false,
      };
    }),
    { index: currentIndex, label: t.historyCurrent, timestamp: Date.now(), isCurrent: true },
    ..._future.map((e, i) => ({
      index: currentIndex + 1 + i,
      label: formatLabel(t, e.label, e.count),
      timestamp: e.timestamp,
      isCurrent: false,
    })),
  ];
  // 화면엔 최신순으로 표시
  rows.reverse();

  return (
    <div ref={ref} className="relative" onKeyDown={(event) => {
      if (event.key === "Escape" && open && !isComposingKeyEvent(event.nativeEvent)) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
      <button
        ref={trigger}
        onClick={() => setOpen((v) => !v)}
        disabled={disabled}
        title={t.historyPanelTitle}
        aria-label={t.historyPanelTitle}
        aria-expanded={open}
        aria-controls={historyId}
        className="ls-button w-6 h-8 flex items-center justify-center rounded-lg text-[var(--ls-text-secondary)] hover:bg-[var(--ls-control)] hover:text-white transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
      >
        <ChevronDownIcon />
      </button>
      {open && (
        <div id={historyId} role="group" aria-label={t.historyPanelTitle} className="absolute left-0 top-full mt-1 bg-[var(--ls-control)] border border-[var(--ls-border-subtle)] rounded-lg shadow-xl z-50 overflow-hidden py-1 min-w-[220px] max-h-80 overflow-y-auto">
          <div className="px-3 py-1.5 text-[11px] font-semibold text-[var(--ls-text-secondary)] border-b border-[var(--ls-border-subtle)]">
            {t.historyPanelTitle}
          </div>
          {rows.map((row) => (
            <button
              key={row.index}
              onClick={() => { jumpToHistory(row.index); setOpen(false); }}
              className={`ls-button ${[
                "w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left text-xs transition-colors",
                row.index === currentIndex
                  ? "bg-[var(--ls-primary)]/25 text-[var(--ls-accent)]"
                  : "text-[var(--ls-text-secondary)] hover:bg-[var(--ls-control)] hover:text-white",
              ].join(" ")}`}
            >
              <span className="truncate">{row.label}</span>
              {!row.isCurrent && (
                <span className="text-[10px] text-[var(--ls-text-secondary)] shrink-0 tabular-nums">
                  {new Date(row.timestamp).toLocaleTimeString(language)}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function formatLabel(t: ReturnType<typeof useI18nStore.getState>["t"], label: keyof typeof t.historyLabels, count?: number) {
  const template = t.historyLabels[label];
  return count !== undefined ? template.replace("{count}", String(count)) : template;
}
