import { isComposingKeyEvent } from "../../utils/keybindings";
import { Fragment, useRef, useEffect, useCallback, useState, useMemo, lazy, Suspense } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useLrcStore } from "../../stores/useLrcStore";
import { useShallow } from "zustand/react/shallow";
import { useI18nStore } from "../../stores/useI18nStore";
import { useSettingsStore } from "../../stores/useSettingsStore";
import { useBusyStore } from "../../stores/useBusyStore";
import { useModelDownloadStore } from "../../stores/useModelDownloadStore";
import { useServiceStore } from "../../stores/useServiceStore";
import { formatDisplayTime, parseTimestampInput, validateTimestamps, type SyncUnit } from "../../utils/lrcParser";
import { detectAlignmentLanguage } from "../../utils/detectAlignmentLanguage";
import { audioControls } from "../../utils/audioControls";
import { serviceControls } from "../../utils/serviceControls";
import { deviceControls } from "../../utils/deviceControls";
import { toast } from "../../stores/useToastStore";
import { MODEL_DEFS } from "../../utils/modelDefs";
import { checkModelFiles } from "../../utils/modelInventory";
import { localizeAiSyncError, localizeAiSyncNotice } from "../../utils/aiSyncMessages";
import { listenSafely } from "../../utils/safeListen";
import { setModelsDirOverride } from "../../utils/modelsDirOverride";
import { anyModalOpen } from "../../utils/modalGuard";
import type { LrcLine, LrcSyllable } from "../../types/lrc";
import { CurrentTimeFooter } from "./CurrentTimeFooter";
import { MiniConfirm } from "./MiniConfirm";
import { useModalFocus } from "../../hooks/useModalFocus";
import { FindReplaceBar } from "./FindReplaceBar";
import { TimeShiftBar } from "./TimeShiftBar";
import { ValidationPanel } from "./ValidationPanel";
import { ScaleBar } from "./ScaleBar";
import { LrcLineRow } from "./LrcLineRow";
import { SyncModeToggle } from "./SyncModeToggle";
import { EditorToolsMenu } from "./EditorToolsMenu";
import { BulkActionsBar } from "./BulkActionsBar";
import { useVirtualLineWindow } from "./useVirtualLineWindow";
// 글자 동기화 뷰는 모드 전환 시에만 필요 → 지연 로드
const CharSyncView = lazy(() => import("./CharSyncView").then((m) => ({ default: m.CharSyncView })));
const BpmSnapModal = lazy(() => import("../AudioPlayer/BpmSnapModal").then((m) => ({ default: m.BpmSnapModal })));

const REQUIRED_MODEL_ID = MODEL_DEFS.find((model) => model.required)!.id;

type FindMatch = { id: string; start: number; end: number };

function sameSyllables(left: LrcSyllable[] | undefined, right: LrcSyllable[] | undefined): boolean {
  if (left === right) return true;
  if (!left || !right || left.length !== right.length) return false;
  return left.every((syllable, index) =>
    syllable.text === right[index].text && syllable.time === right[index].time,
  );
}

function isPythonEnvironmentBusy(): boolean {
  return [...useBusyStore.getState().reasons].some((reason) => reason === "python-download" || reason === "python-packages");
}

export function LrcEditor({ onPreview, onOpenShortcuts }: { onPreview: () => void; onOpenShortcuts?: () => void }) {
  // currentTime은 푸터에서만 쓰므로 구독에서 제외 → 재생 중 줄 목록이 매 프레임 리렌더되지 않음
  const {
    doc, activeLineId, documentSession,
    addLine, insertLinesAfter, pasteLinesAfter, updateLine, deleteLine,
    duplicateLine, mergeLineUp, splitLine, moveLine, scaleTimestamps,
    deleteLines, shiftLines, clearTimestamps,
    stampCurrentLine, setActiveLineId,
    aiSyncStatus, aiSyncMessage, aiSyncProgressStatus, aiDraftConfidence,
    runAiSync, cancelAiSync, clearAiDraft,
    replaceInLines, shiftTimeRange,
    audioPath,
    syncMode, syncUnit, setSyncMode, setSyncUnit, clearLineSyllables,
    loopLineId, setLoopLine,
  } = useLrcStore(
    useShallow((s) => ({
      doc: s.doc, activeLineId: s.activeLineId, documentSession: s._documentSession,
      addLine: s.addLine, insertLinesAfter: s.insertLinesAfter, pasteLinesAfter: s.pasteLinesAfter, updateLine: s.updateLine, deleteLine: s.deleteLine,
      duplicateLine: s.duplicateLine, mergeLineUp: s.mergeLineUp, splitLine: s.splitLine, moveLine: s.moveLine, scaleTimestamps: s.scaleTimestamps,
      deleteLines: s.deleteLines, shiftLines: s.shiftLines, clearTimestamps: s.clearTimestamps,
      stampCurrentLine: s.stampCurrentLine, setActiveLineId: s.setActiveLineId,
      aiSyncStatus: s.aiSyncStatus, aiSyncMessage: s.aiSyncMessage, aiSyncProgressStatus: s.aiSyncProgressStatus, aiDraftConfidence: s.aiDraftConfidence,
      runAiSync: s.runAiSync, cancelAiSync: s.cancelAiSync, clearAiDraft: s.clearAiDraft,
      replaceInLines: s.replaceInLines, shiftTimeRange: s.shiftTimeRange,
      audioPath: s.audioPath,
      syncMode: s.syncMode, syncUnit: s.syncUnit, setSyncMode: s.setSyncMode, setSyncUnit: s.setSyncUnit, clearLineSyllables: s.clearLineSyllables,
      loopLineId: s.loopLineId, setLoopLine: s.setLoopLine,
    }))
  );
  const { t } = useI18nStore();
  const { blankLineOffset, modelsDir, spotifyMode, deviceMode, lyricsFontScale, useVocalSeparation, useVad, showSpellCheck, showTranslationLines } = useSettingsStore();
  const serviceLoggedIn = useServiceStore((s) => s.isLoggedIn);
  const requiredModelStatus = useModelDownloadStore((state) => state.models[REQUIRED_MODEL_ID]?.status);
  const pythonEnvironmentBusy = useBusyStore((state) => [...state.reasons].some((reason) => reason === "python-download" || reason === "python-packages"));
  // 실제 Spotify 모드(로그인 + spotifyMode 활성)일 때만 서비스 모드로 간주.
  // 단순 계정 연결만으로 AI 싱크를 막지 않도록 isReady 대신 spotifyMode 기준 사용.
  const isServiceMode = serviceLoggedIn && spotifyMode;
  const serviceActive = isServiceMode;
  const seekControls = serviceActive ? serviceControls : deviceMode ? deviceControls : audioControls;
  // AI 자동 동기화는 로컬 오디오가 있는 파일/YouTube 모드에서만 의미가 있음.
  // Spotify는 로그인 전이어도, 기기 감지는 항상 로컬 오디오가 없으므로 둘 다 차단
  // (로그인 여부로 판단하는 isServiceMode와 달리 spotifyMode 자체로 판단).
  const aiSyncModeUnsupported = spotifyMode || deviceMode;
  const { lines } = doc;

  const inputRefs = useRef<Map<string, HTMLInputElement | HTMLTextAreaElement>>(new Map());
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const rowRefCallbacks = useRef(new Map<string, { line: LrcLine; callback: (el: HTMLDivElement | null) => void }>());
  const pendingFocusId = useRef<string | null>(null);
  const pendingTabFocus = useRef<{ id: string; direction: 1 | -1 } | null>(null);
  const pendingFindSelection = useRef<FindMatch | null>(null);
  const [focusedLineId, setFocusedLineId] = useState<string | null>(null);

  const [pythonReady, setPythonReady] = useState(false);
  const [missingModels, setMissingModels] = useState<string[]>([]);
  const [modelInventoryError, setModelInventoryError] = useState(false);
  const [modelInventoryRetrying, setModelInventoryRetrying] = useState(false);
  const aiRequirementsRequest = useRef(0);
  const aiRequirementsMounted = useRef(true);

  useEffect(() => {
    aiRequirementsMounted.current = true;
    return () => {
      aiRequirementsMounted.current = false;
      aiRequirementsRequest.current += 1;
    };
  }, []);

  // Find/Replace state
  const [showFR, setShowFR] = useState(false);

  // Time Shift state
  const [showTS, setShowTS] = useState(false);
  const [showScale, setShowScale] = useState(false);
  const findReturnFocus = useRef<{ element: HTMLElement; start: number | null; end: number | null } | null>(null);
  const toolReturnFocus = useRef<{ shift: HTMLElement | null; scale: HTMLElement | null }>({ shift: null, scale: null });
  const [showBpmSnap, setShowBpmSnap] = useState(false);
  const [showValidation, setShowValidation] = useState(false);
  // 줄 다중선택(일괄 작업)
  const editorRef = useRef<HTMLDivElement>(null);
  const [selection, setSelection] = useState<{ session: number; ids: Set<string> }>({ session: documentSession, ids: new Set() });
  const selectedIds = selection.session === documentSession ? selection.ids : new Set<string>();
  const changeSelection = (update: (ids: Set<string>) => Set<string>) => {
    const session = useLrcStore.getState()._documentSession;
    setSelection((previous) => ({ session, ids: update(previous.session === session ? previous.ids : new Set()) }));
  };
  // 렌더에 직접 반영되지 않는(shift-클릭 범위 선택 계산에만 쓰이는) 값이라 ref로 보관 —
  // handleRowClick을 useCallback으로 안정화할 때 상태로 두면 의존성이 돼 참조가 계속 바뀜
  const selAnchorRef = useRef<string | null>(null);
  const selAnchorSessionRef = useRef<number | null>(documentSession);

  const [findText, setFindText] = useState("");
  const [replaceText, setReplaceText] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [matchPos, setMatchPos] = useState(0);
  const findInputRef = useRef<HTMLInputElement>(null);

  // 타임스탬프 인라인 편집 상태 (좌클릭 시 직접 시간 입력)
  const [editingTsId, setEditingTsId] = useState<string | null>(null);
  const [editTsValue, setEditTsValue] = useState("");

  // Esc 취소 시 input 언마운트로 onBlur가 commit을 유발하지 않도록 가드
  const tsEditCancel = useRef(false);
  const tsEditSession = useRef<{ session: number; lineId: string; timestamp: number | null } | null>(null);

  // 글자 동기화된 줄의 텍스트 수정 경고 / 단위 변경 경고
  const [pendingTextEdit, setPendingTextEdit] = useState<{
    id: string; text: string; session: number; baseText: string; baseSyllables: LrcSyllable[] | undefined; preserveFocus: boolean;
  } | null>(null);
  const [pendingGlyphMutation, setPendingGlyphMutation] = useState<{
    session: number;
    revision: number;
    sources: Pick<LrcLine, "id" | "text" | "timestamp" | "syllables" | "translation">[];
    requireAdjacentSources: boolean;
    apply: () => void;
  } | null>(null);
  const [pendingTranslationSplit, setPendingTranslationSplit] = useState<{
    id: string;
    caretPos: number;
    session: number;
    text: string;
    translation: string;
    syllables: LrcSyllable[] | undefined;
    first: string;
    second: string;
  } | null>(null);
  const translationSplitDialog = useRef<HTMLDivElement>(null);
  useModalFocus(translationSplitDialog, () => setPendingTranslationSplit(null), !!pendingTranslationSplit, 90);
  const [pendingTranslationPaste, setPendingTranslationPaste] = useState<{
    id: string; session: number; revision: number; text: string; timestamp: number | null;
    translation: string | undefined; syllables: LrcSyllable[] | undefined;
    firstText: string; restTexts: string[]; translations: string[];
  } | null>(null);
  const translationPasteDialog = useRef<HTMLDivElement>(null);
  useModalFocus(translationPasteDialog, () => setPendingTranslationPaste(null), !!pendingTranslationPaste, 91);
  const [pendingUnit, setPendingUnit] = useState<{
    unit: SyncUnit; session: number; lineId: string; baseSyllables: LrcSyllable[];
  } | null>(null);
  const [pendingAiSync, setPendingAiSync] = useState<{
    session: number; audioSelection: number; syncMode: string; doc: typeof doc;
  } | null>(null);
  useEffect(() => {
    setSelection({ session: documentSession, ids: new Set() });
    selAnchorRef.current = null;
    selAnchorSessionRef.current = documentSession;
    tsEditSession.current = null;
    setEditingTsId(null);
    setEditTsValue("");
    setPendingTextEdit(null);
    setPendingGlyphMutation(null);
    setPendingUnit(null);
    setPendingAiSync(null);
    setPendingTranslationSplit(null);
    setPendingTranslationPaste(null);
  }, [documentSession]);

  // Reset _lastEditKey when editor loses focus to start new undo group
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const onBlur = () => {
      useLrcStore.setState({ _lastEditKey: null });
    };
    editor.addEventListener("focusout", onBlur);
    return () => editor.removeEventListener("focusout", onBlur);
  }, []);
  const applyTranslationPaste = () => {
    const pending = pendingTranslationPaste;
    if (!pending) return;
    const current = useLrcStore.getState();
    const line = current.doc.lines.find((item) => item.id === pending.id);
    if (current._documentSession === pending.session && current._editRevision === pending.revision &&
        line?.text === pending.text && line.timestamp === pending.timestamp && line.translation === pending.translation &&
        sameSyllables(line.syllables, pending.syllables)) {
      const newId = pasteLinesAfter(pending.id, pending.firstText, pending.restTexts, pending.translations);
      setActiveLineId(newId);
      pendingFocusId.current = newId;
    }
    setPendingTranslationPaste(null);
  };

  const applyTranslationSplit = () => {
    const pending = pendingTranslationSplit;
    if (!pending) return;
    const current = useLrcStore.getState();
    const line = current.doc.lines.find(item => item.id === pending.id);
    if (current._documentSession === pending.session && line?.text === pending.text &&
        line.translation === pending.translation && sameSyllables(line.syllables, pending.syllables)) {
      const newId = splitLine(pending.id, pending.caretPos, { first: pending.first, second: pending.second });
      setActiveLineId(newId);
      pendingFocusId.current = newId;
    }
    setPendingTranslationSplit(null);
  };
  // 드래그 재정렬 상태
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dropGapIdx, setDropGapIdx] = useState<number | null>(null);
  const reorderRef = useRef<{ lineId: string; pointerId: number; startX: number; startY: number; active: boolean; gap: number | null } | null>(null);
  const virtualLines = useVirtualLineWindow(
    lines,
    `${documentSession}:${showTranslationLines}:${lyricsFontScale}`,
    [activeLineId, focusedLineId],
    dragIdx,
  );

  const scrollToLine = (id: string, align: "nearest" | "center" | "start" = "nearest") => {
    const index = virtualLines.lineIndices.get(id);
    if (index !== undefined) virtualLines.scrollToIndex(index, align);
  };

  const clearReorder = () => {
    reorderRef.current = null;
    setDragIdx(null);
    setDropGapIdx(null);
  };

  useEffect(() => { clearReorder(); }, [documentSession, syncMode]);
  useEffect(() => {
    const cancelReorder = () => {
      reorderRef.current = null;
      setDragIdx(null);
      setDropGapIdx(null);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isComposingKeyEvent(event) && reorderRef.current) cancelReorder();
    };
    window.addEventListener("blur", cancelReorder);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("blur", cancelReorder);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const gapAtPoint = (x: number, y: number, list: HTMLDivElement): number | null => {
    const hit = document.elementFromPoint(x, y);
    if (!hit || !list.contains(hit)) return null;
    const rows = list.querySelectorAll<HTMLElement>("[data-line-id]");
    for (let index = 0; index < rows.length; index++) {
      const rect = rows[index].getBoundingClientRect();
      const lineIndex = Number(rows[index].dataset.lineIndex);
      if (!Number.isInteger(lineIndex)) continue;
      if (y < rect.top + rect.height / 2) return lineIndex;
    }
    const lastIndex = Number(rows[rows.length - 1]?.dataset.lineIndex);
    return Number.isInteger(lastIndex) ? lastIndex + 1 : null;
  };

  const handleVirtualTab = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!virtualLines.isVirtualized || event.key !== "Tab" || isComposingKeyEvent(event.nativeEvent)) return;
    const active = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>(
      "button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex='-1'])",
    ) : null;
    const row = active?.closest<HTMLElement>("[data-line-index]");
    if (!active || !row) return;
    const controls = Array.from(row.querySelectorAll<HTMLElement>(
      "button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex='-1'])",
    ));
    const activePosition = controls.indexOf(active);
    const direction = event.shiftKey ? -1 : 1;
    const atRowBoundary = direction > 0
      ? activePosition === controls.length - 1
      : activePosition === 0;
    if (!atRowBoundary) return;
    const rowIndex = Number(row.dataset.lineIndex);
    const nextIndex = rowIndex + direction;
    if (!Number.isInteger(rowIndex) || nextIndex < 0 || nextIndex >= lines.length) return;
    const nextLine = lines[nextIndex];
    if (rowRefs.current.has(nextLine.id)) return;

    event.preventDefault();
    pendingTabFocus.current = { id: nextLine.id, direction };
    setActiveLineId(nextLine.id);
    scrollToLine(nextLine.id);
  };

  const handleReorderMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = reorderRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (!drag.active) {
      const distance = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
      if (distance < 5) return;
      drag.active = true;
      const sourceIndex = useLrcStore.getState().doc.lines.findIndex((line) => line.id === drag.lineId);
      if (sourceIndex < 0) { clearReorder(); return; }
      setDragIdx(sourceIndex);
    }
    const nextGap = gapAtPoint(e.clientX, e.clientY, e.currentTarget);
    drag.gap = nextGap;
    setDropGapIdx((previous) => previous === nextGap ? previous : nextGap);
  };

  const handleReorderUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = reorderRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (drag.active && drag.gap !== null && e.currentTarget.contains(document.elementFromPoint(e.clientX, e.clientY))) {
      const currentLines = useLrcStore.getState().doc.lines;
      const from = currentLines.findIndex((line) => line.id === drag.lineId);
      if (from >= 0) {
        const to = drag.gap > from ? drag.gap - 1 : drag.gap;
        if (to !== from) moveLine(from, to);
      }
    }
    clearReorder();
  };

  const charMode = syncMode === "char";

  // 텍스트 입력: 글자 타이밍이 있는 줄이면 경고 후 재토큰화 동의 받기
  const handleTextChange = (id: string, value: string) => {
    const ln = useLrcStore.getState().doc.lines.find((l) => l.id === id);
    if (!ln || ln.text === value) return;
    const preserveFocus = /[\r\n]/.test(ln.text) && !/[\r\n]/.test(value);
    if (ln.syllables?.some((s) => s.time !== null)) {
      const current = useLrcStore.getState();
      setPendingTextEdit({
        id,
        text: value,
        session: current._documentSession,
        baseText: ln.text,
        baseSyllables: ln.syllables?.map((syllable) => ({ ...syllable })),
        preserveFocus,
      });
      return;
    }
    if (preserveFocus) pendingFocusId.current = id;
    updateLine(id, { text: value });
  };
  const confirmTextEdit = () => {
    if (pendingTextEdit) {
      const current = useLrcStore.getState();
      const line = current.doc.lines.find((item) => item.id === pendingTextEdit.id);
      const syllablesMatch = JSON.stringify(line?.syllables) === JSON.stringify(pendingTextEdit.baseSyllables);
      if (current._documentSession === pendingTextEdit.session && line?.text === pendingTextEdit.baseText && syllablesMatch) {
        if (pendingTextEdit.preserveFocus) pendingFocusId.current = pendingTextEdit.id;
        updateLine(pendingTextEdit.id, { text: pendingTextEdit.text, syllables: undefined });
      }
    }
    setPendingTextEdit(null);
  };

  const requestGlyphMutation = (sources: LrcLine[], apply: () => void, requireAdjacentSources = false) => {
    if (!sources.some((line) => line.syllables?.some((syllable) => syllable.time !== null))) {
      apply();
      return;
    }
    const current = useLrcStore.getState();
    setPendingGlyphMutation({
      session: current._documentSession,
      revision: current._editRevision,
      sources: sources.map(({ id, text, timestamp, syllables, translation }) => ({
        id, text, timestamp, translation, syllables: syllables?.map((syllable) => ({ ...syllable })),
      })),
      requireAdjacentSources,
      apply,
    });
  };

  const confirmGlyphMutation = () => {
    if (pendingGlyphMutation) {
      const current = useLrcStore.getState();
      const sourcesMatch = pendingGlyphMutation.sources.every((source) => {
        const line = current.doc.lines.find((item) => item.id === source.id);
        return line?.text === source.text && line.timestamp === source.timestamp && line.translation === source.translation &&
          JSON.stringify(line?.syllables) === JSON.stringify(source.syllables);
      });
      const sourcesStayAdjacent = !pendingGlyphMutation.requireAdjacentSources || (
        pendingGlyphMutation.sources.length === 2 &&
        current.doc.lines.findIndex((line) => line.id === pendingGlyphMutation.sources[1].id) ===
          current.doc.lines.findIndex((line) => line.id === pendingGlyphMutation.sources[0].id) + 1
      );
      if (current._documentSession === pendingGlyphMutation.session && current._editRevision === pendingGlyphMutation.revision && sourcesMatch && sourcesStayAdjacent) pendingGlyphMutation.apply();
    }
    setPendingGlyphMutation(null);
  };

  // 단위 변경: 활성 줄에 글자 타이밍이 있으면 경고 후 해당 줄 초기화
  const handleUnitChange = (u: SyncUnit) => {
    if (u === syncUnit) return;
    const active = lines.find((l) => l.id === activeLineId);
    if (active?.syllables?.some((s) => s.time !== null)) {
      const current = useLrcStore.getState();
      setPendingUnit({
        unit: u,
        session: current._documentSession,
        lineId: active.id,
        baseSyllables: active.syllables?.map((syllable) => ({ ...syllable })) ?? [],
      });
      return;
    }
    setSyncUnit(u);
  };
  const confirmUnitChange = () => {
    if (pendingUnit) {
      const current = useLrcStore.getState();
      const active = current.doc.lines.find((line) => line.id === pendingUnit.lineId);
      const syllablesMatch = JSON.stringify(active?.syllables) === JSON.stringify(pendingUnit.baseSyllables);
      if (current._documentSession === pendingUnit.session && current.syncUnit !== pendingUnit.unit &&
        current.activeLineId === pendingUnit.lineId && syllablesMatch) {
        if (active) clearLineSyllables(active.id);
        setSyncUnit(pendingUnit.unit);
      }
    }
    setPendingUnit(null);
  };

  const startTsEdit = (id: string, timestamp: number | null) => {
    tsEditCancel.current = false;
    const store = useLrcStore.getState();
    tsEditSession.current = { session: store._documentSession, lineId: id, timestamp };
    setActiveLineId(id);
    setEditTsValue(timestamp !== null ? formatDisplayTime(timestamp) : "");
    setEditingTsId(id);
  };
  const commitTsEdit = (id: string) => {
    if (tsEditCancel.current) { tsEditCancel.current = false; return; }
    const store = useLrcStore.getState();
    const edit = tsEditSession.current;
    const line = store.doc.lines.find((item) => item.id === id);
    if (!edit || edit.lineId !== id || store._documentSession !== edit.session || !line || line.timestamp !== edit.timestamp) {
      tsEditSession.current = null;
      setEditingTsId(null);
      return;
    }
    const parsed = parseTimestampInput(editTsValue.trim());
    const current = line.timestamp;
    if (editTsValue.trim() && parsed === null) {
      toast.error(useI18nStore.getState().t.timestampInputInvalid);
      tsEditSession.current = null;
      setEditingTsId(null);
      return;
    }
    if (parsed !== null && current !== undefined && parsed !== current && (current == null || editTsValue.trim() !== formatDisplayTime(current))) {
      updateLine(id, { timestamp: parsed });
    }
    tsEditSession.current = null;
    setEditingTsId(null);
  };
  const cancelTsEdit = () => {
    tsEditCancel.current = true;
    setEditingTsId(null);
  };

  const checkAiRequirements = useCallback(async () => {
    const requestId = ++aiRequirementsRequest.current;
    if (isPythonEnvironmentBusy()) return;
    const requestedModelsDir = modelsDir;
    const isCurrent = () => aiRequirementsMounted.current
      && requestId === aiRequirementsRequest.current
      && !isPythonEnvironmentBusy()
      && useSettingsStore.getState().modelsDir === requestedModelsDir;
    // 앱 재시작 뒤에도 설정 화면을 열기 전에 커스텀 모델 경로를 Rust 상태에 반영한다.
    await setModelsDirOverride(modelsDir || null).catch(() => {});
    if (!isCurrent()) return;
    try {
      const v = await invoke<{ packagesReady: boolean }>("get_python_env_info");
      if (!isCurrent()) return;
      setPythonReady(v.packagesReady);
    } catch {
      if (!isCurrent()) return;
      setPythonReady(false);
    }
    let expectedRoot: string;
    try {
      expectedRoot = await invoke<string>("get_models_dir");
      if (!isCurrent()) return;
    } catch {
      if (!isCurrent()) return;
      setMissingModels([]);
      setModelInventoryError(true);
      return;
    }
    const missing: string[] = [];
    let inventoryFailed = false;
    for (const model of MODEL_DEFS.filter((m) => m.required)) {
      try {
        const results = await checkModelFiles(expectedRoot, model.id);
        if (!isCurrent()) return;
        if (!results.every(Boolean)) missing.push(model.name);
      } catch {
        if (!isCurrent()) return;
        inventoryFailed = true;
      }
    }
    if (isCurrent()) {
      setMissingModels(inventoryFailed ? [] : missing);
      setModelInventoryError(inventoryFailed);
    }
  }, [modelsDir]);

  const retryModelInventory = async () => {
    setModelInventoryRetrying(true);
    try {
      await checkAiRequirements();
    } finally {
      if (aiRequirementsMounted.current) setModelInventoryRetrying(false);
    }
  };

  useEffect(() => {
    if (pythonEnvironmentBusy) {
      aiRequirementsRequest.current += 1;
      return;
    }
    checkAiRequirements();
  }, [checkAiRequirements, pythonEnvironmentBusy]);

  useEffect(() => {
    let active = true;
    const register = async (event: string) => {
      return listen<{ done: boolean }>(event, (e) => {
        if (active && e.payload.done) checkAiRequirements();
      });
    };
    const stopModel = listenSafely(() => register("model-download-progress"));
    const stopPip = listenSafely(() => register("pip-install-progress"));
    return () => { active = false; stopModel(); stopPip(); };
  }, [checkAiRequirements]);

  useEffect(() => {
    if (requiredModelStatus === "installed") checkAiRequirements();
  }, [checkAiRequirements, requiredModelStatus]);

  const canRunAi =
    pythonReady && !pythonEnvironmentBusy && !modelInventoryError && missingModels.length === 0;

  useEffect(() => {
    if (!activeLineId) return;
    scrollToLine(activeLineId);
  }, [activeLineId]);

  useEffect(() => {
    const pendingId = pendingFocusId.current;
    if (pendingId) {
      const input = inputRefs.current.get(pendingId);
      if (input) {
        input.focus();
        pendingFocusId.current = null;
      } else if (virtualLines.lineIndices.has(pendingId)) {
        scrollToLine(pendingId);
      } else {
        pendingFocusId.current = null;
      }
    }
    const tabTarget = pendingTabFocus.current;
    if (tabTarget) {
      const row = rowRefs.current.get(tabTarget.id);
      const controls = row ? Array.from(row.querySelectorAll<HTMLElement>(
        "button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex='-1'])",
      )) : [];
      const target = tabTarget.direction > 0 ? controls[0] : controls[controls.length - 1];
      if (target) {
        target.focus();
        pendingTabFocus.current = null;
      }
    }
  });

  const setInputRef = useCallback((id: string) => (el: HTMLInputElement | HTMLTextAreaElement | null) => {
    if (el) inputRefs.current.set(id, el);
    else inputRefs.current.delete(id);
  }, []);

  const setRowRef = useCallback((line: LrcLine) => {
    const previous = rowRefCallbacks.current.get(line.id);
    if (previous?.line === line) return previous.callback;
    const callback = (el: HTMLDivElement | null) => {
      if (el) rowRefs.current.set(line.id, el);
      else rowRefs.current.delete(line.id);
      virtualLines.registerRow(line, el);
      if (!el && rowRefCallbacks.current.get(line.id)?.callback === callback) rowRefCallbacks.current.delete(line.id);
    };
    rowRefCallbacks.current.set(line.id, { line, callback });
    return callback;
  }, [virtualLines.registerRow]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>, id: string) => {
    if (isComposingKeyEvent(e.nativeEvent)) return;
    if (e.key === "Enter" && e.shiftKey) {
      // Shift+Enter = 커서 위치에서 줄 분할
      e.preventDefault();
      const caret = e.currentTarget.selectionStart ?? e.currentTarget.value.length;
      const current = useLrcStore.getState();
      const line = current.doc.lines.find((item) => item.id === id);
      if (line?.translation !== undefined) {
        const requestSplit = () => setPendingTranslationSplit({
          id,
          caretPos: caret,
          session: current._documentSession,
          text: line.text,
          translation: line.translation!,
          syllables: line.syllables?.map((syllable) => ({ ...syllable })),
          first: line.translation!,
          second: "",
        });
        if (line.syllables?.some((syllable) => syllable.time !== null)) requestGlyphMutation([line], requestSplit);
        else requestSplit();
        return;
      }
      if (line?.syllables?.some((syllable) => syllable.time !== null)) {
        requestGlyphMutation([line], () => {
          const newId = splitLine(id, caret);
          setActiveLineId(newId);
          pendingFocusId.current = newId;
        });
        return;
      }
      const newId = splitLine(id, caret);
      setActiveLineId(newId);
      pendingFocusId.current = newId;
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const newId = insertLinesAfter(id, [""]);
      setActiveLineId(newId);
      pendingFocusId.current = newId;
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>, id: string, currentText: string) => {
    const pasted = e.clipboardData.getData("text");
    if (!pasted.includes("\n")) return;

    e.preventDefault();
    const input = e.currentTarget;
    const selStart = input.selectionStart ?? currentText.length;
    const selEnd = input.selectionEnd ?? currentText.length;
    const before = currentText.slice(0, selStart);
    const after = currentText.slice(selEnd);
    const pasteLines = pasted.split(/\r?\n/);

    const restTexts = pasteLines.slice(1);
    restTexts[restTexts.length - 1] += after;
    const firstText = before + pasteLines[0];
    const source = useLrcStore.getState().doc.lines.find((line) => line.id === id);
    if (!source) return;
    const apply = () => {
      const current = useLrcStore.getState();
      if (source.translation !== undefined) {
        setPendingTranslationPaste({
          id, session: current._documentSession, revision: current._editRevision,
          text: source.text, timestamp: source.timestamp, translation: source.translation,
          syllables: source.syllables?.map((syllable) => ({ ...syllable })),
          firstText, restTexts,
          translations: [source.translation, ...restTexts.map(() => "")],
        });
        return;
      }
      const newId = pasteLinesAfter(id, firstText, restTexts);
      setActiveLineId(newId);
      pendingFocusId.current = newId;
    };
    requestGlyphMutation([source], apply);
  };

  // 타임스탬프 검증 경고
  const warnings = useMemo(() => validateTimestamps(lines), [lines]);

  // 완성도 통계: 텍스트 있는 줄 중 타임스탬프가 찍힌 비율
  const stats = useMemo(() => {
    const nonEmpty = lines.filter((l) => l.text.trim() !== "");
    const stamped = nonEmpty.filter((l) => l.timestamp !== null).length;
    return { total: nonEmpty.length, stamped, pct: nonEmpty.length ? Math.round((stamped / nonEmpty.length) * 100) : 0 };
  }, [lines]);

  // 이슈 목록: 경고(중복/순서) + 미입력(텍스트 있는데 타임스탬프 없음)
  type Issue = { id: string; lineNo: number; text: string; type: "duplicate" | "outOfOrder" | "unstamped" };
  const issues = useMemo(() => {
    const out: Issue[] = [];
    lines.forEach((l, i) => {
      const w = warnings.get(l.id);
      if (w) out.push({ id: l.id, lineNo: i + 1, text: l.text, type: w });
      else if (l.text.trim() !== "" && l.timestamp === null) out.push({ id: l.id, lineNo: i + 1, text: l.text, type: "unstamped" });
    });
    return out;
  }, [lines, warnings]);

  const jumpToLine = (id: string) => {
    setActiveLineId(id);
    scrollToLine(id, "center");
    setShowValidation(false);
  };

  // 줄 클릭: Shift=범위 선택, Ctrl/⌘=토글, 일반=단일 선택+시크(기존 동작).
  // LrcLineRow가 React.memo로 감싸여 있어 안 건드린 줄은 오래 리렌더되지 않을 수 있으므로,
  // 이 핸들러는 useCallback으로 참조를 고정하고 매 렌더 바뀌는 값(lines/selAnchor/matches)은
  // ref나 getState()로 그때그때 최신값을 읽는다 — 그래야 오래된 줄에 붙은 낡은 클로저를
  // 클릭해도 항상 최신 선택/검색 상태를 참조한다.
  const handleRowClick = useCallback((e: React.MouseEvent, id: string, idx: number) => {
    const currentLines = useLrcStore.getState().doc.lines;
    const currentSession = useLrcStore.getState()._documentSession;
    if (e.shiftKey && selAnchorRef.current && selAnchorSessionRef.current === currentSession) {
      const aIdx = currentLines.findIndex((l) => l.id === selAnchorRef.current);
      if (aIdx >= 0) {
        const [lo, hi] = aIdx <= idx ? [aIdx, idx] : [idx, aIdx];
        changeSelection(() => new Set(currentLines.slice(lo, hi + 1).map((l) => l.id)));
      }
      setActiveLineId(id);
      return;
    }
    if (e.metaKey || e.ctrlKey) {
      changeSelection((prev) => {
        const n = new Set(prev);
        if (n.has(id)) n.delete(id); else n.add(id);
        return n;
      });
      selAnchorRef.current = id;
      selAnchorSessionRef.current = currentSession;
      setActiveLineId(id);
      return;
    }
    // 일반 클릭: 다중선택 해제 + 기존 동작(활성/시크/찾기)
    changeSelection((prev) => (prev.size > 0 ? new Set() : prev));
    selAnchorRef.current = id;
    selAnchorSessionRef.current = currentSession;
    setActiveLineId(id);
    const ln = currentLines.find((l) => l.id === id);
    if (ln && ln.timestamp !== null) {
      const store = useLrcStore.getState();
      if (store.loopLineId && store.loopLineId !== ln.id) store.setLoopLine(null);
      seekControls.seekTo(ln.timestamp);
    }
    if (showFR) {
      const mi = matchesRef.current.findIndex((match) => match.id === id);
      if (mi !== -1) setMatchPos(mi);
    }
  }, [showFR, seekControls, setActiveLineId]);

  // Find counts and navigates individual non-overlapping text occurrences in document order.
  const matches = useMemo<FindMatch[]>(() => {
    if (!findText) return [];
    const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(escaped, caseSensitive ? "g" : "gi");
    return lines.flatMap((line) => Array.from(line.text.matchAll(re), (match) => ({
      id: line.id,
      start: match.index!,
      end: match.index! + match[0].length,
    })));
  }, [lines, findText, caseSensitive]);
  const matchedLineIds = useMemo(() => new Set(matches.map((match) => match.id)), [matches]);
  // Keep occurrence data out of handleRowClick's dependencies so a keystroke does not
  // recreate that callback and rerender every memoized row.
  const matchesRef = useRef<FindMatch[]>(matches);
  const previousMatchesRef = useRef<FindMatch[]>(matches);
  const pendingReplaceNextMatchRef = useRef<{ id: string; start: number } | null>(null);
  useEffect(() => { matchesRef.current = matches; }, [matches]);

  // Preserve the next original occurrence when replacing text changes the result list.
  useEffect(() => {
    const previous = previousMatchesRef.current;
    previousMatchesRef.current = matches;
    if (pendingReplaceNextMatchRef.current && previous !== matches) {
      const nextMatch = pendingReplaceNextMatchRef.current;
      pendingReplaceNextMatchRef.current = null;
      const nextIndex = matches.findIndex((match) => match.id === nextMatch.id && match.start === nextMatch.start);
      setMatchPos(nextIndex >= 0 ? nextIndex : 0);
      return;
    }
    if (matches.length === 0) { setMatchPos(0); return; }
    setMatchPos((p) => Math.min(p, matches.length - 1));
  }, [matches]);

  // Scroll to the current occurrence and select its exact text without stealing Find focus.
  useEffect(() => {
    if (!showFR || !findText || matches.length === 0) return;
    const match = matches[matchPos];
    if (!match) return;
    setActiveLineId(match.id);
    const input = inputRefs.current.get(match.id);
    if (input) {
      pendingFindSelection.current = null;
      scrollToLine(match.id);
      input.setSelectionRange(match.start, match.end);
      return;
    }
    pendingFindSelection.current = match;
    scrollToLine(match.id);
  }, [matchPos, matches, findText, showFR]);

  useEffect(() => {
    const pending = pendingFindSelection.current;
    if (!pending) return;
    const input = inputRefs.current.get(pending.id);
    if (!input) return;
    input.setSelectionRange(pending.start, pending.end);
    pendingFindSelection.current = null;
  }, [virtualLines.indices]);

  // Ctrl/Cmd+F 열기
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.code === "KeyF" && !anyModalOpen()) {
        e.preventDefault();
        if (!showFR) {
          const element = document.activeElement;
          if (element instanceof HTMLElement) findReturnFocus.current = {
            element, start: element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement ? element.selectionStart : null,
            end: element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement ? element.selectionEnd : null,
          };
        }
        setShowFR(true);
        setTimeout(() => findInputRef.current?.focus(), 0);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [showFR]);

  const handleAddLine = useCallback(() => {
    addLine();
    const allLines = useLrcStore.getState().doc.lines;
    const lastId = allLines[allLines.length - 1]?.id;
    if (lastId) {
      setActiveLineId(lastId);
      pendingFocusId.current = lastId;
    }
  }, [addLine, setActiveLineId]);

  const handleFRClose = useCallback(() => {
    pendingReplaceNextMatchRef.current = null;
    setShowFR(false);
    setMatchPos(0);
    const target = findReturnFocus.current;
    findReturnFocus.current = null;
    if (target?.element.isConnected) {
      target.element.focus({ preventScroll: true });
      if ((target.element instanceof HTMLInputElement || target.element instanceof HTMLTextAreaElement) && target.start !== null && target.end !== null) {
        target.element.setSelectionRange(target.start, target.end);
      }
    }
  }, []);

  const closeTimeTool = (tool: "shift" | "scale") => {
    if (tool === "shift") setShowTS(false); else setShowScale(false);
    const target = toolReturnFocus.current[tool];
    if (target?.isConnected) target.focus({ preventScroll: true });
  };

  const handleFRPrev = useCallback(() => {
    setMatchPos((p) => (p > 0 ? p - 1 : matches.length - 1));
  }, [matches.length]);

  const handleFRNext = useCallback(() => {
    setMatchPos((p) => (p < matches.length - 1 ? p + 1 : 0));
  }, [matches.length]);

  const handleReplace = useCallback(() => {
    const currentMatch = matches[matchPos];
    if (!currentMatch || !findText) return;
    const line = lines.find((l) => l.id === currentMatch.id);
    if (!line) return;
    const newText = line.text.slice(0, currentMatch.start) + replaceText + line.text.slice(currentMatch.end);
    const nextMatch = matches[(matchPos + 1) % matches.length];
    if (newText !== line.text) {
      const delta = replaceText.length - (currentMatch.end - currentMatch.start);
      pendingReplaceNextMatchRef.current = {
        id: nextMatch.id,
        start: nextMatch.id === currentMatch.id && nextMatch.start > currentMatch.start
          ? nextMatch.start + delta
          : nextMatch.start,
      };
      handleTextChange(currentMatch.id, newText);
    } else {
      setMatchPos((matchPos + 1) % matches.length);
    }
  }, [matches, matchPos, findText, replaceText, lines, handleTextChange]);

  const handleReplaceAll = useCallback(() => {
    if (!findText) return;
    const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(escaped, caseSensitive ? "g" : "gi");
    const affected = useLrcStore.getState().doc.lines.filter((line) => line.text.replace(re, () => replaceText) !== line.text);
    if (!affected.length) return;
    requestGlyphMutation(affected, () => replaceInLines(findText, replaceText, caseSensitive));
    setMatchPos(0);
  }, [findText, replaceText, caseSensitive, replaceInLines, requestGlyphMutation]);

  const handleShiftApply = useCallback((fromIdx: number, toIdx: number, delta: number) => {
    shiftTimeRange(fromIdx, toIdx, delta);
    closeTimeTool("shift");
  }, [shiftTimeRange]);

  const runAiSyncNow = () => {
    const language = detectAlignmentLanguage(useLrcStore.getState().doc.lines.map((line) => line.text).join("\n"));
    runAiSync(language, blankLineOffset, useVocalSeparation, useVad);
  };
  const handleAiSync = () => {
    // AI 정렬은 줄 단위 재정렬 → 기존 글자/단어 동기화가 삭제됨. 있으면 먼저 확인.
    const hasGlyph = lines.some((l) => l.syllables?.some((s) => s.time !== null));
    if (hasGlyph) {
      const current = useLrcStore.getState();
      setPendingAiSync({
        session: current._documentSession,
        audioSelection: current._audioSelection,
        syncMode: current.syncMode,
        doc: current.doc,
      });
      return;
    }
    runAiSyncNow();
  };
  const confirmAiSync = () => {
    const pending = pendingAiSync;
    setPendingAiSync(null);
    if (!pending) return;
    const current = useLrcStore.getState();
    if (current._documentSession !== pending.session || current._audioSelection !== pending.audioSelection ||
      current.syncMode !== pending.syncMode || current.doc !== pending.doc) return;
    runAiSyncNow();
  };

  const isRunning = aiSyncStatus === "running";

  const PROGRESS_STATUS_MAP: Record<string, string> = {
    loading_model: t.aiSyncStatusLoadingModel,
    loading_audio: t.aiSyncStatusLoadingAudio,
    analyzing: t.aiSyncStatusAnalyzing,
    aligning: t.aiSyncStatusAligning,
    postprocessing: t.aiSyncStatusPostprocessing,
    separating: t.aiSyncStatusAnalyzing,
    done: t.aiSyncStatusDone,
    warning: t.aiSyncWarning,
  };

  const aiUnavailableReason = isRunning ? t.aiSyncRunning : aiSyncModeUnsupported ? t.aiSyncModeUnsupported : !canRunAi ? (modelInventoryError ? t.aiSyncModelInventoryError : t.aiSyncNoModel) : !audioPath ? t.aiSyncNoAudio : "";
  const displayMessage = aiSyncStatus === "error" || aiSyncProgressStatus === "error"
    ? localizeAiSyncError(aiSyncMessage, t)
    : aiSyncStatus === "done" && aiSyncMessage.startsWith("AI_SYNC_NOTICE:")
      ? localizeAiSyncNotice(aiSyncMessage, t)
      : (PROGRESS_STATUS_MAP[aiSyncProgressStatus] ?? aiSyncMessage);


  return (
    <div ref={editorRef} className={`ls-panel ls-editor-panel ${charMode ? "ls-editor-panel--character" : ""} flex flex-col gap-2 px-5 py-4 border border-transparent flex-1 min-h-0 min-w-0`}>
      <div className="ls-editor-toolbar flex flex-wrap gap-2 items-center justify-between pb-3 border-b border-[var(--ls-border-subtle)]">
        <div className="flex items-center gap-x-5 gap-y-2 flex-wrap min-w-0">
          <h2 className="text-lg font-semibold text-[var(--ls-text)]">{t.lyricsEditor}</h2>
          <SyncModeToggle
            t={t} charMode={charMode} onSetSyncMode={setSyncMode}
            syncUnit={syncUnit} onUnitChange={handleUnitChange} isRunning={isRunning} runningTitle={t.aiSyncRunning}
          />

        </div>
        <div className="ls-editor-toolbar-actions flex gap-2 items-center flex-wrap justify-end">


          {!charMode && (<>
          {/* AI Auto Sync */}
          <div className="relative group">
            <div className="flex items-center gap-1">
              <span role="group" tabIndex={isRunning || !canRunAi || !audioPath || aiSyncModeUnsupported ? 0 : -1} aria-label={`${t.aiAutoSync}: ${t.aiAutoSyncDescription}${aiUnavailableReason ? ` ${aiUnavailableReason}` : ""}`}>
              <button
                aria-label={isRunning ? t.aiSyncRunning : t.aiAutoSync}
                title={t.aiAutoSync}
                onClick={isRunning ? undefined : handleAiSync}
                disabled={isRunning || !canRunAi || !audioPath || aiSyncModeUnsupported}
                className={`ls-button ${[
                  "ls-editor-toolbar-icon px-3 py-1 text-xs rounded-lg transition-colors",
                  isRunning
                    ? "bg-[var(--ls-primary)] text-[var(--ls-accent)] cursor-not-allowed"
                    : canRunAi && audioPath && !aiSyncModeUnsupported
                    ? "bg-[var(--ls-control)] border-[var(--ls-border-subtle)] text-[var(--ls-text)]"
                    : "bg-[var(--ls-control)] text-[var(--ls-text-secondary)] cursor-not-allowed",
                ].join(" ")}`}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M3 10v4M7 6v12M11 3v18M15 8v8M19 5v14M23 10v4" /></svg>
              </button>
              </span>
              {modelInventoryError && (
                <button
                  type="button"
                  onClick={() => void retryModelInventory()}
                  disabled={modelInventoryRetrying}
                  aria-busy={modelInventoryRetrying}
                  className="ls-button px-2 py-1 text-xs rounded-lg text-[var(--ls-text-secondary)] hover:bg-[var(--ls-control)] hover:text-[var(--ls-text)] disabled:opacity-60"
                >
                  {modelInventoryRetrying ? t.aiSyncCheckingModel : t.aiSyncRetryModelCheck}
                </button>
              )}
            </div>
            <div role="tooltip" className="absolute top-full right-0 mt-1.5 hidden group-hover:block group-focus-within:block z-20 w-60 max-w-[calc(100vw-2rem)] bg-[var(--ls-control)] border border-[var(--ls-border-control)] text-xs text-[var(--ls-text-secondary)] rounded-lg px-3 py-2 shadow-xl pointer-events-none">
                <strong className="text-[var(--ls-text)]">{t.aiAutoSync}</strong>
                <p>{t.aiAutoSyncDescription}</p>
                {!isRunning && (aiSyncModeUnsupported || !canRunAi || !audioPath) && (aiSyncModeUnsupported ? (
                  t.aiSyncModeUnsupported
                ) : !canRunAi ? (
                  modelInventoryError ? (
                    <p className="font-medium text-[var(--ls-text)]">{t.aiSyncModelInventoryError}</p>
                  ) : <>
                    <p className="font-medium text-[var(--ls-text)] mb-1">{t.aiSyncNoModel}</p>
                    <ul className="flex flex-col gap-0.5 text-[var(--ls-text-secondary)]">
                      {!pythonReady && <li>· {t.settingsVenvTitle}</li>}
                      {missingModels.map((name) => <li key={name}>· {name}</li>)}
                    </ul>
                  </>
                ) : (
                  t.aiSyncNoAudio
                ))}
            </div>
          </div>

          {/* Cancel (only while running) */}
          {isRunning && (
            <button
              onClick={cancelAiSync}
              className="ls-button text-xs hover:text-white transition-colors"
            >
              {t.aiSyncCancel}
            </button>
          )}

          {/* Clear AI draft */}
          {aiDraftConfidence && !isRunning && (
            <button
              onClick={clearAiDraft}
              className="ls-button text-xs hover:text-white transition-colors"
            >
              {t.aiSyncClear}
            </button>
          )}

          <EditorToolsMenu
            t={t} showFR={showFR} showTS={showTS} showScale={showScale}
            statsLabel={!charMode && stats.total > 0 ? `${t.validationTitle} · ${stats.pct}%${warnings.size > 0 ? ` · ⚠ ${warnings.size}` : ""}` : undefined}
            onOpenValidation={!charMode && stats.total > 0 ? () => setShowValidation(true) : undefined}
            onToggleFR={() => {
              if (showFR) { handleFRClose(); return; }
              const element = document.activeElement;
              if (element instanceof HTMLElement) findReturnFocus.current = { element, start: null, end: null };
              setShowFR(true); setTimeout(() => findInputRef.current?.focus(), 0);
            }}
            onToggleTS={() => { if (showTS) closeTimeTool("shift"); else { toolReturnFocus.current.shift = document.activeElement as HTMLElement; setShowTS(true); } }}
            onToggleScale={() => { if (showScale) closeTimeTool("scale"); else { toolReturnFocus.current.scale = document.activeElement as HTMLElement; setShowScale(true); } }}
            onOpenBpmSnap={() => setShowBpmSnap(true)}
          />
          </>)}
          <button
            onClick={onPreview}
            aria-label={t.previewBtn}
            title={t.previewBtn}
            className="ls-button ls-button--icon ls-editor-toolbar-icon"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>
          </button>
          {!charMode && (
          <span aria-hidden="true" className="ls-editor-toolbar-separator" />
          )}
          {!charMode && (
          <button
            onClick={handleAddLine}
            aria-label={t.addLine}
            title={t.addLine}
            className="ls-button ls-button--icon ls-button--secondary ls-editor-toolbar-icon"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 4v16M4 12h16" /></svg>
          </button>
          )}
        </div>
      </div>

      {charMode && (
        <Suspense fallback={null}>
          <CharSyncView onOpenShortcuts={onOpenShortcuts} />
        </Suspense>
      )}

      {!charMode && (<>
      {/* AI progress message */}
      {(isRunning || aiSyncStatus === "error" || (aiSyncStatus === "done" && aiSyncMessage.startsWith("AI_SYNC_NOTICE:"))) && displayMessage && (
        <div className={[
          "text-xs px-2 py-1 rounded break-words",
          aiSyncStatus === "error"
            ? "text-red-300 bg-red-900/30"
            : "text-[var(--ls-accent)] bg-[var(--ls-primary)]/30",
        ].join(" ")}>
          {displayMessage}
        </div>
      )}

      {showTS && (
        <TimeShiftBar
          key={`${documentSession}:${lines.map((line) => line.id).join("\0")}`}
          lineCount={lines.length}
          defaultFrom={(activeLineId ? lines.findIndex((l) => l.id === activeLineId) : 0) + 1}
          onApply={handleShiftApply}
          onClose={() => closeTimeTool("shift")}
        />
      )}

      {showScale && (
        <ScaleBar
          onApply={(factor) => { scaleTimestamps(factor); closeTimeTool("scale"); }}
          onClose={() => closeTimeTool("scale")}
        />
      )}

      <BulkActionsBar
        t={t} count={selectedIds.size}
        onShiftMinus={() => shiftLines([...selectedIds], -0.1)}
        onShiftPlus={() => shiftLines([...selectedIds], 0.1)}
        onClearTs={() => clearTimestamps([...selectedIds])}
        onDelete={() => { deleteLines([...selectedIds]); changeSelection(() => new Set()); }}
        onDeselect={() => changeSelection(() => new Set())}
      />

      {showFR && (
        <FindReplaceBar
          findText={findText}
          replaceText={replaceText}
          caseSensitive={caseSensitive}
          matchCount={matches.length}
          matchPos={matchPos}
          onFindChange={(v) => { pendingReplaceNextMatchRef.current = null; setFindText(v); setMatchPos(0); }}
          onReplaceChange={setReplaceText}
          onCaseSensitiveToggle={() => setCaseSensitive((v) => !v)}
          onPrev={handleFRPrev}
          onNext={handleFRNext}
          onReplace={handleReplace}
          onReplaceAll={handleReplaceAll}
          onClose={handleFRClose}
          findInputRef={findInputRef}
        />
      )}

      <div
        ref={virtualLines.containerRef}
        role={virtualLines.isVirtualized ? "list" : undefined}
        className="ls-line-list flex-1 min-w-0 overflow-y-auto flex flex-col gap-0 px-1 py-1"
        onScroll={virtualLines.onScroll}
        onKeyDownCapture={handleVirtualTab}
        onFocusCapture={(event) => {
          const row = (event.target as HTMLElement).closest<HTMLElement>("[data-line-id]");
          if (row?.dataset.lineId) setFocusedLineId(row.dataset.lineId);
        }}
        onBlurCapture={(event) => {
          const next = event.relatedTarget;
          if (!(next instanceof Node) || !event.currentTarget.contains(next)) setFocusedLineId(null);
        }}
        onPointerMove={handleReorderMove}
        onPointerUp={handleReorderUp}
        onPointerCancel={clearReorder}
        onLostPointerCapture={clearReorder}
        onDoubleClick={(e) => { if (e.target === e.currentTarget || e.target === e.currentTarget.firstElementChild) handleAddLine(); }}
      >
        <div className="ls-line-list-content flex flex-col" style={virtualLines.isVirtualized ? { minHeight: virtualLines.rowOffsets[lines.length] } : undefined}>
        {lines.length === 0 && (
          <p
            className="text-[var(--ls-text-secondary)] text-sm text-center py-8 cursor-pointer"
            onDoubleClick={handleAddLine}
          >{t.noLines}</p>
        )}
        {virtualLines.indices.map((idx, renderedPosition) => {
          const line = lines[idx];
          const previousIndex = virtualLines.indices[renderedPosition - 1];
          const spacerHeight = previousIndex === undefined
            ? virtualLines.rowOffsets[idx]
            : virtualLines.rowOffsets[idx] - virtualLines.rowOffsets[previousIndex + 1];
          const isActive = line.id === activeLineId;
          const confidence = aiDraftConfidence?.[line.id];
          const isMatch = showFR && matchedLineIds.has(line.id);
          const isCurrentMatch = showFR && matches[matchPos]?.id === line.id;
          const warning = warnings.get(line.id);

          return (
            <Fragment key={`line-group-${line.id}`}>
            {spacerHeight > 0 && <div aria-hidden="true" className="ls-line-virtual-spacer" style={{ height: spacerHeight }} />}
            <LrcLineRow
              t={t}
              line={line}
              idx={idx}
              lineNumberDigits={String(lines.length).length}
              virtualizedTotalCount={virtualLines.isVirtualized ? lines.length : undefined}
              isActive={isActive}
              isSelected={selectedIds.has(line.id)}
              confidence={confidence}
              isMatch={isMatch}
              isCurrentMatch={isCurrentMatch}
              warning={warning}
              loopLineId={loopLineId}
              lyricsFontScale={lyricsFontScale}
              showSpellCheck={showSpellCheck}
              showTranslationLines={showTranslationLines}
              seekSource={serviceActive ? "spotify" : deviceMode ? "device" : "local"}
              dragIdx={dragIdx}
              showInsertionBefore={dragIdx !== null && dropGapIdx === idx}
              showInsertionAfter={dragIdx !== null && idx === lines.length - 1 && dropGapIdx === lines.length}
              onReorderPointerDown={(e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                reorderRef.current = { lineId: line.id, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, active: false, gap: null };
              }}
              editingTsId={editingTsId}
              editTsValue={editTsValue}
              onEditTsChange={setEditTsValue}
              onStartTsEdit={() => startTsEdit(line.id, line.timestamp)}
              onCommitTsEdit={() => commitTsEdit(line.id)}
              onCancelTsEdit={cancelTsEdit}
              onStampCurrentLine={() => stampCurrentLine(line.id)}
              nudgeMs={useSettingsStore.getState().timestampNudgeMs}
              onNudgeTimestamp={(delta) => shiftLines([line.id], delta)}
              onRowClick={handleRowClick}
              onToggleLoop={(e) => {
                e.stopPropagation();
                if (serviceActive || deviceMode) return;
                if (loopLineId === line.id) { setLoopLine(null); return; }
                if (line.timestamp === null) return;
                setLoopLine(line.id);
                seekControls.seekTo(line.timestamp);
              }}
              onTextChange={(value) => handleTextChange(line.id, value)}
              onTranslationChange={(value) => updateLine(line.id, { translation: value })}
              onKeyDown={(e) => handleKeyDown(e, line.id)}
              onPaste={(e) => handlePaste(e, line.id, line.text)}
              onFocus={() => { setActiveLineId(line.id); setFocusedLineId(line.id); }}
              onMergeUp={(e) => {
                e.stopPropagation();
                if (idx === 0) return;
                const currentLines = useLrcStore.getState().doc.lines;
                const currentIndex = currentLines.findIndex((item) => item.id === line.id);
                if (currentIndex <= 0) return;
                const pair = currentLines.slice(currentIndex - 1, currentIndex + 1);
                requestGlyphMutation(pair, () => {
                  const pid = mergeLineUp(line.id);
                  if (pid) { setActiveLineId(pid); pendingFocusId.current = pid; }
                }, true);
              }}
              onDuplicate={(e) => {
                e.stopPropagation();
                const nid = duplicateLine(line.id);
                setActiveLineId(nid); pendingFocusId.current = nid;
              }}
              onDelete={(e) => {
                e.stopPropagation();
                deleteLine(line.id);
                changeSelection((previous) => {
                  if (!previous.has(line.id)) return previous;
                  const next = new Set(previous);
                  next.delete(line.id);
                  return next;
                });
              }}
              inputRef={setInputRef(line.id)}
              rowRef={setRowRef(line)}
            />
            </Fragment>
          );
        })}
        {virtualLines.isVirtualized && virtualLines.indices.length > 0 && (() => {
          const lastIndex = virtualLines.indices[virtualLines.indices.length - 1];
          const remainingHeight = virtualLines.rowOffsets[lines.length] - virtualLines.rowOffsets[lastIndex + 1];
          return remainingHeight > 0
            ? <div aria-hidden="true" className="ls-line-virtual-spacer" style={{ height: remainingHeight }} />
            : null;
        })()}
        </div>
      </div>
      </>)}

      <CurrentTimeFooter />

      {pendingTextEdit && (
        <MiniConfirm
          title={t.charSync.retokenizeTitle}
          message={t.charSync.retokenizeMsg}
          okLabel={t.charSync.retokenizeOk}
          cancelLabel={t.charSync.retokenizeCancel}
          onOk={confirmTextEdit}
          onCancel={() => { pendingReplaceNextMatchRef.current = null; setPendingTextEdit(null); }}
        />
      )}
      {pendingGlyphMutation && (
        <MiniConfirm
          title={t.charSync.retokenizeTitle}
          message={t.charSync.retokenizeMsg}
          okLabel={t.charSync.retokenizeOk}
          cancelLabel={t.charSync.retokenizeCancel}
          onOk={confirmGlyphMutation}
          onCancel={() => setPendingGlyphMutation(null)}
        />
      )}
      {pendingUnit && (
        <MiniConfirm
          title={t.charSync.retokenizeTitle}
          message={t.charSync.unitChangeMsg}
          okLabel={t.charSync.retokenizeOk}
          cancelLabel={t.charSync.retokenizeCancel}
          onOk={confirmUnitChange}
          onCancel={() => setPendingUnit(null)}
        />
      )}
      {pendingAiSync && (
        <MiniConfirm
          title={t.aiSyncGlyphWarnTitle}
          message={t.aiSyncGlyphWarnMsg}
          okLabel={t.aiSyncGlyphWarnOk}
          cancelLabel={t.charSync.retokenizeCancel}
          onOk={confirmAiSync}
          onCancel={() => setPendingAiSync(null)}
        />
      )}
      {pendingTranslationPaste && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={() => setPendingTranslationPaste(null)}
        >
          <div
            ref={translationPasteDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="translation-paste-title"
            className="mx-4 max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-xl border border-[var(--ls-border-subtle)] bg-[var(--ls-surface)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="translation-paste-title" className="text-sm font-semibold text-[var(--ls-text)]">
              {t.translationPasteTitle}
            </h2>
            <p className="mt-2 text-xs text-[var(--ls-text-secondary)]">{t.translationPasteHint}</p>
            <div className="mt-4 space-y-3">
              {[pendingTranslationPaste.firstText, ...pendingTranslationPaste.restTexts].map((text, index) => (
                <label key={`${index}-${text}`} className="block text-xs text-[var(--ls-text-secondary)]">
                  <span className="block truncate">{t.translationPasteLine} {index + 1}: {text || "…"}</span>
                  <textarea
                    autoFocus={index === 0}
                    spellCheck={showSpellCheck}
                    aria-label={`${t.translationPasteLine} ${index + 1}: ${text}`}
                    value={pendingTranslationPaste.translations[index] ?? ""}
                    onChange={(e) => setPendingTranslationPaste((pending) => {
                      if (!pending) return pending;
                      const translations = [...pending.translations];
                      translations[index] = e.target.value;
                      return { ...pending, translations };
                    })}
                    className="ls-field mt-1 min-h-14 w-full resize-y text-sm"
                  />
                </label>
              ))}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setPendingTranslationPaste(null)} className="ls-button text-xs">{t.cancelLabel}</button>
              <button
                onClick={applyTranslationPaste}
                className="ls-button bg-[var(--ls-primary)] text-xs text-white hover:bg-[var(--ls-selection)] ls-button--primary"
              >{t.translationPasteApply}</button>
            </div>
          </div>
        </div>
      )}
      {pendingTranslationSplit && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={() => setPendingTranslationSplit(null)}
        >
          <div
            ref={translationSplitDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="translation-split-title"
            className="w-full max-w-md mx-4 rounded-xl border border-[var(--ls-border-subtle)] bg-[var(--ls-surface)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="translation-split-title" className="text-sm font-semibold text-[var(--ls-text)]">
              {t.translationSplitTitle}
            </h2>
            <p className="mt-2 text-xs text-[var(--ls-text-secondary)]">{t.translationSplitHint}</p>
            <label className="mt-4 block text-xs text-[var(--ls-text-secondary)]">
              {t.translationFirstPart}
              <textarea
                autoFocus
                spellCheck={showSpellCheck}
                value={pendingTranslationSplit.first}
                onChange={(e) => setPendingTranslationSplit((s) => s ? { ...s, first: e.target.value } : s)}
                className="ls-field mt-1 min-h-16 w-full resize-y text-sm"
              />
            </label>
            <label className="mt-3 block text-xs text-[var(--ls-text-secondary)]">
              {t.translationSecondPart}
              <textarea
                spellCheck={showSpellCheck}
                value={pendingTranslationSplit.second}
                onChange={(e) => setPendingTranslationSplit((s) => s ? { ...s, second: e.target.value } : s)}
                className="ls-field mt-1 min-h-16 w-full resize-y text-sm"
              />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setPendingTranslationSplit(null)}
                className="ls-button text-xs"
              >{t.cancelLabel}</button>
              <button
                onClick={applyTranslationSplit}
                className="ls-button bg-[var(--ls-primary)] text-xs text-white hover:bg-[var(--ls-selection)] ls-button--primary"
              >{t.translationSplitAction}</button>
            </div>
          </div>
        </div>
      )}
      {showValidation && (
        <ValidationPanel
          stats={stats}
          issues={issues}
          onJump={jumpToLine}
          onClose={() => setShowValidation(false)}
        />
      )}
      {showBpmSnap && (
        <Suspense fallback={null}>
          <BpmSnapModal onClose={() => setShowBpmSnap(false)} selectedIds={[...selectedIds]} />
        </Suspense>
      )}
    </div>
  );
}
