import { useEffect, useRef, useState, lazy, Suspense } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import appIcon from "../src-tauri/icons/32x32.png";
import { AudioPlayer } from "./components/AudioPlayer/AudioPlayer";
import { MetaEditor } from "./components/MetaEditor/MetaEditor";
import { LrcEditor } from "./components/LrcEditor/LrcEditor";
// 모달은 시작 시 불필요 → 지연 로드(초기 번들·파싱 절감)
const PreviewModal = lazy(() => import("./components/Preview/PreviewModal").then((m) => ({ default: m.PreviewModal })));
const SettingsModal = lazy(() => import("./components/Settings/SettingsModal").then((m) => ({ default: m.SettingsModal })));
import { ModeSelectButton } from "./components/Service/ModeSelectButton";
const SpotifySearchModal = lazy(() => import("./components/Service/SpotifySearchModal").then((m) => ({ default: m.SpotifySearchModal })));
import { useLrcStore } from "./stores/useLrcStore";
import { useShallow } from "zustand/react/shallow";
import { useI18nStore } from "./stores/useI18nStore";
import { useSettingsPersistenceStore, useSettingsStore } from "./stores/useSettingsStore";
import { useServiceStore } from "./stores/useServiceStore";
import { audioControls } from "./utils/audioControls";
import { serviceControls } from "./utils/serviceControls";
import { deviceControls } from "./utils/deviceControls";
import { useDeviceStore } from "./stores/useDeviceStore";
import { anyModalOpen } from "./utils/modalGuard";
import { safeUnlisten } from "./utils/safeUnlisten";
import { isComposingKeyEvent, isInteractiveKeyTarget, isTextEntryKeyTarget, matchAction, normalizeKeybindings, PLAYBACK_ACTIONS } from "./utils/keybindings";
import { toast } from "./stores/useToastStore";
import { ToastContainer } from "./components/Toast/ToastContainer";
import { type RecoverySnapshot, type RecoveryStorageValue, loadRecoverySnapshot, saveRecoverySnapshot, clearRecoverySnapshot, recoveryValueForDiscard, recoveryValueForSession, clearRecoveryStorageValue } from "./utils/recovery";
import { newRecoveryDiscardId, recordRecoveryDiscard, rollbackRecoveryDiscard } from "./utils/recoveryDiscard";
import { initSpotifyPlayer } from "./utils/spotifyPlayer";
import { useUpdaterStore } from "./stores/useUpdaterStore";
const UpdateModal = lazy(() => import("./components/Update/UpdateModal").then((m) => ({ default: m.UpdateModal })));
import { useMacMenu } from "./hooks/useMacMenu";
import { hasUnrepresentableSrtCueDataInLrc, SrtInvalidTimestampError, SrtLossyDocumentError, SrtUnrepresentableContentError } from "./utils/srtConverter";
import { AssUnrepresentableContentError, AssUnrepresentableCueEndError, SubtitleTimestampUnrepresentableError, VttInvalidSyllableTimeError, VttUnrepresentableContentError } from "./utils/exportFormats";
import { LrcInlineEscapeTagConflictError, LrcInvalidTimestampError, LrcMetadataLineBreakError, LrcReservedTagConflictError, needsInlineTimestampEscape } from "./utils/lrcParser";
import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
const HelpModal = lazy(() => import("./components/AppShell/HelpModal").then((m) => ({ default: m.HelpModal })));
const BatchToolModal = lazy(() => import("./components/BatchTools/BatchToolModal").then((m) => ({ default: m.BatchToolModal })));
import { ConfirmModal } from "./components/AppShell/ConfirmModal";
import { SaveFormatModal } from "./components/AppShell/SaveFormatModal";
import { ELrcNoticeModal } from "./components/AppShell/ELrcNoticeModal";
import { IconBtn } from "./components/AppShell/IconBtn";
import { LangDropdown } from "./components/AppShell/LangDropdown";
import { NewFileIcon, OpenFolderIcon, SaveIcon, SaveAsIcon, UndoIcon, RedoIcon, GearIcon, BatchIcon } from "./components/AppShell/icons";
import { RecentFilesMenu } from "./components/AppShell/RecentFilesMenu";
import { HistoryPanel } from "./components/AppShell/HistoryPanel";
import type { RecentFileEntry } from "./stores/useSettingsStore";
import { setDocumentConfirmation, type TransitionChoice } from "./utils/documentTransition";
import { useUnsavedCloseGuard } from "./hooks/useUnsavedCloseGuard";

const AUDIO_EXTS = ["mp3", "flac", "wav", "ogg", "m4a", "aac", "opus", "aiff", "aif"];
const LYRICS_EXTS = ["lrc", "srt"];
const AUTOSAVE_RETRY_DELAYS_MS = [3000, 6000, 12000] as const;
const fileExt = (p: string) => p.split(".").pop()?.toLowerCase() ?? "";

function useGlobalKeys() {
  // 액션은 안정 참조 → 셀렉터로 좁혀 currentTime 등 매 프레임 갱신에 리렌더되지 않게
  const { stampAndAdvance, goToPreviousLine, undo, redo } = useLrcStore(
    useShallow((s) => ({
      stampAndAdvance: s.stampAndAdvance,
      goToPreviousLine: s.goToPreviousLine,
      undo: s.undo,
      redo: s.redo,
    }))
  );
  const syncMode = useLrcStore((s) => s.syncMode);
  const keybindings = useSettingsStore((s) => s.keybindings);
  const isLoggedInForKeys = useServiceStore((s) => s.isLoggedIn);
  const spotifyModeForKeys = useSettingsStore((s) => s.spotifyMode);
  const deviceModeForKeys = useSettingsStore((s) => s.deviceMode);
  const isServiceMode = isLoggedInForKeys && spotifyModeForKeys;

  useEffect(() => {
    const controls = deviceModeForKeys ? deviceControls : isServiceMode ? serviceControls : audioControls;
    const kb = normalizeKeybindings(keybindings);
    const handler = (e: KeyboardEvent) => {
      if (isComposingKeyEvent(e)) return;
      const modalOpen = anyModalOpen();
      const inInteractiveControl =
        isInteractiveKeyTarget(e.target) || isInteractiveKeyTarget(document.activeElement);

      // Cmd/Ctrl+Z 실행취소/다시실행 (재설정 불가, 예약)
      const isMod = e.ctrlKey || e.metaKey;
      if (isMod && e.code === "KeyZ") {
        if (inInteractiveControl || anyModalOpen()) return;
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      // 수식자 조합은 사용자 단축키 대상 아님
      if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;

      const action = matchAction(e.code, kb);
      if (!action) return;

      // 재생 트랜스포트: 줄/글자 모드 공통(모달 열려도 미디어 제어 허용)
      if (PLAYBACK_ACTIONS.includes(action)) {
        const textEntryFocused = isTextEntryKeyTarget(e.target) || isTextEntryKeyTarget(document.activeElement);
        if (textEntryFocused || (inInteractiveControl && !modalOpen)) return;
        e.preventDefault();
        if (action === "skipBack5") controls.skip(-5);
        else if (action === "skipBack1") controls.skip(-1);
        else if (action === "playPause") controls.togglePlay();
        else if (action === "skipFwd1") controls.skip(1);
        else if (action === "skipFwd5") controls.skip(5);
        else if (action === "stop") controls.stopAndReset();
        return;
      }

      if (inInteractiveControl) return;

      // stamp/prevLine: 글자 모드에선 CharSyncView가 처리, 모달 뒤에선 차단
      if (action === "stamp" || action === "prevLine") {
        if (syncMode === "char" || anyModalOpen()) return;
        e.preventDefault();
        if (e.repeat) return;
        if (action === "stamp") stampAndAdvance();
        else goToPreviousLine();
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [stampAndAdvance, goToPreviousLine, undo, redo, isServiceMode, deviceModeForKeys, syncMode, keybindings]);
}

// 저장 경로(lrcPath)가 지정된 파일에 한해, 변경 후 일정 시간 멈추면 자동 저장.
// 새 문서(lrcPath 없음)는 저장 위치가 없으므로 자동 저장하지 않음.
function useAutoSave(recoveryPending: boolean, discardingClose: boolean, skipRecoveryOnUnmount: () => boolean, onSaved: (session: number) => Promise<void>) {
  const recoveryFailed = useRef(false);
  const serializationErrorShown = useRef<string | null>(null);
  const lrcExtensionNoticeShown = useRef(false);
  const documentSession = useLrcStore((s) => s._documentSession);
  const lastDocumentSession = useRef(documentSession);
  if (lastDocumentSession.current !== documentSession) {
    lastDocumentSession.current = documentSession;
    serializationErrorShown.current = null;
    lrcExtensionNoticeShown.current = false;
  }
  const persistRecovery = () => {
    if (skipRecoveryOnUnmount()) return;
    const st = useLrcStore.getState();
    if (!st.isDirty || recoveryPending) return;
    const saved = saveRecoverySnapshot(st.doc, st.lrcPath, st.audioPath, null, null, undefined, st._documentSession, st._editRevision, st._lrcFileHash);
    if (!saved && !recoveryFailed.current) toast.error(useI18nStore.getState().t.toast.recoveryFailed);
    recoveryFailed.current = !saved;
  };
  const persistRecoveryRef = useRef(persistRecovery);
  persistRecoveryRef.current = persistRecovery;
  useEffect(() => () => persistRecoveryRef.current(), []);
  const isDirty = useLrcStore((s) => s.isDirty);
  const lrcPath = useLrcStore((s) => s.lrcPath);
  const doc = useLrcStore((s) => s.doc);
  const editRevision = useLrcStore((s) => s._editRevision);
  const backgroundMetadataRevision = useLrcStore((s) => s._backgroundMetadataRevision);
  const autoSave = useSettingsStore((s) => s.autoSave);

  useEffect(() => {
    if (!isDirty) serializationErrorShown.current = null;
    if (recoveryPending || discardingClose || !autoSave || !lrcPath || !isDirty) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    let retryIndex = 0;
    let genericErrorShown = false;
    const ownsDocument = () => {
      const current = useLrcStore.getState();
      return !cancelled && current._documentSession === documentSession &&
        current.lrcPath === lrcPath && current._editRevision === editRevision;
    };
    const ownsSavedDocument = () => {
      const current = useLrcStore.getState();
      return current._documentSession === documentSession && current.lrcPath === lrcPath &&
        current._editRevision === editRevision && !current.isDirty;
    };
    const scheduleRetry = () => {
      if (!ownsDocument() || !useLrcStore.getState().isDirty || retryIndex >= AUTOSAVE_RETRY_DELAYS_MS.length) return;
      timer = setTimeout(() => { void attemptSave(); }, AUTOSAVE_RETRY_DELAYS_MS[retryIndex++]);
    };
    const reportTransientFailure = () => {
      serializationErrorShown.current = null;
      if (!genericErrorShown) {
        toast.error(useI18nStore.getState().t.toast.saveFailed);
        genericErrorShown = true;
      }
      scheduleRetry();
    };
    const attemptSave = async () => {
      if (!ownsDocument() || !useLrcStore.getState().isDirty) return;
      const current = useLrcStore.getState();
      const needsLrcNotice = lrcPath.toLowerCase().endsWith(".lrc") && needsInlineTimestampEscape(current.doc);
      try {
        const written = await current.saveLrc();
        // A successful save clears isDirty and triggers this effect's cleanup before
        // the promise continuation runs. Permit that completion only while the exact
        // saved document session, path, and revision still own the clean state.
        if (!ownsDocument() && !(written && ownsSavedDocument())) return;
        if (!written) { reportTransientFailure(); return; }
        if (ownsSavedDocument()) await onSaved(documentSession);
        serializationErrorShown.current = null;
        if (needsLrcNotice && !lrcExtensionNoticeShown.current) {
          toast.info(useI18nStore.getState().t.toast.lrcInlineEscapeNotice);
          lrcExtensionNoticeShown.current = true;
        }
      } catch (error: unknown) {
        if (!ownsDocument()) return;
        const code = serializationErrorCode(error);
        if (code) {
          // A deterministic format validation error cannot be fixed by retrying.
          if (serializationErrorShown.current !== code) {
            const message = saveErrorMessage(error, useI18nStore.getState().t);
            if (code === "SAVE_CONFLICT_PRESERVED") toast.persistentError(message);
            else toast.error(message);
          }
          serializationErrorShown.current = code;
          return;
        }
        reportTransientFailure();
      }
    };
    timer = setTimeout(() => { void attemptSave(); }, 1500);
    return () => { cancelled = true; clearTimeout(timer); };
    // Reset the debounce timer for user edits and silent metadata refreshes while dirty.
  }, [autoSave, lrcPath, isDirty, editRevision, backgroundMetadataRevision, recoveryPending, discardingClose, documentSession]);

  // 미저장 작업 자동 복구 스냅샷: dirty면 디바운스로 저장, 저장되면(dirty 해제) 제거.
  // 저장 경로가 없어도 보호되므로 autoSave와 독립적으로 동작.
  useEffect(() => {
    if (recoveryPending || discardingClose) return;
    if (!isDirty) { clearRecoverySnapshot(); return; }
    const id = setTimeout(persistRecovery, 2000);
    return () => clearTimeout(id);
  }, [isDirty, doc, recoveryPending, discardingClose]);

  // 위 디바운스는 doc이 바뀔 때마다 리셋되므로 끊임없이 타이핑하는 구간에서는
  // 한 번도 실행되지 못할 수 있다. dirty가 유지되는 동안 일정 간격으로 강제
  // 플러시해 그런 연속 편집 구간에도 최소한의 복구 지점을 남긴다.
  useEffect(() => {
    if (recoveryPending || discardingClose || !isDirty) return;
    const id = setInterval(persistRecovery, 5000);
    return () => clearInterval(id);
  }, [isDirty, recoveryPending, discardingClose]);

  useEffect(() => {
    const flush = () => persistRecovery();
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, [recoveryPending, discardingClose]);
}

function serializationErrorCode(error: unknown): string | null {
  if (error instanceof Error && error.message.startsWith("SAVE_CONFLICT_PRESERVED:")) return "SAVE_CONFLICT_PRESERVED";
  if (error instanceof Error && error.message === "LYRICS_FILE_CHANGED") return "LYRICS_FILE_CHANGED";
  if (error instanceof Error && error.message === "SRT_ONLY_DATA_NOT_REPRESENTABLE") return error.message;
  if (error instanceof SrtUnrepresentableContentError || error instanceof SrtLossyDocumentError || error instanceof SrtInvalidTimestampError || error instanceof VttUnrepresentableContentError || error instanceof VttInvalidSyllableTimeError || error instanceof AssUnrepresentableContentError || error instanceof AssUnrepresentableCueEndError || error instanceof SubtitleTimestampUnrepresentableError || error instanceof LrcInlineEscapeTagConflictError || error instanceof LrcInvalidTimestampError || error instanceof LrcMetadataLineBreakError || error instanceof LrcReservedTagConflictError) return error.code;
  return null;
}

function openErrorMessage(error: unknown, t: ReturnType<typeof useI18nStore.getState>["t"]): string {
  return String(error).includes("LYRIC_RESOURCE_LIMIT") ? t.toast.lyricResourceLimit : t.toast.openFailed;
}

function saveErrorMessage(error: unknown, t: ReturnType<typeof useI18nStore.getState>["t"]): string {
  if (error instanceof Error && error.message.startsWith("SAVE_CONFLICT_PRESERVED:")) return `${t.toast.conflictPreserved}\n${error.message.slice("SAVE_CONFLICT_PRESERVED:".length)}`;
  if (error instanceof Error && error.message === "LYRICS_FILE_CHANGED") return t.toast.fileChanged;
  if (error instanceof Error && error.message === "SRT_ONLY_DATA_NOT_REPRESENTABLE") return t.srtOnlyDataLossMessage;
  if (error instanceof SrtInvalidTimestampError || error instanceof LrcInvalidTimestampError) return t.toast.invalidTimestamp;
  if (error instanceof SrtUnrepresentableContentError) return t.toast.srtBlankRowsUnsupported;
  if (error instanceof SrtLossyDocumentError) return t.toast.srtLossyDocument;
  if (error instanceof VttUnrepresentableContentError) return t.toast.vttBlankRowsUnsupported;
  if (error instanceof VttInvalidSyllableTimeError) return t.toast.vttInvalidSyllableTime;
  if (error instanceof AssUnrepresentableContentError) return t.toast.assUnrepresentableContent;
  if (error instanceof AssUnrepresentableCueEndError) return t.toast.assCueEndUnsupported;
  if (error instanceof SubtitleTimestampUnrepresentableError) return t.toast.subtitleTimestampUnsupported;
  if (error instanceof LrcInlineEscapeTagConflictError) return t.toast.lrcInlineEscapeConflict;
  if (error instanceof LrcMetadataLineBreakError) return t.toast.lrcMetadataLineBreak;
  if (error instanceof LrcReservedTagConflictError) return t.toast.lrcReservedTagConflict;
  return t.toast.saveFailed;
}

// 시작 시 조용히(silent) 확인 — 새 버전이 있을 때만 스토어 상태가 "available"로 바뀌어
// UpdateModal이 자동으로 뜸. 없거나 실패해도 아무 알림 없음(기존 동작과 동일).
function useAutoUpdateCheck(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    useUpdaterStore.getState().checkForUpdate(true);
  }, [enabled]);
}

function App() {
  useGlobalKeys();
  const hasMacOverlayTitleBar = navigator.platform.toLowerCase().includes("mac");
  useEffect(() => {
    const report = () => {
      const t = useI18nStore.getState().t.toast;
      toast.error(t.runtimeFailed);
    };
    window.addEventListener("lyrical-runtime-error", report);
    window.dispatchEvent(new Event("lyrical-runtime-listener-ready"));
    return () => window.removeEventListener("lyrical-runtime-error", report);
  }, []);

  // 시작 시(이펙트 실행 전) 스냅샷을 캡처 — dirty 해제 이펙트가 지우기 전에 확보
  const [recovery, setRecovery] = useState<RecoverySnapshot | null>(() => {
    const snap = loadRecoverySnapshot();
    return snap;
  });
  const recoveryRef = useRef(recovery);
  recoveryRef.current = recovery;
  const recoveryDecisionInProgressRef = useRef(false);
  const restoredRecoverySnapshotRef = useRef<RecoverySnapshot | null>(null);
  const restoredRecoveryDocumentSessionRef = useRef<number | null>(null);
  const clearRestoredRecoverySnapshot = () => {
    const snapshot = restoredRecoverySnapshotRef.current;
    if (!snapshot) return true;
    if (!clearRecoverySnapshot(snapshot)) return false;
    restoredRecoverySnapshotRef.current = null;
    restoredRecoveryDocumentSessionRef.current = null;
    return true;
  };
  const deferredRecoveryDropRef = useRef<{ audio?: string; lyrics?: string } | null>(null);
  const discardCloseRef = useRef(false);
  const discardInProgressRef = useRef(false);
  const discardSafetyBackupsRef = useRef<(RecoveryStorageValue & { documentSession: number })[]>([]);
  const [discardingClose, setDiscardingClose] = useState(false);
  const clearSavedRecoveryBackups = async (session: number, clearRestored = false) => {
    const current = useLrcStore.getState();
    if (current._documentSession !== session || current.isDirty) return;
    const restored = clearRestored && restoredRecoveryDocumentSessionRef.current === session ? restoredRecoverySnapshotRef.current : null;
    const backups = discardSafetyBackupsRef.current.filter((entry) => entry.documentSession === session);
    try {
      const original = restored ? recoveryValueForDiscard(restored) : null;
      const entries = [...(original ? [original] : []), ...backups.map(({ key, value }) => ({ key, value }))];
      await recordRecoveryDiscard(entries, newRecoveryDiscardId(entries));
      if (restored && restoredRecoverySnapshotRef.current === restored && !clearRestoredRecoverySnapshot()) {
        toast.error(useI18nStore.getState().t.recovery.discardFailed);
      }
      const cleared = backups.filter(clearRecoveryStorageValue);
      discardSafetyBackupsRef.current = discardSafetyBackupsRef.current.filter((entry) => !cleared.includes(entry));
      if (cleared.length !== backups.length) toast.error(useI18nStore.getState().t.recovery.discardFailed);
    } catch {
      toast.error(useI18nStore.getState().t.recovery.discardFailed);
    }
  };
  useAutoSave(recovery !== null, discardingClose, () => discardCloseRef.current, clearSavedRecoveryBackups);
  const [showHelp, setShowHelp] = useState(false);
  const [showBatchTool, setShowBatchTool] = useState(false);
  const [showHeaderFileMenu, setShowHeaderFileMenu] = useState(false);
  const headerFileMenuRef = useRef<HTMLDivElement>(null);
  const headerFileMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const closeHeaderFileMenu = () => {
    headerFileMenuTriggerRef.current?.focus({ preventScroll: true });
    setShowHeaderFileMenu(false);
  };
  const [showPreview, setShowPreview] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<"general" | "preview" | "models" | "spotify" | "youtube" | "shortcuts">("general");
  useEffect(() => {
    if (!showHeaderFileMenu) return;
    const closeOnOutsidePointer = (event: MouseEvent) => {
      if (headerFileMenuRef.current && !headerFileMenuRef.current.contains(event.target as Node)) {
        setShowHeaderFileMenu(false);
      }
    };
    document.addEventListener("mousedown", closeOnOutsidePointer);
    return () => document.removeEventListener("mousedown", closeOnOutsidePointer);
  }, [showHeaderFileMenu]);

  useEffect(() => {
    if (!showHeaderFileMenu) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || isComposingKeyEvent(event)) return;
      event.preventDefault();
      event.stopPropagation();
      setShowHeaderFileMenu(false);
      headerFileMenuTriggerRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [showHeaderFileMenu]);
  const [showNewConfirm, setShowNewConfirm] = useState(false);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const quitRequestedRef = useRef(false);
  const [newConfirmSession, setNewConfirmSession] = useState<number | null>(null);
  const [newConfirmRevision, setNewConfirmRevision] = useState<number | null>(null);
  const [showFormatChooser, setShowFormatChooser] = useState(false);
  const [showElrcNotice, setShowElrcNotice] = useState(false);
  const [showSrtCueEndLossConfirm, setShowSrtCueEndLossConfirm] = useState(false);
  const [showLrcMetadataWarning, setShowLrcMetadataWarning] = useState(false);
  const [dontShowLrcMetadataWarning, setDontShowLrcMetadataWarning] = useState(false);
  const pendingLrcMetadataSaveRef = useRef<{ run: () => Promise<boolean>; confirmedRun: () => Promise<boolean>; success?: () => void | Promise<void>; srtConfirmed: boolean; session: number; revision: number } | null>(null);
  const pendingSrtCueEndLossRef = useRef<{
    run: () => Promise<boolean>;
    confirmedRun: () => Promise<boolean>;
    onSuccess?: () => void | Promise<void>;
    session: number;
    revision: number;
  } | null>(null);
  const [pendingDocumentOpen, setPendingDocumentOpen] = useState<{ lyricsPath: string; audioPath?: string | null } | null>(null);
  const [pendingFetchedLyricsConfirm, setPendingFetchedLyricsConfirm] = useState(false);
  const pendingFetchedLyricsResolveRef = useRef<((choice: TransitionChoice) => void) | null>(null);
  const pendingSaveRef = useRef<(() => Promise<boolean>) | null>(null);
  const pendingSaveSuccessRef = useRef<(() => void | Promise<void>) | null>(null);
  const pendingSaveSessionRef = useRef<number | null>(null);
  const formatChooserSessionRef = useRef<number | null>(null);
  const pendingDocumentOpenSession = useRef<number | null>(null);
  const dropConflictSession = useRef<number | null>(null);
  const [showSpotifySearch, setShowSpotifySearch] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [dropConflict, setDropConflict] = useState<
    { audio?: string; lyrics?: string; audioConflict: boolean; lyricsConflict: boolean } | null
  >(null);
  // 셀렉터로 좁혀 재생 중 currentTime 갱신마다 App 전체가 리렌더되지 않게 함
  const { lrcPath, isDirty, openAudio, saveLrc, saveLrcAs, newLrc, undo, redo, _history, _future } = useLrcStore(
    useShallow((s) => ({
      lrcPath: s.lrcPath, isDirty: s.isDirty,
      openAudio: s.openAudio, saveLrc: s.saveLrc, saveLrcAs: s.saveLrcAs, newLrc: s.newLrc,
      undo: s.undo, redo: s.redo, _history: s._history, _future: s._future,
    }))
  );
  const hasGlyphSync = useLrcStore((s) => s.doc.lines.some((l) => l.syllables?.some((sy) => sy.time !== null)));
  const { t } = useI18nStore();
  const appDocumentSession = useLrcStore((s) => s._documentSession);
  useEffect(() => {
    if (!restoredRecoverySnapshotRef.current || restoredRecoveryDocumentSessionRef.current === appDocumentSession) return;
    if (!clearRestoredRecoverySnapshot()) toast.error(t.recovery.discardFailed);
  }, [appDocumentSession]);
  const lrcExtensionNoticeShown = useRef({ session: appDocumentSession, shown: false });
  if (lrcExtensionNoticeShown.current.session !== appDocumentSession) {
    lrcExtensionNoticeShown.current = { session: appDocumentSession, shown: false };
  }
  const { autoCheckUpdate, uiScale, spotifyMode, youtubeMode, deviceMode, setPlaybackMode, showElrcSaveNotice, setShowElrcSaveNotice } = useSettingsStore();
  const setHideLrcMetadataWarning = useSettingsStore((s) => s.setHideLrcMetadataWarning);
  const settingsPersistenceFailureCount = useSettingsPersistenceStore((s) => s.failureCount);
  const lastReportedSettingsFailure = useRef(0);
  useEffect(() => {
    if (pendingSaveSessionRef.current === null || pendingSaveSessionRef.current === appDocumentSession) return;
    pendingSaveRef.current = null;
    pendingSaveSuccessRef.current = null;
    pendingSaveSessionRef.current = null;
    setShowElrcNotice(false);
  }, [appDocumentSession]);
  useEffect(() => {
    if (formatChooserSessionRef.current === null || formatChooserSessionRef.current === appDocumentSession) return;
    formatChooserSessionRef.current = null;
    setShowFormatChooser(false);
  }, [appDocumentSession]);
  useEffect(() => {
    if (pendingSrtCueEndLossRef.current?.session === appDocumentSession) return;
    pendingSrtCueEndLossRef.current = null;
    setShowSrtCueEndLossConfirm(false);
  }, [appDocumentSession]);
  useEffect(() => {
    if (settingsPersistenceFailureCount <= lastReportedSettingsFailure.current) return;
    lastReportedSettingsFailure.current = settingsPersistenceFailureCount;
    toast.error(t.toast.settingsSaveFailed);
  }, [settingsPersistenceFailureCount, t.toast.settingsSaveFailed]);
  const closeWindow = useUnsavedCloseGuard(
    () => recoveryDecisionInProgressRef.current || discardInProgressRef.current || useLrcStore.getState().isDirty,
    () => { if (!recoveryDecisionInProgressRef.current && !discardInProgressRef.current) setShowCloseConfirm(true); },
    () => toast.error(t.toast.runtimeFailed),
  );
  const { isLoggedIn, handleCallback, tryRestoreSession, pausePlayback } = useServiceStore();
  const [ytdlpInstalled, setYtdlpInstalled] = useState(false);

  useEffect(() => {
    const dismiss = () => {
      const resolve = pendingFetchedLyricsResolveRef.current;
      pendingFetchedLyricsResolveRef.current = null;
      setPendingFetchedLyricsConfirm(false);
      resolve?.("cancel");
    };
    const unregister = setDocumentConfirmation(() => new Promise((resolve) => {
      dismiss();
      pendingFetchedLyricsResolveRef.current = resolve;
      setPendingFetchedLyricsConfirm(true);
    }), dismiss);
    return () => {
      dismiss();
      unregister();
    };
  }, []);

  const settleFetchedLyricsConfirmation = (choice: TransitionChoice) => {
    const resolve = pendingFetchedLyricsResolveRef.current;
    pendingFetchedLyricsResolveRef.current = null;
    setPendingFetchedLyricsConfirm(false);
    resolve?.(choice);
  };

  useAutoUpdateCheck(autoCheckUpdate);

  // 기기 감지 모드 진입/이탈에 따라 SMTC 폴링 시작/정지
  useEffect(() => {
    const store = useDeviceStore.getState();
    if (deviceMode) store.startPolling();
    else store.stopPolling();
    return () => store.stopPolling();
  }, [deviceMode]);

  // Spotify 모드에 진입했을 때만(저장된 세션이 있을 수 있는 경우) 키체인 조회 시도.
  // 앱 시작 시 무조건 조회하면 Spotify를 한 번도 안 쓴 사용자도 매번 키체인 접근이
  // 발생하므로, 실제로 모드에 들어갈 때만 지연 호출(설정에 spotifyMode가 저장돼 있어
  // 재시작 시 바로 true일 수도 있음 — 그 경우도 이 effect가 커버).
  useEffect(() => {
    if (spotifyMode && !isLoggedIn) tryRestoreSession();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spotifyMode]);

  // Listen for OAuth callback from local HTTP listener
  useEffect(() => {
    let cancelled = false;
    let unlistenFn: (() => void) | null = null;
    listen<string>("spotify-callback", async (e) => {
      try {
        await handleCallback(e.payload);
        initSpotifyPlayer();
      } catch {
        toast.error(useI18nStore.getState().t.toast.spotifyActionFailed);
      }
    }).then((fn) => {
      if (cancelled) safeUnlisten(fn);
      else {
        unlistenFn = fn;
        useServiceStore.getState().setOAuthCallbackListenerReady(true);
      }
    }).catch(() => {
      if (cancelled) return;
      useServiceStore.getState().setOAuthCallbackListenerReady(false);
      toast.error(useI18nStore.getState().t.toast.spotifyCallbackListenerUnavailable);
    });
    return () => {
      cancelled = true;
      useServiceStore.getState().setOAuthCallbackListenerReady(false);
      safeUnlisten(unlistenFn);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // When session is restored on startup, init polling after refreshing token
  useEffect(() => {
    if (!isLoggedIn) return;
    useServiceStore.getState().ensureToken()
      .then(() => initSpotifyPlayer())
      .catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn]);

  // Clear any zoom set by a previous version of the app
  useEffect(() => { document.documentElement.style.zoom = ""; }, []);

  const handleNewLrc = () => {
    const current = useLrcStore.getState();
    if (current.isDirty) {
      setNewConfirmSession(current._documentSession);
      setNewConfirmRevision(current._editRevision);
      setShowNewConfirm(true);
    } else {
      newLrc();
    }
  };

  // 저장 결과를 토스트로 알림(취소 시 무알림, 실패 시 에러)
  const runSave = (p: Promise<boolean>, isLrcExport = false, onSuccess?: () => void | Promise<void>) => {
    const saveOwner = useLrcStore.getState()._documentSession;
    const needsExtensionNotice = isLrcExport && needsInlineTimestampEscape(useLrcStore.getState().doc);
    p.then(async (written) => {
      if (!written) return;
      const current = useLrcStore.getState();
      if (current._documentSession === saveOwner && !current.isDirty) {
        await clearSavedRecoveryBackups(saveOwner, true);
      }
      toast.success(t.toast.saved);
      if (needsExtensionNotice && !lrcExtensionNoticeShown.current.shown) {
        toast.info(t.toast.lrcInlineEscapeNotice);
        lrcExtensionNoticeShown.current.shown = true;
      }
      void onSuccess?.();
    }).catch((error: unknown) => {
      const message = saveErrorMessage(error, t);
      if (serializationErrorCode(error) === "SAVE_CONFLICT_PRESERVED") toast.persistentError(message);
      else toast.error(message);
    });
  };

  // 글자/단어 동기화가 있어 E-LRC로 저장될 LRC 저장은 알림 팝업을 거쳐 실행
  const requestSaveLrc = (
    fn: () => Promise<boolean>,
    onSuccess?: () => void | Promise<void>,
    confirmedFn: () => Promise<boolean> = fn,
    srtOnlyDataLossConfirmed = false,
    metadataLossConfirmed = false,
  ) => {
    const current = useLrcStore.getState();
    const settings = useSettingsStore.getState();
    if (!srtOnlyDataLossConfirmed && hasUnrepresentableSrtCueDataInLrc(current.doc)) {
      pendingSrtCueEndLossRef.current = {
        run: fn,
        confirmedRun: confirmedFn,
        onSuccess,
        session: current._documentSession,
        revision: current._editRevision,
      };
      setShowSrtCueEndLossConfirm(true);
      return;
    }
    const omitted = [!settings.saveLrcTitle && current.doc.metadata.title.trim(), !settings.saveLrcArtist && current.doc.metadata.artist.trim()].filter(Boolean);
    if (!metadataLossConfirmed && !settings.hideLrcMetadataWarning && omitted.length > 0) {
      pendingLrcMetadataSaveRef.current = { run: fn, confirmedRun: confirmedFn, success: onSuccess, srtConfirmed: srtOnlyDataLossConfirmed, session: current._documentSession, revision: current._editRevision };
      setDontShowLrcMetadataWarning(false);
      setShowLrcMetadataWarning(true);
      return;
    }
    const saveFn = srtOnlyDataLossConfirmed ? confirmedFn : fn;
    if (hasGlyphSync && showElrcSaveNotice) {
      pendingSaveRef.current = saveFn;
      pendingSaveSuccessRef.current = onSuccess ?? null;
      pendingSaveSessionRef.current = useLrcStore.getState()._documentSession;
      setShowElrcNotice(true);
    } else {
      runSave(saveFn(), true, onSuccess);
    }
  };

  const exitApplication = async () => {
    try {
      const { exit } = await import("@tauri-apps/plugin-process");
      await exit(0);
      return true;
    } catch {
      toast.error(t.toast.runtimeFailed);
      return false;
    }
  };

  const discardAndClose = async () => {
    if (discardInProgressRef.current) return;
    discardInProgressRef.current = true;
    discardCloseRef.current = true;
    const preserveCurrentRecovery = (separateSession = false) => {
      const state = useLrcStore.getState();
      const owner = separateSession ? `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}` : undefined;
      const saved = saveRecoverySnapshot(
        state.doc, state.lrcPath, state.audioPath, null, null, owner,
        state._documentSession, state._editRevision, state._lrcFileHash,
      );
      if (saved && owner) {
        try {
          const backup = recoveryValueForSession(owner);
          if (!backup) return false;
          discardSafetyBackupsRef.current.push({ ...backup, documentSession: state._documentSession });
        } catch { return false; }
      }
      return saved;
    };
    setDiscardingClose(true);
    let marker: string | null = null;
    const restoreAfterFailure = async () => {
      let rollbackFailed = false;
      try { await rollbackRecoveryDiscard(marker); } catch { rollbackFailed = true; }
      if (useLrcStore.getState().isDirty && !preserveCurrentRecovery(rollbackFailed)) toast.error(t.toast.recoveryFailed);
    };
    try {
      // Keep the value that was already in this WebView's storage. WebKit may
      // flush that earlier setItem after the new snapshot and removeItem, so
      // startup must suppress either exact value if it reappears from disk.
      const previousCurrentRecovery = recoveryValueForDiscard();
      // Persist a current copy before recording a durable discard decision.
      if (!preserveCurrentRecovery()) {
        discardCloseRef.current = false;
        toast.error(t.toast.recoveryFailed);
        setDiscardingClose(false);
        return;
      }
      const restored = restoredRecoverySnapshotRef.current;
      const state = useLrcStore.getState();
      const owner = state._documentSession;
      const revision = state._editRevision;
      const backups = discardSafetyBackupsRef.current.filter((entry) => entry.documentSession === owner);
      const entries = [restored ? recoveryValueForDiscard(restored) : null, previousCurrentRecovery, recoveryValueForDiscard(), ...backups.map(({ key, value }) => ({ key, value }))]
        .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
      marker = newRecoveryDiscardId(entries);
      await recordRecoveryDiscard(entries, marker);
      const current = useLrcStore.getState();
      if (current._documentSession !== owner || current._editRevision !== revision || !current.isDirty) {
        throw new Error("Document changed while recording discard");
      }
      if (!clearRestoredRecoverySnapshot() || !clearRecoverySnapshot() || !backups.every(clearRecoveryStorageValue)) {
        discardCloseRef.current = false;
        await restoreAfterFailure();
        toast.error(t.recovery.discardFailed);
        setDiscardingClose(false);
        return;
      }
      discardSafetyBackupsRef.current = discardSafetyBackupsRef.current.filter((entry) => !backups.includes(entry));
      setShowCloseConfirm(false);
      const shouldQuit = quitRequestedRef.current;
      quitRequestedRef.current = false;
      const closed = shouldQuit ? await exitApplication() : await closeWindow();
      if (!closed) {
        discardCloseRef.current = false;
        await restoreAfterFailure();
        setDiscardingClose(false);
      }
    } catch {
      discardCloseRef.current = false;
      await restoreAfterFailure();
      setDiscardingClose(false);
      toast.error(t.recovery.discardFailed);
    } finally {
      discardInProgressRef.current = false;
    }
  };

  const requestApplicationQuit = () => {
    if (recoveryDecisionInProgressRef.current || discardInProgressRef.current) return;
    if (useLrcStore.getState().isDirty) {
      quitRequestedRef.current = true;
      setShowCloseConfirm(true);
      return;
    }
    void exitApplication();
  };

  const finishCloseAfterSave = async () => {
    if (useLrcStore.getState().isDirty) return;
    setShowCloseConfirm(false);
    if (quitRequestedRef.current) {
      quitRequestedRef.current = false;
      await exitApplication();
    } else {
      await closeWindow();
    }
  };

  const saveBeforeClose = () => {
    if (lrcPath?.toLowerCase().endsWith(".lrc")) {
      requestSaveLrc(() => saveLrc(), finishCloseAfterSave, () => saveLrc(true));
    } else if (lrcPath) {
      runSave(saveLrc(), false, finishCloseAfterSave);
    } else {
      requestSaveLrc(() => saveLrcAs("lrc"), finishCloseAfterSave, () => saveLrcAs("lrc", undefined, true));
    }
  };

  const openFormatChooser = () => {
    formatChooserSessionRef.current = useLrcStore.getState()._documentSession;
    setShowFormatChooser(true);
  };

  const handleSave = () => {
    if (lrcPath) {
      if (lrcPath.toLowerCase().endsWith(".lrc")) requestSaveLrc(() => saveLrc(), undefined, () => saveLrc(true));
      else runSave(saveLrc());
    } else {
      openFormatChooser();
    }
  };

  const applyDocumentOpen = ({ lyricsPath, audioPath }: { lyricsPath: string; audioPath?: string | null }) => {
    const st = useLrcStore.getState();
    st.loadLyricsPath(lyricsPath, audioPath ? { audioPath } : undefined).catch((error) => toast.error(openErrorMessage(error, t)));
  };

  const requestDocumentOpen = (entry: { lyricsPath: string; audioPath?: string | null }) => {
    if (useLrcStore.getState().isDirty) {
      setPendingDocumentOpen(entry);
      pendingDocumentOpenSession.current = useLrcStore.getState()._documentSession;
    } else applyDocumentOpen(entry);
  };

  const handleOpenLrc = async () => {
    const owner = useLrcStore.getState();
    try {
      const selected = await openDialog({
        multiple: false,
        filters: [{ name: "Lyrics", extensions: ["lrc", "srt"] }],
      });
      if (typeof selected === "string") {
        const current = useLrcStore.getState();
        if (current._documentSession !== owner._documentSession || current._history !== owner._history ||
            current._future !== owner._future || current._audioSelection !== owner._audioSelection) return;
        requestDocumentOpen({ lyricsPath: selected });
      }
    } catch {
      toast.error(t.toast.openFailed);
    }
  };

  const handleRecentOpen = (entry: RecentFileEntry) => {
    if (entry.lrcPath) requestDocumentOpen({ lyricsPath: entry.lrcPath, audioPath: entry.audioPath });
    else if (entry.audioPath) useLrcStore.getState().setAudioPath(entry.audioPath);
  };

  // 드롭된 파일을 실제로 연다 (오디오 → 오디오 경로, lrc/srt → 가사)
  const applyDrop = (d: { audio?: string; lyrics?: string }) => {
    const st = useLrcStore.getState();
    if (d.lyrics) st.loadLyricsPath(d.lyrics, d.audio ? { audioPath: d.audio } : undefined).catch((error) => toast.error(openErrorMessage(error, t)));
    else if (d.audio) st.setAudioPath(d.audio);
  };

  const handleDrop = (d: { audio?: string; lyrics?: string }) => {
    if (recoveryRef.current) {
      deferredRecoveryDropRef.current = d;
      return;
    }
    const st = useLrcStore.getState();
    const audioConflict = !!d.audio && st.audioPath !== null;
    const lyricsConflict = !!d.lyrics && (st.lrcPath !== null || st.isDirty || st.doc.lines.length > 0);
    if (audioConflict || lyricsConflict) {
      setDropConflict({ ...d, audioConflict, lyricsConflict });
      dropConflictSession.current = st._documentSession;
    } else {
      applyDrop(d);
    }
  };

  const finishRecoveryDecision = () => {
    recoveryRef.current = null;
    setRecovery(null);
    const deferredDrop = deferredRecoveryDropRef.current;
    deferredRecoveryDropRef.current = null;
    if (deferredDrop) handleDrop(deferredDrop);
  };

  const discardRecoveryCandidate = (candidate: RecoverySnapshot) => {
    if (recoveryDecisionInProgressRef.current) return;
    recoveryDecisionInProgressRef.current = true;
    let marker: string | null = null;
    const complete = () => {
      if (!clearRecoverySnapshot(candidate)) throw new Error("Recovery removal failed");
      finishRecoveryDecision();
    };
    const fail = async () => {
      let rollbackFailed = false;
      try { await rollbackRecoveryDiscard(marker); } catch { rollbackFailed = true; }
      if (rollbackFailed) {
        const owner = `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
        if (!saveRecoverySnapshot(candidate.doc, candidate.lrcPath, candidate.audioPath, candidate.lrcBookmark, candidate.audioBookmark, owner, candidate.documentSession, candidate.editRevision, candidate.lrcFileHash)) {
          toast.error(useI18nStore.getState().t.toast.recoveryFailed);
        }
      }
      toast.error(useI18nStore.getState().t.recovery.discardFailed);
    };
    try {
      const value = recoveryValueForDiscard(candidate);
      const entries = value ? [value] : [];
      marker = newRecoveryDiscardId(entries);
      if (marker === null) {
        complete();
        recoveryDecisionInProgressRef.current = false;
        return;
      }
      void recordRecoveryDiscard(entries, marker).then(complete).catch(fail).finally(() => { recoveryDecisionInProgressRef.current = false; });
    } catch {
      if (marker === null) {
        toast.error(useI18nStore.getState().t.recovery.discardFailed);
        recoveryDecisionInProgressRef.current = false;
      } else {
        void fail().finally(() => { recoveryDecisionInProgressRef.current = false; });
      }
    }
  };

  // 파일 드래그앤드롭 열기 (Tauri 네이티브 드롭 이벤트 → 파일 경로 제공)
  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | null = null;
    getCurrentWebview()
      .onDragDropEvent((event) => {
        const p = event.payload;
        if (p.type === "enter") {
          // 지원 파일이 하나라도 있을 때만 오버레이 표시
          if (p.paths.some((x) => AUDIO_EXTS.includes(fileExt(x)) || LYRICS_EXTS.includes(fileExt(x)))) {
            setIsDragOver(true);
          }
          return;
        }
        if (p.type === "over") return;
        if (p.type === "leave") { setIsDragOver(false); return; }
        // drop
        setIsDragOver(false);
        const audio = p.paths.find((x) => AUDIO_EXTS.includes(fileExt(x)));
        const lyrics = p.paths.find((x) => LYRICS_EXTS.includes(fileExt(x)));
        if (!audio && !lyrics) return; // 지원하지 않는 파일은 무시

        handleDrop({ audio, lyrics });
      })
      .then((fn) => { if (cancelled) safeUnlisten(fn); else unlisten = fn; })
      .catch(() => {});
    return () => { cancelled = true; safeUnlisten(unlisten); };
  }, []);

  // yt-dlp 설치 여부 (모드 메뉴의 YouTube 활성화 판단)
  useEffect(() => {
    let active = true;
    let checkId = 0;
    const check = () => {
      const requestId = ++checkId;
      invoke<string | null>("check_ytdlp")
        .then((v) => {
          if (active && checkId === requestId) setYtdlpInstalled(v !== null);
        })
        .catch(() => {});
    };
    check();
    let unlisten: (() => void) | null = null;
    listen<{ done: boolean }>("ytdlp-install-progress", (e) => {
      if (active && e.payload.done) check();
    }).then((fn) => { unlisten = fn; if (!active) safeUnlisten(fn); }).catch(() => {});
    return () => { active = false; checkId += 1; safeUnlisten(unlisten); };
  }, []);

  // 모드 전환 (ModeSelectButton과 동일한 동작 — 전환 시 재생 정지)
  const stopCurrentPlaybackForModeSwitch = () => {
    if (deviceMode) deviceControls.stopAndReset();
    else if (spotifyMode && isLoggedIn) {
      void pausePlayback().catch(() => toast.error(useI18nStore.getState().t.toast.spotifyActionFailed));
    }
    else audioControls.pause();
  };
  const selectModeFile = () => {
    stopCurrentPlaybackForModeSwitch();
    setPlaybackMode("file");
  };
  const selectModeSpotify = () => {
    stopCurrentPlaybackForModeSwitch();
    setPlaybackMode("spotify");
  };
  const selectModeYouTube = () => {
    stopCurrentPlaybackForModeSwitch();
    setPlaybackMode("youtube");
  };
  const selectModeDevice = () => {
    stopCurrentPlaybackForModeSwitch();
    setPlaybackMode("device");
  };

  // 재생 컨트롤은 현재 모드(로컬/Spotify/기기 감지)에 맞게 선택
  const isServiceMode = isLoggedIn && spotifyMode;
  const playbackControls = deviceMode ? deviceControls : isServiceMode ? serviceControls : audioControls;

  useMacMenu(
    {
      newFile: handleNewLrc,
      openLrc: handleOpenLrc,
      openAudio,
      save: handleSave,
      saveAsLrc: () => requestSaveLrc(() => saveLrcAs("lrc"), undefined, () => saveLrcAs("lrc", undefined, true)),
      saveAsSrt: () => runSave(saveLrcAs("srt")),
      undo,
      redo,
      togglePlay: () => playbackControls.togglePlay(),
      skip: (d) => playbackControls.skip(d),
      stop: () => playbackControls.stopAndReset(),
      modeFile: selectModeFile,
      modeSpotify: selectModeSpotify,
      modeYouTube: selectModeYouTube,
      modeDevice: selectModeDevice,
      openSettings: () => { setSettingsInitialTab("general"); setShowSettings(true); },
      openPreview: () => setShowPreview(true),
      openHelp: () => setShowHelp(true),
      quit: requestApplicationQuit,
    },
    { t, spotifyMode, youtubeMode, deviceMode, ytdlpInstalled }
  );

  const title = lrcPath
    ? lrcPath.split(/[\\/]/).pop()
    : t.newFileTitle;

  return (
    <div
      className="ls-readable flex flex-col bg-[var(--ls-canvas)] text-white overflow-hidden"
      style={{
        "--ls-ui-scale": uiScale,
        transform: `scale(${uiScale})`,
        transformOrigin: "top left",
        width: `${(100 / uiScale).toFixed(4)}vw`,
        height: `${(100 / uiScale).toFixed(4)}vh`,
      } as React.CSSProperties}
    >
      <header
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          const target = event.target;
          if (target instanceof Element && target.closest("button, a, input, textarea, select, [role='button'], [contenteditable='true']")) return;
          event.preventDefault();
          void getCurrentWindow().startDragging().catch(() => {});
        }}
        className={`ls-app-header ${hasMacOverlayTitleBar ? "ls-app-header--mac-overlay" : ""} flex items-center gap-2 px-4 py-2 bg-[var(--ls-surface)] border-b border-[var(--ls-border-subtle)] shrink-0`}
      >
        <span className="ls-app-brand flex items-center gap-2 font-semibold text-[var(--ls-text)] mr-2 shrink-0"><img src={appIcon} alt="" aria-hidden="true" className="w-6 h-6 rounded-md" style={{ filter: "saturate(0.55) hue-rotate(12deg)" }} />Lyrical Sync</span>
        <span aria-hidden="true" className="ls-header-separator" />
        <div className="ls-header-document flex items-center min-w-0 shrink">
          <div
            className="ls-header-file-menu relative min-w-0"
            ref={headerFileMenuRef}
          >
            <button
              ref={headerFileMenuTriggerRef}
              data-modal-focus-peer="batch"
              type="button"
              aria-label={`${title}, ${t.modeSelect}`}
              aria-expanded={showHeaderFileMenu}
              aria-controls="ls-header-file-menu-content"
              onClick={() => setShowHeaderFileMenu((open) => !open)}
              className="ls-button ls-header-file-trigger flex items-center gap-3 min-w-0 text-[var(--ls-text-secondary)] hover:text-[var(--ls-text)] transition-colors"
            >
              <span aria-hidden="true" className="ls-header-file-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></svg></span>
              <span className="ls-header-filename text-sm truncate">
                {title}
                {isDirty && (
                  <span className="text-rose-400 ml-1 text-xs align-middle" title={t.unsavedChanges}>●</span>
                )}
              </span>
              <svg aria-hidden="true" className="ls-header-file-chevron shrink-0" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
            </button>
            {showHeaderFileMenu && (
              <div id="ls-header-file-menu-content" role="group" aria-label={`${title}, ${t.modeSelect} actions`} className="ls-header-file-menu-content absolute left-0 top-full z-50 mt-2 rounded-xl border border-[var(--ls-border-subtle)] bg-[var(--ls-surface)] p-2 shadow-2xl">
                <div className="ls-header-file-menu-mode"><ModeSelectButton /></div>
                <div className="ls-header-file-menu-divider" />
                <button type="button" onClick={() => { closeHeaderFileMenu(); handleNewLrc(); }} className="ls-header-file-menu-item"><NewFileIcon /><span>{t.newFileBtn}</span></button>
                <button type="button" onClick={() => { closeHeaderFileMenu(); handleOpenLrc(); }} className="ls-header-file-menu-item"><OpenFolderIcon /><span>{t.openLrc}</span></button>
                <div className="ls-header-file-menu-recent"><RecentFilesMenu showLabel onOpen={(entry) => { closeHeaderFileMenu(); handleRecentOpen(entry); }} /></div>
                <button type="button" onClick={() => { closeHeaderFileMenu(); handleSave(); }} className="ls-header-file-menu-item"><SaveIcon /><span>{t.save}</span></button>
                <button type="button" onClick={() => { closeHeaderFileMenu(); openFormatChooser(); }} className="ls-header-file-menu-item"><SaveAsIcon /><span>{t.saveAs}</span></button>
                <div className="ls-header-file-menu-divider" />
                <button type="button" onClick={() => { closeHeaderFileMenu(); setShowBatchTool(true); }} className="ls-header-file-menu-item"><BatchIcon /><span>{t.batchTitle}</span></button>
                {(_history.length > 0 || _future.length > 0) && <>
                  <div className="ls-header-file-menu-divider" />
                  <HistoryPanel />
                </>}
              </div>
            )}
          </div>
          <span aria-hidden="true" className="ls-header-command-separator" />
          <div className="ls-header-undo-redo flex items-center gap-1 shrink-0">
            <IconBtn onClick={undo} disabled={_history.length === 0} title={t.undo}><UndoIcon /></IconBtn>
            <IconBtn onClick={redo} disabled={_future.length === 0} title={t.redo}><RedoIcon /></IconBtn>
          </div>
        </div>
        <div className="flex-1 min-w-0" />
        <div className="flex items-center gap-1.5 shrink-0">
          <LangDropdown />
          <div className="ls-header-utilities items-center gap-1.5">
            <IconBtn onClick={() => { setSettingsInitialTab("general"); setShowSettings(true); }} title={t.settingsTitle} tooltipAlign="right" focusPeer="settings"><GearIcon /></IconBtn>
            <IconBtn onClick={() => setShowHelp(true)} title={t.shortcutsTitle} tooltipAlign="right" focusPeer="help"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg></IconBtn>
          </div>
        </div>
      </header>

      {showHelp && (
        <Suspense fallback={null}>
          <HelpModal onClose={() => setShowHelp(false)} />
        </Suspense>
      )}
      {showBatchTool && (
        <Suspense fallback={null}>
          <BatchToolModal t={t} onClose={() => setShowBatchTool(false)} />
        </Suspense>
      )}
      {showPreview && (
        <Suspense fallback={null}>
          <PreviewModal
            onClose={() => setShowPreview(false)}
            onOpenStyleSettings={() => { setSettingsInitialTab("preview"); setShowSettings(true); }}
          />
        </Suspense>
      )}
      {showSettings && (
        <Suspense fallback={null}>
          <SettingsModal
            onClose={() => setShowSettings(false)}
            onUpdateFound={() => setShowSettings(false)}
            initialTab={settingsInitialTab}
            modalPriority={showPreview ? 70 : 50}
          />
        </Suspense>
      )}
      <Suspense fallback={null}>
        <UpdateModal />
      </Suspense>
      {recovery && (
        <ConfirmModal
          title={t.recovery.title}
          message={`${t.recovery.message}${recovery.doc.metadata.title ? `\n\n「${recovery.doc.metadata.title}」 · ${recovery.doc.lines.length}${t.recovery.lines}` : ""}`}
          okLabel={t.recovery.restore}
          okPrimary
          cancelLabel={t.recovery.discard}
          onOk={() => {
            if (recoveryDecisionInProgressRef.current) return;
            restoredRecoverySnapshotRef.current = recovery;
            useLrcStore.getState().restoreDoc(recovery.doc, recovery.lrcPath, recovery.audioPath, recovery.lrcFileHash);
            restoredRecoveryDocumentSessionRef.current = useLrcStore.getState()._documentSession;
            finishRecoveryDecision();
            // Keep recovery snapshot until restored document is explicitly saved
          }}
          onCancel={() => discardRecoveryCandidate(recovery)}
        />
      )}
      {showCloseConfirm && (
        <ConfirmModal
          title={t.closeUnsavedTitle}
          message={t.closeUnsavedMessage}
          leftLabel={t.save}
          onLeft={saveBeforeClose}
          cancelLabel={t.confirmNewCancel}
          onCancel={() => {
            quitRequestedRef.current = false;
            discardCloseRef.current = false;
            setDiscardingClose(false);
            setShowCloseConfirm(false);
          }}
          okLabel={t.closeWithoutSaving}
          onOk={() => { void discardAndClose(); }}
          priority
        />
      )}
      {showSrtCueEndLossConfirm && pendingSrtCueEndLossRef.current?.session === appDocumentSession && (
        <ConfirmModal
          title={t.srtOnlyDataLossTitle}
          message={t.srtOnlyDataLossMessage}
          okLabel={t.srtOnlyDataLossConfirm}
          cancelLabel={t.cancelLabel}
          onOk={() => {
            const pending = pendingSrtCueEndLossRef.current;
            const current = useLrcStore.getState();
            if (!pending || pending.session !== current._documentSession) return;
            if (pending.revision !== current._editRevision) {
              pendingSrtCueEndLossRef.current = null;
              setShowSrtCueEndLossConfirm(false);
              requestSaveLrc(pending.run, pending.onSuccess, pending.confirmedRun);
              return;
            }
            pendingSrtCueEndLossRef.current = null;
            setShowSrtCueEndLossConfirm(false);
            requestSaveLrc(pending.run, pending.onSuccess, pending.confirmedRun, true);
          }}
          onCancel={() => {
            pendingSrtCueEndLossRef.current = null;
            setShowSrtCueEndLossConfirm(false);
          }}
          priority
        />
      )}
      {showLrcMetadataWarning && pendingLrcMetadataSaveRef.current?.session === appDocumentSession && (
        <ConfirmModal
          title={t.metaOmissionTitle}
          message={t.metaOmissionMessage.replace("{fields}", [
            !useSettingsStore.getState().saveLrcTitle && useLrcStore.getState().doc.metadata.title.trim() ? t.metaTitle.label : "",
            !useSettingsStore.getState().saveLrcArtist && useLrcStore.getState().doc.metadata.artist.trim() ? t.metaArtist.label : "",
          ].filter(Boolean).join(", "))}
          okLabel={t.save}
          cancelLabel={t.cancelLabel}
          checkboxLabel={t.elrcNotice.dontShowAgain}
          checked={dontShowLrcMetadataWarning}
          onCheckedChange={setDontShowLrcMetadataWarning}
          onOk={() => {
            const pending = pendingLrcMetadataSaveRef.current;
            const current = useLrcStore.getState();
            if (!pending || pending.session !== current._documentSession) return;
            pendingLrcMetadataSaveRef.current = null;
            setShowLrcMetadataWarning(false);
            if (pending.revision !== current._editRevision) {
              requestSaveLrc(pending.run, pending.success, pending.confirmedRun, pending.srtConfirmed);
              return;
            }
            if (dontShowLrcMetadataWarning) setHideLrcMetadataWarning(true);
            requestSaveLrc(pending.run, pending.success, pending.confirmedRun, pending.srtConfirmed, true);
          }}
          onCancel={() => { pendingLrcMetadataSaveRef.current = null; setShowLrcMetadataWarning(false); }}
          priority
        />
      )}
      {pendingFetchedLyricsConfirm && (
        <ConfirmModal
          title={t.confirmNewTitle}
          message={t.confirmNewMessage}
          leftLabel={t.save}
          onLeft={() => settleFetchedLyricsConfirmation("save")}
          cancelLabel={t.confirmNewCancel}
          onCancel={() => settleFetchedLyricsConfirmation("cancel")}
          okLabel={t.recovery.discard}
          onOk={() => settleFetchedLyricsConfirmation("discard")}
          priority
        />
      )}
      {showNewConfirm && newConfirmSession === appDocumentSession && (
        <ConfirmModal
          title={t.confirmNewTitle}
          message={t.confirmNewMessage}
          okLabel={t.confirmNewOk}
          cancelLabel={t.confirmNewCancel}
          onOk={() => {
            const current = useLrcStore.getState();
            if (current._documentSession !== newConfirmSession) return;
            if (current._editRevision !== newConfirmRevision) {
              setNewConfirmRevision(current._editRevision);
              return;
            }
            if (!clearRestoredRecoverySnapshot()) {
              toast.error(t.recovery.discardFailed);
              return;
            }
            setShowNewConfirm(false);
            newLrc();
          }}
          onCancel={() => setShowNewConfirm(false)}
        />
      )}
      {pendingDocumentOpen && (
        <ConfirmModal
          title={t.drop.replaceTitle}
          message={t.drop.replaceLyrics}
          okLabel={t.drop.replaceOk}
          cancelLabel={t.drop.replaceCancel}
          onOk={() => {
            if (pendingDocumentOpenSession.current === appDocumentSession) {
              applyDocumentOpen(pendingDocumentOpen);
            }
            setPendingDocumentOpen(null);
            pendingDocumentOpenSession.current = null;
          }}
          onCancel={() => { setPendingDocumentOpen(null); pendingDocumentOpenSession.current = null; }}
        />
      )}
      {showFormatChooser && formatChooserSessionRef.current === appDocumentSession && (
        <SaveFormatModal
          onSelect={(format) => {
            setShowFormatChooser(false);
            const ownerSession = formatChooserSessionRef.current;
            formatChooserSessionRef.current = null;
            if (ownerSession !== useLrcStore.getState()._documentSession) return;
            if (format === "lrc") requestSaveLrc(() => saveLrcAs("lrc"), undefined, () => saveLrcAs("lrc", undefined, true));
            else runSave(saveLrcAs(format));
          }}
          onCancel={() => {
            formatChooserSessionRef.current = null;
            setShowFormatChooser(false);
          }}
        />
      )}
      {showElrcNotice && pendingSaveSessionRef.current === appDocumentSession && (
        <ELrcNoticeModal
          onConfirm={(dontShowAgain) => {
            if (dontShowAgain) setShowElrcSaveNotice(false);
            setShowElrcNotice(false);
            const ownerSession = pendingSaveSessionRef.current;
            pendingSaveSessionRef.current = null;
            const fn = pendingSaveRef.current;
            pendingSaveRef.current = null;
            const onSuccess = pendingSaveSuccessRef.current;
            pendingSaveSuccessRef.current = null;
            if (ownerSession === useLrcStore.getState()._documentSession && fn) runSave(fn(), true, onSuccess ?? undefined);
          }}
          onCancel={() => {
            setShowElrcNotice(false);
            pendingSaveRef.current = null;
            pendingSaveSuccessRef.current = null;
            pendingSaveSessionRef.current = null;
          }}
        />
      )}
      {showSpotifySearch && (
        <Suspense fallback={null}>
          <SpotifySearchModal onClose={() => setShowSpotifySearch(false)} />
        </Suspense>
      )}
      {dropConflict && (
        <ConfirmModal
          title={t.drop.replaceTitle}
          message={
            dropConflict.audioConflict && dropConflict.lyricsConflict
              ? t.drop.replaceBoth
              : dropConflict.audioConflict
              ? t.drop.replaceAudio
              : t.drop.replaceLyrics
          }
          okLabel={t.drop.replaceOk}
          cancelLabel={t.drop.replaceCancel}
          onOk={() => {
            if (dropConflictSession.current === appDocumentSession) {
              applyDrop(dropConflict);
            }
            setDropConflict(null);
            dropConflictSession.current = null;
          }}
          onCancel={() => { setDropConflict(null); dropConflictSession.current = null; }}
        />
      )}
      {isDragOver && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[var(--ls-primary)]/60 backdrop-blur-sm pointer-events-none border-4 border-dashed border-[var(--ls-accent)]/70 m-2 rounded-2xl">
          <div className="text-center">
            <p className="text-xl font-semibold text-[var(--ls-accent)]">{t.drop.overlayHint}</p>
            <p className="text-sm text-[var(--ls-accent)] mt-1 font-mono">Audio · LRC · SRT</p>
          </div>
        </div>
      )}

      <div className="flex flex-1 min-h-0 gap-0">
        <div className="ls-sidebar-width shrink-0 min-h-0 flex flex-col border-r border-[var(--ls-border-subtle)]">
          <div className="ls-sidebar flex flex-col min-h-0 flex-1 overflow-y-auto">
            <AudioPlayer
              onSpotifySearch={() => setShowSpotifySearch(true)}
              onSpotifyNoClientId={() => { setSettingsInitialTab("spotify"); setShowSettings(true); }}
            />
            <MetaEditor />
          </div>
          <div className="ls-sidebar-utilities flex gap-2 px-4 py-3 shrink-0 border-t border-[var(--ls-border-subtle)]">
            <button
              onClick={() => { setSettingsInitialTab("general"); setShowSettings(true); }}
              title={t.settingsTitle}
              aria-label={t.settingsTitle}
              data-modal-focus-peer="settings"
              className="ls-button ls-button--icon w-8 h-8 rounded-full bg-[var(--ls-control)] hover:bg-[var(--ls-control)] text-[var(--ls-text-secondary)] hover:text-white transition-colors flex items-center justify-center shadow-lg"
            >
              <GearIcon />
            </button>
            <button
              onClick={() => setShowBatchTool(true)}
              title={t.batchTitle}
              aria-label={t.batchTitle}
              data-modal-focus-peer="batch"
              className="ls-button ls-button--icon w-8 h-8 rounded-full bg-[var(--ls-control)] hover:bg-[var(--ls-control)] text-[var(--ls-text-secondary)] hover:text-white transition-colors flex items-center justify-center shadow-lg"
            >
              <BatchIcon />
            </button>
            <button
              onClick={() => setShowHelp(true)}
              title={t.shortcutsTitle}
              aria-label={t.shortcutsTitle}
              data-modal-focus-peer="help"
              className="ls-button ls-button--icon w-8 h-8 rounded-full bg-[var(--ls-control)] hover:bg-[var(--ls-control)] text-[var(--ls-text-secondary)] hover:text-white text-sm font-bold transition-colors flex items-center justify-center shadow-lg"
            >
              ?
            </button>
          </div>
        </div>
        <div className="flex flex-col flex-1 min-h-0 min-w-0">
          <LrcEditor onPreview={() => setShowPreview(true)} onOpenShortcuts={() => { setSettingsInitialTab("shortcuts"); setShowSettings(true); }} />
        </div>
      </div>

      <ToastContainer />
    </div>
  );
}

export default App;
