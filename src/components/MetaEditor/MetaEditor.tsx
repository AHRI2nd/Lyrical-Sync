import { useEffect, useId, useRef, useState, lazy, Suspense } from "react";
import { useLrcStore } from "../../stores/useLrcStore";
import { useShallow } from "zustand/react/shallow";
import { useI18nStore } from "../../stores/useI18nStore";
import { serializeLrc } from "../../utils/lrcParser";
import { useModalFocus } from "../../hooks/useModalFocus";
import { useSettingsStore } from "../../stores/useSettingsStore";
// 검색/불러오기·업로드 모달은 버튼 클릭 시에만 필요 → 지연 로드(초기 번들 절감)
const LrcLibModal = lazy(() => import("../LrcLib/LrcLibModal").then((m) => ({ default: m.LrcLibModal })));
const LrcLibPublishModal = lazy(() => import("../LrcLib/LrcLibPublishModal").then((m) => ({ default: m.LrcLibPublishModal })));

export function MetaEditor() {
  // currentTime 등에 리렌더되지 않도록 필요한 필드만 구독
  const { doc, setMetadata, applyOffset, loadFromRawText, documentSession, editRevision } = useLrcStore(
    useShallow((s) => ({
      doc: s.doc, setMetadata: s.setMetadata, applyOffset: s.applyOffset, loadFromRawText: s.loadFromRawText,
      documentSession: s._documentSession, editRevision: s._editRevision,
    }))
  );
  const { t } = useI18nStore();
  const { metadata } = doc;

  const [rawEditorSnapshot, setRawEditorSnapshot] = useState<{
    text: string;
    document: typeof doc;
    documentSession: number;
    editRevision: number;
  } | null>(null);
  const [showLrcLib, setShowLrcLib] = useState(false);
  const [showPublish, setShowPublish] = useState(false);
  const [showSaveOptions, setShowSaveOptions] = useState(false);
  const saveOptions = {
    title: useSettingsStore((s) => s.saveLrcTitle),
    artist: useSettingsStore((s) => s.saveLrcArtist),
    album: useSettingsStore((s) => s.saveLrcAlbum),
    by: useSettingsStore((s) => s.saveLrcBy),
  };
  const setSaveOption = useSettingsStore((s) => s.setLrcMetadataSaveOption);
  const hideMetadataWarning = useSettingsStore((s) => s.hideLrcMetadataWarning);
  const setHideMetadataWarning = useSettingsStore((s) => s.setHideLrcMetadataWarning);

  // 오프셋 입력은 로컬 문자열로 관리해 ""·"-"·음수 입력을 허용 (숫자 0 고정 방지)
  const [offsetStr, setOffsetStr] = useState(String(metadata.offset));
  const offsetDocumentSession = useRef(documentSession);
  useEffect(() => {
    // 외부에서 offset이 바뀌면(파일 로드·오프셋 적용 등) 입력값 동기화
    const sessionChanged = offsetDocumentSession.current !== documentSession;
    offsetDocumentSession.current = documentSession;
    if (sessionChanged || (parseInt(offsetStr, 10) || 0) !== metadata.offset) {
      setOffsetStr(String(metadata.offset));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metadata.offset, documentSession]);

  const offsetChanged = metadata.offset !== 0;

  return (
    <div className="ls-panel ls-meta flex flex-col gap-3 p-4 border border-transparent">
      <div className="ls-meta-heading flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <h2 className="text-base font-semibold text-[var(--ls-text)]">{t.songInfo}</h2>
        <div className="ls-meta-actions flex items-center gap-1 shrink-0">
          <button
            onClick={() => setShowLrcLib(true)}
            title={t.lrclib.button}
            className="ls-button ls-meta-action-label flex items-center text-xs bg-[var(--ls-control)] text-[var(--ls-accent)] transition-colors"
          >
            LRCLIB
          </button>
          <button
            onClick={() => setShowPublish(true)}
            title={t.lrclibPublish.button}
            aria-label={t.lrclibPublish.button}
            className="ls-button ls-button--secondary ls-meta-action-icon hover:text-[var(--ls-accent)] transition-colors"
          >
            <UploadIcon />
          </button>
          <button
            onClick={() => setRawEditorSnapshot({
              text: serializeLrc(doc, true, true),
              document: doc,
              documentSession,
              editRevision,
            })}
            title={t.viewAll}
            aria-label={t.viewAll}
            className="ls-button ls-button--secondary ls-meta-action-icon hover:text-white transition-colors"
          >
            <CodeIcon />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Field label={t.metaTitle.label} placeholder={t.metaTitle.placeholder} value={metadata.title} onChange={(v) => setMetadata({ title: v })} />
        <Field label={t.metaArtist.label} placeholder={t.metaArtist.placeholder} value={metadata.artist} onChange={(v) => setMetadata({ artist: v })} />
        <Field label={t.metaAlbum.label} placeholder={t.metaAlbum.placeholder} value={metadata.album} onChange={(v) => setMetadata({ album: v })} />
        <Field label={t.metaBy.label} placeholder={t.metaBy.placeholder} value={metadata.by} onChange={(v) => setMetadata({ by: v })} />
      </div>

      <div className="relative">
        <button type="button" aria-expanded={showSaveOptions} onClick={() => setShowSaveOptions((value) => !value)} className="ls-button ls-button--secondary w-full text-xs"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M4 3h14l3 3v15H3V3zM7 3v6h10V3M7 21v-8h10v8" /></svg>{t.metaSaveOptions}</button>
        {showSaveOptions && <fieldset className="mt-2 grid grid-cols-2 gap-2 text-xs">
          <legend className="sr-only">{t.metaSaveOptionsLegend}</legend>
          {([ ["title", t.metaTitle.label], ["artist", t.metaArtist.label], ["album", t.metaAlbum.label], ["by", t.metaBy.label] ] as const).map(([field, label]) => (
            <label key={field} className="flex items-center gap-2"><input type="checkbox" checked={saveOptions[field]} onChange={(event) => setSaveOption(field, event.target.checked)} />{label}</label>
          ))}
          <label className="col-span-2 flex items-center gap-2"><input type="checkbox" checked={!hideMetadataWarning} onChange={(event) => setHideMetadataWarning(!event.target.checked)} />{t.metaWarnOmission}</label>
        </fieldset>}
      </div>

      <div className="ls-meta-offset flex items-center gap-1.5 pt-3 border-t border-[var(--ls-border-subtle)]">
        <span className="text-xs text-[var(--ls-text-secondary)] shrink-0">{t.metaOffsetShort}</span>
        <input
          aria-label={t.metaOffsetShort}
          type="text"
          inputMode="numeric"
          value={offsetStr}
          onChange={(e) => {
            const v = e.target.value;
            if (v === "" || v === "-" || /^-?\d+$/.test(v)) {
              setOffsetStr(v);
              const n = parseInt(v, 10);
              setMetadata({ offset: Number.isNaN(n) ? 0 : n });
            }
          }}
          className="ls-field flex-1 min-w-0 text-white text-sm font-mono transition-colors"
        />
        <span className="text-[11px] text-[var(--ls-text-secondary)] shrink-0">ms</span>
        <button
          onClick={applyOffset}
          disabled={!offsetChanged}
          title={t.applyOffsetTooltip}
          className={`ls-button ${`shrink-0 px-2 py-1.5 text-xs rounded-lg border transition-colors ${
            offsetChanged
              ? "border-[var(--ls-accent)] text-[var(--ls-accent)] hover:bg-[var(--ls-selection)]/15"
              : "border-[var(--ls-border-subtle)] text-[var(--ls-text-secondary)] cursor-not-allowed"
          }`}`}
        >
          {t.applyOffset}
        </button>
      </div>

      {rawEditorSnapshot && (
        <RawEditorModal
          sourceHasReservedTagConflict={Boolean(doc.invalidControlTags?.length)}
          key={rawEditorSnapshot.documentSession}
          initialValue={rawEditorSnapshot.text}
          onApply={(raw) => {
            const current = useLrcStore.getState();
            if (
              current._documentSession !== rawEditorSnapshot.documentSession ||
              current._editRevision !== rawEditorSnapshot.editRevision ||
              current.doc !== rawEditorSnapshot.document
            ) return false;
            if (raw === rawEditorSnapshot.text) {
              setRawEditorSnapshot(null);
              return true;
            }
            loadFromRawText(raw);
            setRawEditorSnapshot(null);
            return true;
          }}
          onClose={() => setRawEditorSnapshot(null)}
        />
      )}
      {showLrcLib && (
        <Suspense fallback={null}>
          <LrcLibModal onClose={() => setShowLrcLib(false)} />
        </Suspense>
      )}
      {showPublish && (
        <Suspense fallback={null}>
          <LrcLibPublishModal onClose={() => setShowPublish(false)} />
        </Suspense>
      )}
    </div>
  );
}

function Field({
  label, placeholder, value, onChange,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="ls-label block text-[var(--ls-text-secondary)] mb-1">{label}</label>
      <input
        id={id}
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="ls-field w-full text-white text-sm transition-colors"
      />
    </div>
  );
}

function UploadIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 21V9M8 13l4-4 4 4M5 4h14" />
    </svg>
  );
}

function CodeIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 18l6-6-6-6M8 6l-6 6 6 6" />
    </svg>
  );
}

const RESERVED_CONTROL_TAG = /^\s*\[(x-lyrical-inline-escape|x-lyrical-translations|x-lyrical-line-order|x-lyrical-whitespace):([^\]\r\n]*)\]\s*$/i;

function hasUnsupportedReservedTag(text: string): boolean {
  return text.split(/\r?\n/).some((line) => {
    const match = RESERVED_CONTROL_TAG.exec(line);
    return Boolean(match && match[2].trim() !== "1");
  });
}

function RawEditorModal({
  initialValue,
  sourceHasReservedTagConflict,
  onApply,
  onClose,
}: {
  initialValue: string;
  sourceHasReservedTagConflict: boolean;
  onApply: (raw: string) => boolean;
  onClose: () => void;
}) {
  const { t } = useI18nStore();
  const [value, setValue] = useState(initialValue);
  const [isStale, setIsStale] = useState(false);
  const [resourceLimitReached, setResourceLimitReached] = useState(false);
  const [hasReservedTagConflict, setHasReservedTagConflict] = useState(
    () => sourceHasReservedTagConflict || hasUnsupportedReservedTag(initialValue),
  );
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useModalFocus(dialog, onClose, true, 60);

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="bg-[var(--ls-surface)] border border-[var(--ls-border-subtle)] rounded-xl shadow-2xl flex flex-col w-full max-w-2xl mx-4"
        style={{ height: "70%", maxHeight: "calc(100% - 2rem)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3 border-b border-[var(--ls-border-subtle)] shrink-0">
          <span id={titleId} className="font-semibold text-[var(--ls-text)]">{t.rawEditorTitle}</span>
          <button
            onClick={onClose}
            aria-label={t.close}
            className="ls-button hover:text-white transition-colors text-lg leading-none"
          >
            ✕
          </button>
        </div>

        <textarea
          ref={textareaRef}
          aria-label={t.rawEditorTitle}
          value={value}
          onChange={(e) => {
            const next = e.target.value;
            setValue(next);
            setResourceLimitReached(false);
            setHasReservedTagConflict(hasUnsupportedReservedTag(next));
          }}
          spellCheck={false}
          className="ls-field flex-1 min-h-0 text-sm font-mono resize-none"
        />

        {hasReservedTagConflict && <p role="alert" className="px-5 py-2 text-sm text-amber-300">{t.rawEditorReservedTagConflict}</p>}
        {isStale && <p role="alert" className="px-5 py-2 text-sm text-amber-300">{t.rawEditorStale}</p>}
        {resourceLimitReached && <p role="alert" className="px-5 py-2 text-sm text-amber-300">{t.toast.lyricResourceLimit}</p>}

        <div className="flex justify-end gap-2 px-5 py-3 border-t border-[var(--ls-border-subtle)] shrink-0">
          <button
            onClick={onClose}
            className="ls-button text-sm transition-colors"
          >
            {t.rawEditorCancel}
          </button>
          <button
            onClick={() => {
              if (hasReservedTagConflict) return;
              try {
                if (!onApply(value)) setIsStale(true);
              } catch (error) {
                if (String(error).includes("LYRIC_RESOURCE_LIMIT")) setResourceLimitReached(true);
                else setHasReservedTagConflict(true);
              }
            }}
            disabled={hasReservedTagConflict || resourceLimitReached}
            title={hasReservedTagConflict ? t.rawEditorReservedTagConflict : undefined}
            className="ls-button text-sm bg-[var(--ls-primary)] hover:bg-[var(--ls-selection)] text-white transition-colors ls-button--primary"
          >
            {t.rawEditorApply}
          </button>
        </div>
      </div>
    </div>
  );
}
