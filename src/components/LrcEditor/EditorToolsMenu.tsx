import { useEffect, useRef, useState } from "react";
import { type Translations } from "../../i18n/translations";
import { isComposingKeyEvent } from "../../utils/keybindings";

// 도구 오버플로우: 찾기/바꾸기 · 시간 이동 · 타임스탬프 스케일 · BPM 스냅.
// 열림 상태와 바깥 클릭 감지는 이 컴포넌트가 자체 소유.
export function EditorToolsMenu({
  t, showFR, showTS, showScale, statsLabel,
  onToggleFR, onToggleTS, onToggleScale, onOpenBpmSnap, onOpenValidation,
}: {
  t: Translations;
  showFR: boolean;
  showTS: boolean;
  showScale: boolean;
  statsLabel?: string;
  onToggleFR: () => void;
  onToggleTS: () => void;
  onToggleScale: () => void;
  onOpenBpmSnap: () => void;
  onOpenValidation?: () => void;
}) {
  const [showTools, setShowTools] = useState(false);
  const toolsRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const runTool = (action: () => void) => {
    triggerRef.current?.focus({ preventScroll: true });
    setShowTools(false);
    action();
  };

  useEffect(() => {
    if (!showTools) return;
    const h = (e: MouseEvent) => {
      if (toolsRef.current && !toolsRef.current.contains(e.target as Node)) setShowTools(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [showTools]);

  useEffect(() => {
    if (!showTools) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || isComposingKeyEvent(event)) return;
      event.preventDefault();
      event.stopPropagation();
      setShowTools(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [showTools]);

  return (
    <div
      className="relative"
      ref={toolsRef}
    >
      <button
        ref={triggerRef}
        onClick={() => setShowTools((v) => !v)}
        aria-label={t.editorTools}
        aria-expanded={showTools}
        title={t.editorTools}
        className={`ls-button ls-editor-toolbar-icon ${`px-3 py-1 text-xs rounded-lg transition-colors ${showTools || showFR || showTS || showScale ? "bg-[var(--ls-control)] text-white" : "text-[var(--ls-text-secondary)] hover:bg-[var(--ls-control)] hover:text-white"}`}`}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M14.7 6.3a5 5 0 0 0-6.9 6.2L3.4 17a2.5 2.5 0 0 0 3.6 3.6l4.5-4.4a5 5 0 0 0 6.2-6.9l-2.8 2.8-2.1-.4-.4-2.1z" /></svg>
      </button>
      {showTools && (
        <div className="absolute right-0 top-full mt-1.5 z-40 w-44 bg-[var(--ls-control)] border border-[var(--ls-border-subtle)] rounded-xl shadow-2xl p-1.5 flex flex-col gap-0.5">
          {statsLabel && onOpenValidation && (
            <button
              onClick={() => runTool(onOpenValidation)}
              className="ls-button text-left text-xs transition-colors"
            >
              {statsLabel}
            </button>
          )}
          <button
            onClick={() => runTool(onToggleFR)}
            className={`ls-button ${`text-left px-2.5 py-1.5 text-xs rounded-lg transition-colors ${showFR ? "bg-[var(--ls-selection)] text-[var(--ls-accent)]" : "hover:bg-[var(--ls-control)] text-[var(--ls-text)]"}`}`}
          >
            {t.findReplace}
          </button>
          <button
            onClick={() => runTool(onToggleTS)}
            className={`ls-button ${`text-left px-2.5 py-1.5 text-xs rounded-lg transition-colors ${showTS ? "bg-[var(--ls-selection)] text-[var(--ls-accent)]" : "hover:bg-[var(--ls-control)] text-[var(--ls-text)]"}`}`}
          >
            {t.timeShift}
          </button>
          <button
            onClick={() => runTool(onToggleScale)}
            className={`ls-button ${`text-left px-2.5 py-1.5 text-xs rounded-lg transition-colors ${showScale ? "bg-[var(--ls-selection)] text-[var(--ls-accent)]" : "hover:bg-[var(--ls-control)] text-[var(--ls-text)]"}`}`}
          >
            {t.tsScale}
          </button>
          <button
            onClick={() => runTool(onOpenBpmSnap)}
            className="ls-button text-left text-xs transition-colors"
          >
            {t.bpmLabel}
          </button>
        </div>
      )}
    </div>
  );
}
