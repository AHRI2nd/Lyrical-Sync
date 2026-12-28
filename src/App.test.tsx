// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, act, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// zustand persist(useSettingsStore/useI18nStore/useLrcStore 등)용 최소 localStorage 폴리필
if (typeof globalThis.localStorage === "undefined") {
  const m = new Map<string, string>();
  globalThis.localStorage = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: () => null,
    length: 0,
  } as Storage;
}

// App.tsx가 마운트 시 건드리는 Tauri API 전부 스텁 — 이 테스트는 드래그앤드롭 충돌
// 해소 로직(App.tsx 자체)만 검증하므로, 실제 IPC/OS 연동은 필요 없음.
const { dragDropHandler, dialogOpen, dialogSave, closeRequestedHandler, closeWindow, startDragging, exitApplication, eventListen, appMenuHandlers, appMenuContext, invokeMock, tauriMode } = vi.hoisted(() => ({
  dragDropHandler: { current: null as ((e: unknown) => void) | null },
  dialogOpen: vi.fn(),
  dialogSave: vi.fn(),
  closeRequestedHandler: { current: null as ((event: { preventDefault: () => void }) => void) | null },
  closeWindow: vi.fn(() => Promise.resolve()),
  startDragging: vi.fn(() => Promise.resolve()),
  exitApplication: vi.fn(() => Promise.resolve()),
  eventListen: vi.fn((..._args: unknown[]) => Promise.resolve(() => {})),
  appMenuHandlers: { current: null as Record<string, (() => void) | undefined> | null },
  appMenuContext: { current: null as { ytdlpInstalled?: boolean } | null },
  invokeMock: vi.fn((..._args: unknown[]): Promise<unknown> => Promise.resolve(undefined)),
  tauriMode: { current: false },
}));
vi.mock("@tauri-apps/api/webview", () => ({
  getCurrentWebview: () => ({
    onDragDropEvent: (cb: (e: unknown) => void) => {
      dragDropHandler.current = cb;
      return Promise.resolve(() => {});
    },
  }),
}));
vi.mock("@tauri-apps/api/event", () => ({ listen: (...args: unknown[]) => eventListen(...args) }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: invokeMock, isTauri: () => tauriMode.current }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: dialogOpen, save: dialogSave }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn() }));
vi.mock("@tauri-apps/plugin-process", () => ({ exit: exitApplication }));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({
    onCloseRequested: async (handler: typeof closeRequestedHandler.current) => {
      closeRequestedHandler.current = handler;
      return () => { closeRequestedHandler.current = null; };
    },
    close: closeWindow,
    startDragging,
  }),
}));

// 이 테스트가 검증하는 건 App 자신의 드롭 충돌 판단/모달 로직뿐이므로, 나머지 화면을
// 채우는 무거운 자식 컴포넌트(wavesurfer 등 자체 의존성이 큰)는 전부 스텁으로 대체.
vi.mock("./components/AudioPlayer/AudioPlayer", () => ({ AudioPlayer: () => null }));
vi.mock("./components/MetaEditor/MetaEditor", () => ({ MetaEditor: () => null }));
vi.mock("./components/LrcEditor/LrcEditor", () => ({ LrcEditor: () => null }));
vi.mock("./components/Service/ModeSelectButton", () => ({ ModeSelectButton: () => null }));
vi.mock("./components/AppShell/RecentFilesMenu", () => ({ RecentFilesMenu: () => null }));
vi.mock("./components/AppShell/LangDropdown", () => ({ LangDropdown: () => null }));
vi.mock("./components/AppShell/HistoryPanel", () => ({ HistoryPanel: () => null }));
vi.mock("./components/Update/UpdateModal", () => ({ UpdateModal: () => null }));
vi.mock("./hooks/useMacMenu", () => ({ useMacMenu: (handlers: typeof appMenuHandlers.current, context: typeof appMenuContext.current) => { appMenuHandlers.current = handlers; appMenuContext.current = context; } }));

import App from "./App";
import { useLrcStore } from "./stores/useLrcStore";
import { defaultDocument } from "./types/lrc";
import { useI18nStore } from "./stores/useI18nStore";
import { useServiceStore } from "./stores/useServiceStore";
import { useSettingsStore } from "./stores/useSettingsStore";
import { useToastStore } from "./stores/useToastStore";
import { installMemoryLocalStorage } from "./test/memoryLocalStorage";
import { audioControls } from "./utils/audioControls";

const initialLoadLyricsPath = useLrcStore.getInitialState().loadLyricsPath;

const resetLrc = (overrides: Partial<ReturnType<typeof useLrcStore.getState>> = {}) => {
  useLrcStore.setState({
    doc: defaultDocument(),
    loadLyricsPath: initialLoadLyricsPath,
    saveLrcAs: useLrcStore.getInitialState().saveLrcAs,
    audioPath: null,
    lrcPath: null,
    _lrcFileHash: "a".repeat(64),
    isDirty: false,
    syncMode: "line",
    _history: [],
    _future: [],
    ...overrides,
  });
};

const clickHeaderAction = (label: string) => {
  const { t } = useI18nStore.getState();
  const path = useLrcStore.getState().lrcPath;
  const title = path ? path.split(/[\\/]/).pop() : t.newFileTitle;
  const trigger = screen.getByRole("button", { name: `${title}, ${t.modeSelect}` });
  if (trigger.getAttribute("aria-expanded") !== "true") fireEvent.click(trigger);
  fireEvent.click(screen.getByRole("button", { name: label }));
};

describe("App — drag-and-drop conflict resolution", () => {
  beforeEach(() => {
    localStorage.clear();
    resetLrc();
    dragDropHandler.current = null;
    closeRequestedHandler.current = null;
    closeWindow.mockClear();
    exitApplication.mockClear();
    dialogOpen.mockReset();
    dialogSave.mockReset();
    eventListen.mockReset().mockResolvedValue(() => {});
    invokeMock.mockReset().mockResolvedValue(undefined);
    appMenuContext.current = null;
    useToastStore.setState({ toasts: [] });
    useServiceStore.setState({ oauthCallbackListenerReady: false });
    useSettingsStore.setState({ showElrcSaveNotice: true });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  const drop = (paths: string[]) => {
    dragDropHandler.current?.({ payload: { type: "drop", paths } });
  };

  it("opens dropped files directly when nothing is loaded yet (no conflict)", async () => {
    const setAudioPathSpy = vi.spyOn(useLrcStore.getState(), "setAudioPath").mockImplementation(() => {});
    render(<App />);

    drop(["/music/song.mp3"]);

    // 충돌이 없으므로 확인 모달 없이 바로 적용됨
    expect(screen.queryByText("파일 열기")).toBeNull();
    expect(setAudioPathSpy).toHaveBeenCalledWith("/music/song.mp3");
  });

  it("discards a lyric picker result after its document owner changes", async () => {
    let resolvePicker!: (path: string | null) => void;
    dialogOpen.mockImplementation(() => new Promise((resolve) => { resolvePicker = resolve; }));
    invokeMock.mockImplementation((command) => command === "read_lrc_file_with_hash"
      ? Promise.resolve({ content: "[00:03.00]new document", sha256: "b".repeat(64) })
      : Promise.resolve(undefined));
    render(<App />);

    clickHeaderAction(useI18nStore.getState().t.openLrc);
    await waitFor(() => expect(resolvePicker).toBeTypeOf("function"));
    await act(async () => useLrcStore.getState().loadLyricsPath("/tmp/new.lrc"));
    await act(async () => resolvePicker("/tmp/stale.lrc"));

    expect(invokeMock.mock.calls.filter(([command]) => command === "read_lrc_file_with_hash")).toEqual([
      ["read_lrc_file_with_hash", { path: "/tmp/new.lrc" }],
    ]);
    expect(useLrcStore.getState().doc.lines.map((line) => line.text)).toEqual(["new document"]);
  });

  it("opens the selected lyrics when the document owner is unchanged", async () => {
    dialogOpen.mockResolvedValue("/tmp/selected.lrc");
    invokeMock.mockImplementation((command) => command === "read_lrc_file_with_hash"
      ? Promise.resolve({ content: "[00:04.00]selected lyric", sha256: "c".repeat(64) })
      : Promise.resolve(undefined));
    render(<App />);

    clickHeaderAction(useI18nStore.getState().t.openLrc);

    await waitFor(() => expect(useLrcStore.getState().lrcPath).toBe("/tmp/selected.lrc"));
    expect(useLrcStore.getState().doc.lines.map((line) => line.text)).toEqual(["selected lyric"]);
    expect(useLrcStore.getState().isDirty).toBe(false);
  });

  it("reports callback-listener registration failure and keeps Spotify login unavailable", async () => {
    eventListen.mockImplementation((event: unknown) => event === "spotify-callback"
      ? Promise.reject(new Error("listener unavailable"))
      : Promise.resolve(() => {}));
    render(<App />);

    await waitFor(() => expect(useToastStore.getState().toasts).toHaveLength(1));
    expect(useServiceStore.getState().oauthCallbackListenerReady).toBe(false);
    expect(useToastStore.getState().toasts[0]?.message).toBe(useI18nStore.getState().t.toast.spotifyCallbackListenerUnavailable);
  });

  it("ignores an older yt-dlp check after the install event starts a newer check", async () => {
    let resolveInitial!: (value: string | null) => void;
    let resolveAfterInstall!: (value: string | null) => void;
    let onInstallProgress: ((event: { payload: { done: boolean } }) => void) | null = null;
    let checkCount = 0;
    invokeMock.mockImplementation((command: unknown) => {
      if (command !== "check_ytdlp") return Promise.resolve(undefined);
      return new Promise<string | null>((resolve) => {
        checkCount += 1;
        if (checkCount === 1) resolveInitial = resolve;
        else resolveAfterInstall = resolve;
      });
    });
    eventListen.mockImplementation((event: unknown, handler: unknown) => {
      if (event === "ytdlp-install-progress") {
        onInstallProgress = handler as (event: { payload: { done: boolean } }) => void;
      }
      return Promise.resolve(() => {});
    });
    render(<App />);
    await waitFor(() => expect(resolveInitial).toBeTypeOf("function"));
    await waitFor(() => expect(onInstallProgress).toBeTypeOf("function"));

    act(() => onInstallProgress?.({ payload: { done: true } }));
    await waitFor(() => expect(resolveAfterInstall).toBeTypeOf("function"));
    await act(async () => resolveAfterInstall("2026.11.10"));
    await waitFor(() => expect(appMenuContext.current?.ytdlpInstalled).toBe(true));

    await act(async () => resolveInitial(null));
    expect(appMenuContext.current?.ytdlpInstalled).toBe(true);
  });

  it("reports a Spotify pause failure from the native menu mode switch", async () => {
    const pausePlayback = vi.fn().mockRejectedValue(new Error("remote pause failed"));
    useSettingsStore.setState({ spotifyMode: true, youtubeMode: false, deviceMode: false });
    useServiceStore.setState({ isLoggedIn: true, pausePlayback });
    render(<App />);

    act(() => appMenuHandlers.current?.modeFile?.());

    await waitFor(() => expect(useToastStore.getState().toasts).toHaveLength(1));
    expect(pausePlayback).toHaveBeenCalledOnce();
    expect(useSettingsStore.getState().spotifyMode).toBe(false);
    expect(useToastStore.getState().toasts[0]).toMatchObject({
      type: "error",
      message: useI18nStore.getState().t.toast.spotifyActionFailed,
    });
  });

  it("asks for confirmation when dropping audio while audio is already loaded, and applies only on confirm", async () => {
    resetLrc({ audioPath: "/music/old.mp3" });
    const setAudioPathSpy = vi.spyOn(useLrcStore.getState(), "setAudioPath").mockImplementation(() => {});
    const user = userEvent.setup();
    render(<App />);

    drop(["/music/new.mp3"]);

    expect(await screen.findByText("작업 중인 오디오가 있습니다. 새 오디오로 교체하시겠습니까?")).toBeTruthy();
    expect(setAudioPathSpy).not.toHaveBeenCalled();

    await user.click(screen.getByText("교체"));
    expect(setAudioPathSpy).toHaveBeenCalledWith("/music/new.mp3");
  });

  it("keeps playback shortcuts available when a confirmation modal focuses a button", async () => {
    resetLrc({ isDirty: true, lrcPath: "/music/unsaved.lrc" });
    const togglePlay = vi.spyOn(audioControls, "togglePlay");
    render(<App />);

    await clickHeaderAction(useI18nStore.getState().t.newFileBtn);
    const cancel = screen.getByRole("button", { name: useI18nStore.getState().t.confirmNewCancel });
    expect(document.activeElement).toBe(cancel);
    fireEvent.keyDown(window, { code: "Digit3", key: "3" });

    expect(togglePlay).toHaveBeenCalledOnce();
    expect(screen.getByRole("dialog", { name: useI18nStore.getState().t.confirmNewTitle })).toBeTruthy();

    const input = document.createElement("input");
    screen.getByRole("dialog").appendChild(input);
    input.focus();
    fireEvent.keyDown(input, { code: "Digit3", key: "3" });
    expect(togglePlay).toHaveBeenCalledOnce();
  });

  it("dismisses without applying when the conflict is cancelled", async () => {
    resetLrc({ audioPath: "/music/old.mp3" });
    const setAudioPathSpy = vi.spyOn(useLrcStore.getState(), "setAudioPath").mockImplementation(() => {});
    const user = userEvent.setup();
    render(<App />);

    drop(["/music/new.mp3"]);
    expect(await screen.findByText("작업 중인 오디오가 있습니다. 새 오디오로 교체하시겠습니까?")).toBeTruthy();

    await user.click(screen.getByText("취소"));
    expect(setAudioPathSpy).not.toHaveBeenCalled();
    expect(screen.queryByText("작업 중인 오디오가 있습니다. 새 오디오로 교체하시겠습니까?")).toBeNull();
  });

  it("uses the combined message when both audio and lyrics are already loaded/dirty", async () => {
    resetLrc({ audioPath: "/music/old.mp3", lrcPath: "/music/old.lrc", isDirty: true });
    vi.spyOn(useLrcStore.getState(), "setAudioPath").mockImplementation(() => {});
    vi.spyOn(useLrcStore.getState(), "loadLyricsPath").mockResolvedValue(undefined as never);
    render(<App />);

    drop(["/music/new.mp3", "/music/new.lrc"]);

    expect(
      await screen.findByText("작업 중인 오디오·가사가 있습니다. 저장하지 않은 변경 사항은 사라집니다. 교체하시겠습니까?")
    ).toBeTruthy();
  });

  it.each(["ko", "en", "ja"] as const)("localizes metadata warning and preserves save choices in %s", async (lang) => {
    const originalSave = useLrcStore.getState().saveLrc;
    const save = vi.fn().mockResolvedValue(true);
    const originalLang = useI18nStore.getState().lang;
    const originalSettings = useSettingsStore.getState();
    try {
      act(() => useI18nStore.getState().setLang(lang));
      useSettingsStore.setState({ saveLrcTitle: false, saveLrcArtist: false, hideLrcMetadataWarning: false });
      resetLrc({ lrcPath: "/music/test.lrc", doc: { ...defaultDocument(), metadata: { ...defaultDocument().metadata, title: "Title", artist: "Artist" } } });
      useLrcStore.setState({ saveLrc: save });
      const user = userEvent.setup();
      render(<App />);
      const t = useI18nStore.getState().t;
      await clickHeaderAction(t.save);
      let dialog = await screen.findByRole("dialog", { name: t.metaOmissionTitle });
      expect(within(dialog).getByText(t.metaOmissionMessage.replace("{fields}", `${t.metaTitle.label}, ${t.metaArtist.label}`))).toBeTruthy();
      await user.click(within(dialog).getByRole("button", { name: t.cancelLabel }));
      expect(save).not.toHaveBeenCalled();
      expect(useSettingsStore.getState().hideLrcMetadataWarning).toBe(false);
      await clickHeaderAction(t.save);
      dialog = await screen.findByRole("dialog", { name: t.metaOmissionTitle });
      await user.click(within(dialog).getByRole("checkbox", { name: t.elrcNotice.dontShowAgain }));
      await user.click(within(dialog).getByRole("button", { name: t.save }));
      await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
      expect(useSettingsStore.getState().hideLrcMetadataWarning).toBe(true);
    } finally {
      useLrcStore.setState({ saveLrc: originalSave });
      useSettingsStore.setState({ saveLrcTitle: originalSettings.saveLrcTitle, saveLrcArtist: originalSettings.saveLrcArtist, hideLrcMetadataWarning: originalSettings.hideLrcMetadataWarning });
      act(() => useI18nStore.getState().setLang(originalLang));
    }
  });

  it("dismisses a pending E-LRC save notice and drops its save action when the document changes", async () => {
    const t = useI18nStore.getState().t;
    useSettingsStore.setState({ showElrcSaveNotice: true });
    resetLrc({
      lrcPath: "/music/old.lrc",
      doc: { ...defaultDocument(), lines: [{ id: "a", text: "old", timestamp: 1, syllables: [{ text: "old", time: 1 }] }] },
    });
    const originalSave = useLrcStore.getState().saveLrc;
    const save = vi.fn().mockResolvedValue(true);
    useLrcStore.setState({ saveLrc: save });
    render(<App />);

    await clickHeaderAction(t.save);
    expect(await screen.findByRole("dialog", { name: t.elrcNotice.title })).toBeTruthy();
    act(() => useLrcStore.getState().newLrc());
    expect(screen.queryByRole("dialog", { name: t.elrcNotice.title })).toBeNull();
    expect(save).not.toHaveBeenCalled();
    useLrcStore.setState({ saveLrc: originalSave });
  });

  it("dismisses a pending Save As format choice and drops its action when the document changes", async () => {
    const t = useI18nStore.getState().t;
    const saveAs = vi.spyOn(useLrcStore.getState(), "saveLrcAs").mockResolvedValue(true);
    render(<App />);

    await clickHeaderAction(t.saveAs);
    expect(await screen.findByRole("dialog", { name: t.saveFormatTitle })).toBeTruthy();

    act(() => useLrcStore.getState().newLrc());

    expect(screen.queryByRole("dialog", { name: t.saveFormatTitle })).toBeNull();
    expect(saveAs).not.toHaveBeenCalled();
  });

  it.each([
    ["lrc", /LRC \(\.lrc\)/],
    ["srt", /SubRip/],
    ["vtt", /WebVTT/],
    ["ass", /ASS \(\.ass\)/],
  ] as const)("reports a %s Save As write failure without losing edits", async (format, label) => {
    const t = useI18nStore.getState().t;
    resetLrc({ doc: { ...defaultDocument(), lines: [{ id: "save-failure", text: "Unsaved lyric", timestamp: 1 }] }, lrcPath: null, _lrcFileHash: null, isDirty: true });
    useSettingsStore.setState({ autoSave: false });
    dialogSave.mockResolvedValue(`/tmp/ui-save-failure.${format}`);
    invokeMock.mockImplementation((command: unknown) => command === "write_lrc_file"
      ? Promise.reject(new Error("permission denied")) : Promise.resolve(undefined));
    render(<App />);
    clickHeaderAction(t.saveAs);
    fireEvent.click(await screen.findByRole("button", { name: label }));
    await waitFor(() => expect(dialogSave).toHaveBeenCalled());
    await waitFor(() => expect(invokeMock).toHaveBeenCalledWith("write_lrc_file", expect.anything()));
    await waitFor(() => expect(useToastStore.getState().toasts.some(toast => toast.message === t.toast.saveFailed)).toBe(true));
    expect(useLrcStore.getState().doc.lines[0].text).toBe("Unsaved lyric");
    expect(useLrcStore.getState().isDirty).toBe(true);
    expect(useLrcStore.getState().lrcPath).toBeNull();
    expect(useToastStore.getState().toasts.some(toast => toast.message === t.toast.saved)).toBe(false);
  });

  it.each(["ko", "en", "ja"] as const)("uses the %s save recovery guidance without exposing the internal error", async (lang) => {
    const originalLang = useI18nStore.getState().lang;
    try {
      act(() => useI18nStore.getState().setLang(lang));
      const t = useI18nStore.getState().t;
      resetLrc({ doc: { ...defaultDocument(), lines: [{ id: "save-failure", text: "Unsaved lyric", timestamp: 1 }] }, lrcPath: null, _lrcFileHash: null, isDirty: true });
      useSettingsStore.setState({ autoSave: false });
      dialogSave.mockResolvedValue("/tmp/ui-save-failure.srt");
      invokeMock.mockImplementation((command: unknown) => command === "write_lrc_file"
        ? Promise.reject(new Error("INTERNAL_PRIVATE_FAILURE")) : Promise.resolve(undefined));
      render(<App />);
      clickHeaderAction(t.saveAs);
      fireEvent.click(await screen.findByRole("button", { name: /SubRip/ }));
      await waitFor(() => expect(useToastStore.getState().toasts.some(toast => toast.message === t.toast.saveFailed)).toBe(true));
      expect(useToastStore.getState().toasts.some(toast => toast.message.includes("INTERNAL_PRIVATE_FAILURE"))).toBe(false);
    } finally {
      act(() => useI18nStore.getState().setLang(originalLang));
    }
  });

  it("asks before saving an LRC document that contains unrepresentable SRT cue ends", async () => {
    const t = useI18nStore.getState().t;
    const originalSave = useLrcStore.getState().saveLrc;
    const save = vi.fn().mockResolvedValue(true);
    resetLrc({
      lrcPath: "/music/converted.lrc",
      doc: {
        ...defaultDocument(),
        lines: [
          { id: "first", timestamp: 1, srtEndTime: 10, text: "first" },
          { id: "second", timestamp: 3, srtEndTime: 5, text: "second" },
        ],
      },
    });
    useLrcStore.setState({ saveLrc: save });
    const user = userEvent.setup();
    render(<App />);

    await clickHeaderAction(t.save);

    expect(await screen.findByRole("dialog", { name: t.srtOnlyDataLossTitle })).toBeTruthy();
    expect(save).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: t.srtOnlyDataLossConfirm }));
    await waitFor(() => expect(save).toHaveBeenCalledWith(true));
    useLrcStore.setState({ saveLrc: originalSave });
  });

  it("passes explicit loss consent when Save As converts SRT cues to LRC", async () => {
    const t = useI18nStore.getState().t;
    const originalSaveAs = useLrcStore.getState().saveLrcAs;
    const saveAs = vi.fn().mockResolvedValue(true);
    resetLrc({
      lrcPath: "/music/source.srt",
      doc: {
        ...defaultDocument(),
        lines: [{ id: "first", timestamp: 1, srtEndTime: 10, text: "first" }],
      },
    });
    useLrcStore.setState({ saveLrcAs: saveAs });
    const user = userEvent.setup();
    render(<App />);

    await clickHeaderAction(t.saveAs);
    await user.click(screen.getByRole("button", { name: /LRC/ }));
    expect(await screen.findByRole("dialog", { name: t.srtOnlyDataLossTitle })).toBeTruthy();
    expect(saveAs).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: t.srtOnlyDataLossConfirm }));
    await waitFor(() => expect(saveAs).toHaveBeenCalledWith("lrc", undefined, true));
    useLrcStore.setState({ saveLrcAs: originalSaveAs });
  });

  it("moves modal focus to Settings while keeping Preview available behind it", async () => {
    const t = useI18nStore.getState().t;
    const user = userEvent.setup();
    render(<App />);

    act(() => appMenuHandlers.current?.openPreview?.());
    const preview = await screen.findByRole("dialog", { name: t.previewUntitled });
    await user.click(within(preview).getByRole("button", { name: t.previewStyleSettingsTooltip }));

    const settings = await screen.findByRole("dialog", { name: t.settingsTitle });
    expect(preview.isConnected).toBe(true);
    expect(preview.hasAttribute("inert")).toBe(true);
    expect(settings.contains(document.activeElement)).toBe(true);

    await user.click(within(settings).getByRole("button", { name: t.close }));
    await waitFor(() => expect(preview.hasAttribute("inert")).toBe(false));
    expect(preview.contains(document.activeElement)).toBe(true);
  });

  it("does not let a stale New confirmation erase a document opened afterward", async () => {
    const first = defaultDocument();
    first.lines = [{ id: "old", timestamp: 1, text: "unsaved" }];
    resetLrc({ doc: first, isDirty: true, lrcPath: "/music/old.lrc" });
    const user = userEvent.setup();
    vi.spyOn(useLrcStore.getState(), "loadLyricsPath").mockImplementation(async () => {
      const next = defaultDocument();
      next.lines = [{ id: "new", timestamp: 2, text: "new document" }];
      useLrcStore.getState().restoreDoc(next, "/music/new.lrc", null);
    });
    render(<App />);

    const t = useI18nStore.getState().t;
    await clickHeaderAction(t.newFileBtn);
    expect(await screen.findByText(t.confirmNewMessage)).toBeTruthy();
    await act(async () => { drop(["/music/new.lrc"]); });
    await user.click(screen.getAllByText(t.drop.replaceOk)[screen.getAllByText(t.drop.replaceOk).length - 1]);
    expect(useLrcStore.getState().doc.lines[0]?.text).toBe("new document");
    expect(screen.queryByRole("dialog", { name: t.confirmNewTitle })).toBeNull();
  });

  it("reconfirms New after edits arrive while its confirmation is open", async () => {
    const first = defaultDocument();
    first.lines = [{ id: "old", timestamp: 1, text: "unsaved" }];
    resetLrc({ doc: first, isDirty: true, lrcPath: "/music/old.lrc" });
    const user = userEvent.setup();
    render(<App />);

    const t = useI18nStore.getState().t;
    await clickHeaderAction(t.newFileBtn);
    expect(await screen.findByText(t.confirmNewMessage)).toBeTruthy();
    act(() => useLrcStore.getState().setMetadata({ title: "edited while confirming" }));

    const confirmButtons = screen.getAllByText(t.confirmNewOk);
    await user.click(confirmButtons[confirmButtons.length - 1]);
    expect(useLrcStore.getState().doc.metadata.title).toBe("edited while confirming");
    expect(useLrcStore.getState().doc.lines[0]?.text).toBe("unsaved");
    expect(screen.getByText(t.confirmNewMessage)).toBeTruthy();

    const finalConfirmButtons = screen.getAllByText(t.confirmNewOk);
    await user.click(finalConfirmButtons[finalConfirmButtons.length - 1]);
    expect(useLrcStore.getState().doc.lines).toEqual([]);
  });

  it("ignores dropped files with unsupported extensions", async () => {
    const setAudioPathSpy = vi.spyOn(useLrcStore.getState(), "setAudioPath").mockImplementation(() => {});
    render(<App />);

    drop(["/documents/readme.txt"]);

    expect(setAudioPathSpy).not.toHaveBeenCalled();
    expect(screen.queryByText("파일 열기")).toBeNull();
  });

  it("confirms before File > Open replaces unsaved lyrics", async () => {
    resetLrc({ isDirty: true, lrcPath: "/music/old.lrc" });
    expect(useLrcStore.getState().loadLyricsPath).toBe(initialLoadLyricsPath);
    dialogOpen.mockResolvedValue("/music/new.lrc");
    const loadLyricsPathSpy = vi.spyOn(useLrcStore.getState(), "loadLyricsPath").mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<App />);

    await clickHeaderAction(useI18nStore.getState().t.openLrc);
    expect(await screen.findByText("작업 중인 가사가 있습니다. 저장하지 않은 변경 사항은 사라집니다. 교체하시겠습니까?")).toBeTruthy();
    expect(loadLyricsPathSpy).not.toHaveBeenCalled();

    await user.click(screen.getByText("교체"));
    expect(loadLyricsPathSpy).toHaveBeenCalledWith("/music/new.lrc", undefined);
  });

  it("does not intercept Space on a focused button as a stamp shortcut", async () => {
    const stampSpy = vi.spyOn(useLrcStore.getState(), "stampAndAdvance");
    render(<><App /><button>focus target</button></>);

    const button = screen.getByRole("button", { name: "focus target" });
    button.focus();
    const event = new KeyboardEvent("keydown", { code: "Space", key: " ", bubbles: true, cancelable: true });
    button.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(stampSpy).not.toHaveBeenCalled();
  });

  it("does not move to the previous line when Backspace is pressed on a select", async () => {
    const previousSpy = vi.spyOn(useLrcStore.getState(), "goToPreviousLine");
    render(<><App /><select aria-label="focus target"><option>one</option></select></>);

    const select = screen.getByRole("combobox", { name: "focus target" });
    select.focus();
    const event = new KeyboardEvent("keydown", { code: "Backspace", key: "Backspace", bubbles: true, cancelable: true });
    select.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(previousSpy).not.toHaveBeenCalled();
  });

  it("keeps Space stamping available from the non-interactive editor surface", async () => {
    const stampSpy = vi.spyOn(useLrcStore.getState(), "stampAndAdvance");
    render(<><App /><div data-testid="editor-surface" tabIndex={0}>editor</div></>);

    const surface = screen.getByTestId("editor-surface");
    surface.focus();
    fireEvent.keyDown(surface, { code: "Space", key: " " });

    expect(stampSpy).toHaveBeenCalledTimes(1);
  });

  it("does not invoke unmodified playback shortcuts with Shift", () => {
    const stampSpy = vi.spyOn(useLrcStore.getState(), "stampAndAdvance");
    render(<><App /><div data-testid="editor-surface" tabIndex={0}>editor</div></>);
    const surface = screen.getByTestId("editor-surface");
    surface.focus();
    const event = new KeyboardEvent("keydown", { code: "Space", key: " ", shiftKey: true, bubbles: true, cancelable: true });
    surface.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(stampSpy).not.toHaveBeenCalled();
  });

  it("does not stamp additional rows from repeated Space keydown events", () => {
    const stampSpy = vi.spyOn(useLrcStore.getState(), "stampAndAdvance");
    render(<><App /><div data-testid="editor-surface" tabIndex={0}>editor</div></>);
    const surface = screen.getByTestId("editor-surface");
    surface.focus();

    fireEvent.keyDown(surface, { code: "Space", key: " " });
    fireEvent.keyDown(surface, { code: "Space", key: " ", repeat: true });

    expect(stampSpy).toHaveBeenCalledTimes(1);
  });

  it("asks before closing a dirty document and closes when the user discards it", async () => {
    resetLrc({ isDirty: true, doc: { ...defaultDocument(), lines: [{ id: "1", text: "Unsaved", timestamp: 1 }] } });
    render(<App />);
    await waitFor(() => expect(closeRequestedHandler.current).toBeTypeOf("function"));
    const preventDefault = vi.fn();
    act(() => closeRequestedHandler.current?.({ preventDefault }));

    expect(preventDefault).toHaveBeenCalledOnce();
    expect(await screen.findByRole("dialog", { name: useI18nStore.getState().t.closeUnsavedTitle })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalledOnce());
    expect(useLrcStore.getState().doc.lines[0].text).toBe("Unsaved");
  });

  it("removes the recovery snapshot when the user discards changes while closing", async () => {
    render(<App />);
    act(() => useLrcStore.getState().loadFromRawText("[00:01.00]Disposable draft"));
    fireEvent(window, new Event("pagehide"));
    expect(loadRecoverySnapshot()?.doc.lines[0].text).toBe("Disposable draft");

    act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
    const dialog = await screen.findByRole("dialog", { name: useI18nStore.getState().t.closeUnsavedTitle });
    fireEvent.click(within(dialog).getByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalledOnce());

    expect(loadRecoverySnapshot()).toBeNull();
    cleanup();
    expect(loadRecoverySnapshot()).toBeNull();
  });

  it("routes native app-menu Quit through the unsaved-close confirmation", async () => {
    resetLrc({ isDirty: true, doc: { ...defaultDocument(), lines: [{ id: "1", text: "Unsaved", timestamp: 1 }] } });
    render(<App />);
    const requestQuit = appMenuHandlers.current?.quit;
    expect(requestQuit).toBeTypeOf("function");

    act(() => requestQuit?.());
    const dialog = await screen.findByRole("dialog", { name: useI18nStore.getState().t.closeUnsavedTitle });
    fireEvent.click(within(dialog).getByRole("button", { name: useI18nStore.getState().t.confirmNewCancel }));
    expect(closeWindow).not.toHaveBeenCalled();
    expect(exitApplication).not.toHaveBeenCalled();
    expect(useLrcStore.getState().isDirty).toBe(true);

    act(() => requestQuit?.());
    const secondDialog = await screen.findByRole("dialog", { name: useI18nStore.getState().t.closeUnsavedTitle });
    fireEvent.click(within(secondDialog).getByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
    await waitFor(() => expect(exitApplication).toHaveBeenCalledOnce());
    expect(exitApplication).toHaveBeenCalledWith(0);
    expect(closeWindow).not.toHaveBeenCalled();
    expect(useLrcStore.getState().doc.lines[0].text).toBe("Unsaved");
  });

  it("exits immediately from the native app menu when the document is clean", async () => {
    resetLrc({ isDirty: false });
    render(<App />);
    act(() => appMenuHandlers.current?.quit?.());
    await waitFor(() => expect(exitApplication).toHaveBeenCalledOnce());
    expect(exitApplication).toHaveBeenCalledWith(0);
    expect(closeWindow).not.toHaveBeenCalled();
  });

  it("saves a dirty document before exiting from the native app menu", async () => {
    resetLrc({
      isDirty: true,
      lrcPath: "/tmp/current.lrc",
      doc: { ...defaultDocument(), lines: [{ id: "1", text: "Unsaved", timestamp: 1 }] },
    });
    render(<App />);
    act(() => appMenuHandlers.current?.quit?.());
    const dialog = await screen.findByRole("dialog", { name: useI18nStore.getState().t.closeUnsavedTitle });
    fireEvent.click(within(dialog).getByRole("button", { name: useI18nStore.getState().t.save }));

    await waitFor(() => expect(exitApplication).toHaveBeenCalledOnce());
    expect(exitApplication).toHaveBeenCalledWith(0);
    expect(closeWindow).not.toHaveBeenCalled();
    expect(useLrcStore.getState().isDirty).toBe(false);
  });

  it("saves a dirty document before closing when requested", async () => {
    resetLrc({
      isDirty: true,
      lrcPath: "/tmp/current.lrc",
      doc: { ...defaultDocument(), lines: [{ id: "1", text: "Unsaved", timestamp: 1 }] },
    });
    render(<App />);
    await waitFor(() => expect(closeRequestedHandler.current).toBeTypeOf("function"));
    act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
    const dialog = await screen.findByRole("dialog", { name: useI18nStore.getState().t.closeUnsavedTitle });
    fireEvent.click(within(dialog).getByRole("button", { name: useI18nStore.getState().t.save }));

    await waitFor(() => expect(closeWindow).toHaveBeenCalledOnce());
    expect(useLrcStore.getState().isDirty).toBe(false);
  });

  it("keeps a dirty document and restores the close guard when closing is rejected", async () => {
    resetLrc({ isDirty: true, doc: { ...defaultDocument(), lines: [{ id: "1", text: "Unsaved", timestamp: 1 }] } });
    closeWindow.mockRejectedValueOnce(new Error("close rejected"));
    render(<App />);
    await waitFor(() => expect(closeRequestedHandler.current).toBeTypeOf("function"));

    act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
    fireEvent.click(await screen.findByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));

    expect(await screen.findByText(useI18nStore.getState().t.toast.runtimeFailed)).toBeTruthy();
    expect(useLrcStore.getState().doc.lines[0].text).toBe("Unsaved");
    expect(useLrcStore.getState().isDirty).toBe(true);
    expect(closeWindow).toHaveBeenCalledOnce();

    const preventDefault = vi.fn();
    act(() => closeRequestedHandler.current?.({ preventDefault }));
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(await screen.findByRole("dialog", { name: useI18nStore.getState().t.closeUnsavedTitle })).toBeTruthy();
  });

  it("keeps the unsaved-close prompt open for an unrelated runtime error", async () => {
    resetLrc({ isDirty: true, doc: { ...defaultDocument(), lines: [{ id: "1", text: "Unsaved", timestamp: 1 }] } });
    render(<App />);
    await waitFor(() => expect(closeRequestedHandler.current).toBeTypeOf("function"));
    const preventDefault = vi.fn();
    act(() => closeRequestedHandler.current?.({ preventDefault }));
    const prompt = await screen.findByRole("dialog", { name: useI18nStore.getState().t.closeUnsavedTitle });

    fireEvent(window, new CustomEvent("lyrical-runtime-error", { detail: "unrelated background error" }));

    expect(await screen.findByText(useI18nStore.getState().t.toast.runtimeFailed)).toBeTruthy();
    expect(screen.getByRole("dialog", { name: useI18nStore.getState().t.closeUnsavedTitle })).toBe(prompt);
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(closeWindow).not.toHaveBeenCalled();
    expect(useLrcStore.getState().doc.lines[0].text).toBe("Unsaved");
    expect(useLrcStore.getState().isDirty).toBe(true);
  });
});

describe("App window chrome", () => {
  beforeEach(() => {
    localStorage.clear();
    resetLrc();
    startDragging.mockClear();
  });

  afterEach(cleanup);

  it("starts a native window drag from the blank toolbar area", () => {
    render(<App />);

    fireEvent.pointerDown(screen.getByRole("banner"), { button: 0 });

    expect(startDragging).toHaveBeenCalledTimes(1);
  });

  it("keeps toolbar buttons interactive instead of starting a window drag", () => {
    render(<App />);

    fireEvent.pointerDown(screen.getByRole("button", { name: `${useI18nStore.getState().t.newFileTitle}, ${useI18nStore.getState().t.modeSelect}` }), { button: 0 });

    expect(startDragging).not.toHaveBeenCalled();
  });
});


import { saveRecoverySnapshot, loadRecoverySnapshot, recoveryValueForDiscard } from "./utils/recovery";
import { useSettingsPersistenceStore } from "./stores/useSettingsStore";

// These exercise the actual startup effects and persisted bytes, not a mocked recovery hook.
describe("App — recovery lifecycle", () => {
  beforeEach(() => {
    localStorage.clear();
    resetLrc();
    tauriMode.current = false;
    useSettingsStore.setState({ autoCheckUpdate: false, autoSave: false, spotifyMode: false, deviceMode: false });
    useToastStore.setState({ toasts: [] });
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
    closeWindow.mockReset().mockResolvedValue(undefined);
    exitApplication.mockReset().mockResolvedValue(undefined);
    tauriMode.current = false;
    invokeMock.mockReset().mockResolvedValue(undefined);
  });
  const snapshot = (withLines = true) => {
    const doc = defaultDocument();
    doc.metadata.title = "Recovered title";
    if (withLines) doc.lines = [{ id: "1", text: "Recovered lyric", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, null, null)).toBe(true);
    return doc;
  };
  it("retains persisted recovery while awaiting a decision across remounts", () => {
    const doc = snapshot();
    const first = render(<App />);
    expect(loadRecoverySnapshot()?.doc).toEqual(doc);
    first.unmount();
    render(<App />);
    expect(screen.getByText(useI18nStore.getState().t.recovery.title)).toBeTruthy();
    expect(loadRecoverySnapshot()?.doc).toEqual(doc);
  });
  it("records a startup discard before removing the recovery candidate", async () => {
    const doc = snapshot();
    const key = loadRecoverySnapshot()!.storageKey!;
    let finish!: (id: string) => void;
    const pending = new Promise<string>((resolve) => { finish = resolve; });
    tauriMode.current = true;
    invokeMock.mockImplementation((command: unknown) => command === "record_recovery_discard" ? pending : Promise.resolve(undefined));
    render(<App />);
    fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.discard));
    await waitFor(() => expect(invokeMock).toHaveBeenCalledWith("record_recovery_discard", expect.objectContaining({ entries: expect.arrayContaining([expect.objectContaining({ key })]) })));
    expect(loadRecoverySnapshot()?.doc).toEqual(doc);
    expect(screen.getByRole("dialog", { name: useI18nStore.getState().t.recovery.title })).toBeTruthy();
    await waitFor(() => expect(closeRequestedHandler.current).toBeTypeOf("function"));
    const preventDefault = vi.fn();
    act(() => closeRequestedHandler.current?.({ preventDefault }));
    act(() => appMenuHandlers.current?.quit?.());
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(closeWindow).not.toHaveBeenCalled();
    expect(exitApplication).not.toHaveBeenCalled();
    const id = (invokeMock.mock.calls.find(([command]) => command === "record_recovery_discard")![1] as { id: string }).id;
    await act(async () => finish(id));
    await waitFor(() => expect(localStorage.getItem(key)).toBeNull());
    expect(screen.queryByRole("dialog", { name: useI18nStore.getState().t.recovery.title })).toBeNull();
  });
  it("marks both the previous and replacement current-session snapshots before close discard", async () => {
    tauriMode.current = true;
    const stale = defaultDocument();
    stale.metadata.title = "Earlier same-window copy";
    expect(saveRecoverySnapshot(stale, null, null)).toBe(true);
    const previousCurrent = recoveryValueForDiscard()!;
    const recovered = defaultDocument();
    recovered.metadata.title = "Previous-window recovery";
    recovered.lines = [{ id: "recovered", text: "Original", timestamp: 1 }];
    expect(saveRecoverySnapshot(recovered, null, null, null, null, "previous-window-instance")).toBe(true);
    invokeMock.mockImplementation((command: unknown, args?: unknown) => command === "record_recovery_discard"
      ? Promise.resolve((args as { id: string }).id)
      : Promise.resolve(undefined));

    render(<App />);
    fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
    act(() => useLrcStore.getState().updateLine("recovered", { text: "Latest edit" }));
    await waitFor(() => expect(closeRequestedHandler.current).toBeTypeOf("function"));
    act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
    fireEvent.click(await screen.findByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));

    await waitFor(() => expect(invokeMock).toHaveBeenCalledWith("record_recovery_discard", expect.anything()));
    const entries = (invokeMock.mock.calls.find(([command]) => command === "record_recovery_discard")![1] as {
      entries: { key: string; value: string }[];
    }).entries;
    expect(entries).toContainEqual(previousCurrent);
    const priorCurrentVersions = entries.filter((entry) => entry.key === previousCurrent.key);
    expect(priorCurrentVersions).toHaveLength(2);
    expect(new Set(priorCurrentVersions.map((entry) => entry.value)).size).toBe(2);
  });
  it("keeps the startup recovery visible if its discard marker cannot be written", async () => {
    const doc = snapshot();
    const key = loadRecoverySnapshot()!.storageKey!;
    const raw = localStorage.getItem(key);
    tauriMode.current = true;
    invokeMock.mockImplementation((command: unknown) => command === "record_recovery_discard" ? Promise.reject(new Error("write failed")) : Promise.resolve(undefined));
    render(<App />);
    fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.discard));
    expect(await screen.findByText(useI18nStore.getState().t.recovery.discardFailed)).toBeTruthy();
    expect(screen.getByRole("dialog", { name: useI18nStore.getState().t.recovery.title })).toBeTruthy();
    expect(localStorage.getItem(key)).toBe(raw);
    expect(loadRecoverySnapshot()?.doc).toEqual(doc);
    expect(invokeMock).toHaveBeenCalledWith("remove_recovery_discard", expect.anything());
  });
  it("preserves a candidate changed in another window while the startup discard is pending", async () => {
    const doc = defaultDocument();
    doc.lines = [{ id: "other", text: "Original", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, null, null, null, null, "other-window")).toBe(true);
    const key = loadRecoverySnapshot()!.storageKey!;
    let finish!: (id: string) => void;
    const pending = new Promise<string>((resolve) => { finish = resolve; });
    tauriMode.current = true;
    invokeMock.mockImplementation((command: unknown) => command === "record_recovery_discard" ? pending : Promise.resolve(undefined));
    render(<App />);
    fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.discard));
    await waitFor(() => expect(invokeMock).toHaveBeenCalledWith("record_recovery_discard", expect.anything()));
    const changed = JSON.parse(localStorage.getItem(key)!);
    changed.doc.lines[0].text = "Changed in another window";
    const changedRaw = JSON.stringify(changed);
    localStorage.setItem(key, changedRaw);
    const id = (invokeMock.mock.calls.find(([command]) => command === "record_recovery_discard")![1] as { id: string }).id;
    await act(async () => finish(id));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: useI18nStore.getState().t.recovery.title })).toBeNull());
    expect(localStorage.getItem(key)).toBe(changedRaw);
  });
  it("offers metadata-only recovery", () => {
    const doc = snapshot(false);
    render(<App />);
    expect(screen.getByText(useI18nStore.getState().t.recovery.title)).toBeTruthy();
    expect(loadRecoverySnapshot()?.doc).toEqual(doc);
  });
  it("defers a native audio drop until recovery is decided, then checks replacement against restored audio", async () => {
    const doc = defaultDocument();
    expect(saveRecoverySnapshot(doc, null, "/music/recovered.mp3")).toBe(true);
    const setAudioPathSpy = vi.spyOn(useLrcStore.getState(), "setAudioPath");
    const user = userEvent.setup();
    render(<App />);

    dragDropHandler.current?.({ payload: { type: "drop", paths: ["/music/new.mp3"] } });
    expect(useLrcStore.getState().audioPath).toBeNull();
    expect(setAudioPathSpy).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: useI18nStore.getState().t.recovery.title })).toBeTruthy();

    await user.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
    expect(useLrcStore.getState().audioPath).toBe("/music/recovered.mp3");
    expect(await screen.findByText("작업 중인 오디오가 있습니다. 새 오디오로 교체하시겠습니까?")).toBeTruthy();
    expect(setAudioPathSpy).not.toHaveBeenCalledWith("/music/new.mp3");

    await user.click(screen.getByText("교체"));
    expect(setAudioPathSpy).toHaveBeenCalledWith("/music/new.mp3");
  });
  it("does not delete an invalid legacy recovery record on a clean startup", () => {
    const key = "lyrical-sync-recovery";
    const raw = JSON.stringify({ doc: defaultDocument(), lrcPath: null, audioPath: null });
    localStorage.setItem(key, raw);

    render(<App />);

    expect(loadRecoverySnapshot()).toBeNull();
    expect(localStorage.getItem(key)).toBe(raw);
  });
  it("retains a durable copy immediately after restoring", () => {
    const doc = snapshot();
    render(<App />);
    fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
    expect(useLrcStore.getState().doc.metadata.title).toBe(doc.metadata.title);
    expect(useLrcStore.getState().isDirty).toBe(true);
    expect(screen.queryByRole("dialog", { name: useI18nStore.getState().t.recovery.title })).toBeNull();
    expect(loadRecoverySnapshot()?.doc.metadata.title).toBe(doc.metadata.title);
  });
  it("records a restored snapshot before removing it after an explicit save", async () => {
    const doc = defaultDocument();
    doc.lines = [{ id: "draft", text: "Saved", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, "/tmp/recovery.lrc", null, null, null, "previous-save")).toBe(true);
    const oldKey = loadRecoverySnapshot()!.storageKey!;
    let finish!: (id: string) => void;
    const pending = new Promise<string>((resolve) => { finish = resolve; });
    tauriMode.current = true;
    invokeMock.mockImplementation((command: unknown) => command === "record_recovery_discard" ? pending : Promise.resolve(undefined));
    const originalSave = useLrcStore.getState().saveLrc;
    try {
      render(<App />);
      fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
      useLrcStore.setState({ saveLrc: async () => { useLrcStore.setState({ isDirty: false }); return true; } });
      clickHeaderAction(useI18nStore.getState().t.save);
      await waitFor(() => expect(invokeMock).toHaveBeenCalledWith("record_recovery_discard", expect.objectContaining({ entries: expect.arrayContaining([expect.objectContaining({ key: oldKey })]) })));
      expect(localStorage.getItem(oldKey)).not.toBeNull();
      const markerId = (invokeMock.mock.calls.find(([command]) => command === "record_recovery_discard")![1] as { id: string }).id;
      await act(async () => finish(markerId));
      await waitFor(() => expect(localStorage.getItem(oldKey)).toBeNull());
    } finally {
      useLrcStore.setState({ saveLrc: originalSave });
    }
  });
  it("removes the restored and current snapshots when discarding a recovered document", async () => {
    const other = defaultDocument();
    other.lines = [{ id: "other", text: "Other window", timestamp: 1 }];
    expect(saveRecoverySnapshot(other, null, null, null, null, "other-window")).toBe(true);
    const otherKey = "lyrical-sync-recovery:other-window";
    const otherSnapshot = JSON.parse(localStorage.getItem(otherKey)!);
    otherSnapshot.savedAt = 1;
    localStorage.setItem(otherKey, JSON.stringify(otherSnapshot));
    const doc = defaultDocument();
    doc.lines = [{ id: "recovered", text: "Recovered draft", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, null, null, null, null, "previous-app-instance")).toBe(true);
    const previousKey = loadRecoverySnapshot()!.storageKey!;
    closeWindow.mockReset().mockResolvedValue(undefined);
    closeRequestedHandler.current = null;
    render(<App />);
    fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
    act(() => useLrcStore.getState().updateLine(useLrcStore.getState().doc.lines[0].id, { text: "Latest edit" }));
    fireEvent(window, new Event("pagehide"));
    const currentKey = loadRecoverySnapshot()!.storageKey!;
    expect(currentKey).not.toBe(previousKey);
    await waitFor(() => expect(closeRequestedHandler.current).toBeTypeOf("function"));
    act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
    fireEvent.click(await screen.findByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalledOnce());
    expect(localStorage.getItem(previousKey)).toBeNull();
    expect(localStorage.getItem(currentKey)).toBeNull();
    expect(JSON.parse(localStorage.getItem(otherKey)!).doc.lines[0].text).toBe("Other window");
  });
  it("waits for the durable discard journal before deleting recovery data or closing", async () => {
    const doc = defaultDocument();
    doc.lines = [{ id: "draft", text: "Unsaved", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, null, null, null, null, "previous-app-instance")).toBe(true);
    const oldKey = loadRecoverySnapshot()!.storageKey!;
    let complete!: (value: string) => void;
    const pending = new Promise<string>((resolve) => { complete = resolve; });
    tauriMode.current = true;
    invokeMock.mockImplementation((command: unknown) => command === "record_recovery_discard" ? pending : Promise.resolve(undefined));
    closeWindow.mockReset().mockResolvedValue(undefined);
    render(<App />);
    fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
    await waitFor(() => expect(closeRequestedHandler.current).toBeTypeOf("function"));
    act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
    fireEvent.click(await screen.findByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
    await waitFor(() => expect(invokeMock).toHaveBeenCalledWith("record_recovery_discard", expect.objectContaining({ entries: expect.arrayContaining([expect.objectContaining({ key: oldKey })]) })));
    expect(localStorage.getItem(oldKey)).not.toBeNull();
    expect(closeWindow).not.toHaveBeenCalled();
    const journalCall = invokeMock.mock.calls.find(([command]) => command === "record_recovery_discard");
    const journalId = (journalCall?.[1] as { id: string }).id;
    await act(async () => complete(journalId));
    await waitFor(() => expect(closeWindow).toHaveBeenCalledOnce());
    expect(localStorage.getItem(oldKey)).toBeNull();
  });
  it("keeps newer edits when the document changes while the discard marker is being written", async () => {
    const doc = defaultDocument();
    doc.lines = [{ id: "draft", text: "Original", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, null, null, null, null, "previous-app-instance")).toBe(true);
    let finish!: (id: string) => void;
    const pending = new Promise<string>((resolve) => { finish = resolve; });
    tauriMode.current = true;
    invokeMock.mockImplementation((command: unknown) => command === "record_recovery_discard" ? pending : Promise.resolve(undefined));
    closeWindow.mockReset().mockResolvedValue(undefined);
    render(<App />);
    fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
    await waitFor(() => expect(closeRequestedHandler.current).toBeTypeOf("function"));
    act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
    fireEvent.click(await screen.findByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
    await waitFor(() => expect(invokeMock).toHaveBeenCalledWith("record_recovery_discard", expect.anything()));
    const call = invokeMock.mock.calls.find(([command]) => command === "record_recovery_discard")!;
    const markerId = (call[1] as { id: string }).id;
    act(() => useLrcStore.getState().updateLine(useLrcStore.getState().doc.lines[0].id, { text: "Newer edit" }));
    await act(async () => finish(markerId));
    await waitFor(() => expect(invokeMock).toHaveBeenCalledWith("remove_recovery_discard", { id: markerId }));
    expect(closeWindow).not.toHaveBeenCalled();
    expect(useLrcStore.getState().doc.lines[0].text).toBe("Newer edit");
    expect(loadRecoverySnapshot()?.doc.lines[0].text).toBe("Newer edit");
  });
  it("does not close a replacement document while an older discard marker is pending", async () => {
    const doc = defaultDocument();
    doc.lines = [{ id: "draft", text: "Original", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, null, null, null, null, "previous-app-instance")).toBe(true);
    let finish!: (id: string) => void;
    const pending = new Promise<string>((resolve) => { finish = resolve; });
    tauriMode.current = true;
    invokeMock.mockImplementation((command: unknown) => command === "record_recovery_discard" ? pending : Promise.resolve(undefined));
    closeWindow.mockReset().mockResolvedValue(undefined);
    render(<App />);
    fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
    await waitFor(() => expect(closeRequestedHandler.current).toBeTypeOf("function"));
    act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
    fireEvent.click(await screen.findByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
    await waitFor(() => expect(invokeMock).toHaveBeenCalledWith("record_recovery_discard", expect.anything()));
    const markerId = (invokeMock.mock.calls.find(([command]) => command === "record_recovery_discard")![1] as { id: string }).id;
    act(() => {
      useLrcStore.getState().newLrc();
      useLrcStore.getState().addLine();
      useLrcStore.getState().updateLine(useLrcStore.getState().doc.lines[0].id, { text: "Replacement" });
    });
    await act(async () => finish(markerId));
    await waitFor(() => expect(invokeMock).toHaveBeenCalledWith("remove_recovery_discard", { id: markerId }));
    expect(closeWindow).not.toHaveBeenCalled();
    expect(useLrcStore.getState().doc.lines[0].text).toBe("Replacement");
    expect(loadRecoverySnapshot()?.doc.lines[0].text).toBe("Replacement");
  });
  it("keeps a recovered document open when writing the durable discard journal fails", async () => {
    const doc = defaultDocument();
    doc.lines = [{ id: "draft", text: "Keep this", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, null, null, null, null, "previous-app-instance")).toBe(true);
    const oldKey = loadRecoverySnapshot()!.storageKey!;
    tauriMode.current = true;
    invokeMock.mockImplementation((command: unknown) => command === "record_recovery_discard" ? Promise.reject(new Error("disk unavailable")) : Promise.resolve(undefined));
    closeWindow.mockReset().mockResolvedValue(undefined);
    render(<App />);
    fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
    await waitFor(() => expect(closeRequestedHandler.current).toBeTypeOf("function"));
    act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
    fireEvent.click(await screen.findByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
    expect(await screen.findByText(useI18nStore.getState().t.recovery.discardFailed)).toBeTruthy();
    expect(localStorage.getItem(oldKey)).not.toBeNull();
    expect(useLrcStore.getState().doc.lines[0].text).toBe("Keep this");
    expect(closeWindow).not.toHaveBeenCalled();
  });
  it("rolls back a durable discard decision if the native window cannot close", async () => {
    const doc = defaultDocument();
    doc.lines = [{ id: "draft", text: "Keep this", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, null, null, null, null, "previous-app-instance")).toBe(true);
    tauriMode.current = true;
    invokeMock.mockImplementation((command: unknown, args: unknown) => {
      if (command === "record_recovery_discard") return Promise.resolve((args as { id: string }).id);
      return Promise.resolve(undefined);
    });
    closeWindow.mockReset().mockRejectedValueOnce(new Error("close failed"));
    render(<App />);
    fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
    await waitFor(() => expect(closeRequestedHandler.current).toBeTypeOf("function"));
    act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
    fireEvent.click(await screen.findByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
    expect(await screen.findByText(useI18nStore.getState().t.toast.runtimeFailed)).toBeTruthy();
    await waitFor(() => expect(invokeMock).toHaveBeenCalledWith("remove_recovery_discard", expect.objectContaining({ id: expect.any(String) })));
    await waitFor(() => expect(loadRecoverySnapshot()?.doc.lines[0].text).toBe("Keep this"));
    expect(useLrcStore.getState().isDirty).toBe(true);
  });
  it("keeps an unmarked backup if rollback fails and includes it in the next discard", async () => {
    const doc = defaultDocument();
    doc.lines = [{ id: "draft", text: "Keep this", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, null, null, null, null, "previous-app-instance")).toBe(true);
    tauriMode.current = true;
    let rollbackAttempts = 0;
    invokeMock.mockImplementation((command: unknown, args: unknown) => {
      if (command === "record_recovery_discard") return Promise.resolve((args as { id: string }).id);
      if (command === "remove_recovery_discard" && rollbackAttempts++ === 0) return Promise.reject(new Error("rollback failed"));
      return Promise.resolve(undefined);
    });
    closeWindow.mockReset().mockRejectedValueOnce(new Error("close failed")).mockResolvedValueOnce(undefined);
    render(<App />);
    fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
    await waitFor(() => expect(closeRequestedHandler.current).toBeTypeOf("function"));
    act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
    fireEvent.click(await screen.findByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
    await waitFor(() => expect(rollbackAttempts).toBe(1));
    const firstCall = invokeMock.mock.calls.find(([command]) => command === "record_recovery_discard")!;
    const firstEntries = (firstCall[1] as { entries: { key: string }[] }).entries;
    const unmarked = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
      .find((key) => key?.startsWith("lyrical-sync-recovery:") && !firstEntries.some((entry) => entry.key === key));
    expect(unmarked).toBeTruthy();
    act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
    fireEvent.click(await screen.findByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalledTimes(2));
    const journalCalls = invokeMock.mock.calls.filter(([command]) => command === "record_recovery_discard");
    expect((journalCalls[1][1] as { entries: { key: string }[] }).entries.some((entry) => entry.key === unmarked)).toBe(true);
    expect(localStorage.getItem(unmarked!)).toBeNull();
  });
  it("preserves a previous document's safety copy when discarding a replacement document", async () => {
    const doc = defaultDocument();
    doc.lines = [{ id: "draft", text: "First document", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, null, null, null, null, "previous-app-instance")).toBe(true);
    tauriMode.current = true;
    invokeMock.mockImplementation((command: unknown, args: unknown) => {
      if (command === "record_recovery_discard") return Promise.resolve((args as { id: string }).id);
      if (command === "remove_recovery_discard") return Promise.reject(new Error("rollback failed"));
      return Promise.resolve(undefined);
    });
    closeWindow.mockReset().mockRejectedValueOnce(new Error("close failed")).mockResolvedValueOnce(undefined);
    render(<App />);
    fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
    await waitFor(() => expect(closeRequestedHandler.current).toBeTypeOf("function"));
    act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
    fireEvent.click(await screen.findByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
    await waitFor(() => expect(invokeMock).toHaveBeenCalledWith("remove_recovery_discard", expect.anything()));
    const firstEntries = (invokeMock.mock.calls.find(([cmd]) => cmd === "record_recovery_discard")![1] as { entries: { key: string }[] }).entries;
    const safetyKey = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
      .find((key) => key?.startsWith("lyrical-sync-recovery:") && !firstEntries.some((entry) => entry.key === key));
    expect(safetyKey).toBeTruthy();
    const safetyValue = localStorage.getItem(safetyKey!);
    act(() => {
      useLrcStore.getState().newLrc();
      useLrcStore.getState().addLine();
      useLrcStore.getState().updateLine(useLrcStore.getState().doc.lines[0].id, { text: "Replacement" });
    });
    act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
    fireEvent.click(await screen.findByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalledTimes(2));
    const calls = invokeMock.mock.calls.filter(([cmd]) => cmd === "record_recovery_discard");
    expect((calls[1][1] as { entries: { key: string }[] }).entries.some((entry) => entry.key === safetyKey)).toBe(false);
    expect(localStorage.getItem(safetyKey!)).toBe(safetyValue);
  });
  it.each(["manual", "automatic"] as const)("clears the failed-discard safety copy after a %s save of the same document", async (mode) => {
    const doc = defaultDocument();
    doc.lines = [{ id: "draft", text: "Saved draft", timestamp: 1 }];
    const other = defaultDocument();
    other.lines = [{ id: "other", text: "Another window", timestamp: 2 }];
    expect(saveRecoverySnapshot(other, null, null, null, null, "other-window")).toBe(true);
    expect(saveRecoverySnapshot(doc, "/tmp/recovery.lrc", null, null, null, "previous-app-instance")).toBe(true);
    const otherKey = "lyrical-sync-recovery:other-window";
    const otherValue = localStorage.getItem(otherKey);
    tauriMode.current = true;
    invokeMock.mockImplementation((command: unknown, args: unknown) => {
      if (command === "record_recovery_discard") return Promise.resolve((args as { id: string }).id);
      if (command === "remove_recovery_discard") return Promise.reject(new Error("rollback failed"));
      return Promise.resolve(undefined);
    });
    closeWindow.mockReset().mockRejectedValueOnce(new Error("close failed"));
    const originalSave = useLrcStore.getState().saveLrc;
    try {
      render(<App />);
      fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
      await waitFor(() => expect(closeRequestedHandler.current).toBeTypeOf("function"));
      act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
      fireEvent.click(await screen.findByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
      await waitFor(() => expect(invokeMock).toHaveBeenCalledWith("remove_recovery_discard", expect.anything()));
      await waitFor(() => expect(useLrcStore.getState().isDirty).toBe(true));
      const marked = (invokeMock.mock.calls.find(([cmd]) => cmd === "record_recovery_discard")![1] as { entries: { key: string }[] }).entries;
      const safetyKey = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
        .find((key) => key?.startsWith("lyrical-sync-recovery:") && key !== otherKey && !marked.some((entry) => entry.key === key));
      expect(safetyKey).toBeTruthy();
      useLrcStore.setState({ saveLrc: async () => { useLrcStore.setState({ isDirty: false }); return true; } });
      if (mode === "manual") clickHeaderAction(useI18nStore.getState().t.save);
      else act(() => useSettingsStore.setState({ autoSave: true }));
      await waitFor(() => expect(localStorage.getItem(safetyKey!)).toBeNull(), { timeout: 4000 });
      expect(localStorage.getItem(otherKey)).toBe(otherValue);
    } finally {
      useLrcStore.setState({ saveLrc: originalSave });
    }
  });
  it("retains the safety copy and reports an error if its saved-document marker fails", async () => {
    const doc = defaultDocument();
    doc.lines = [{ id: "draft", text: "Saved draft", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, "/tmp/recovery.lrc", null, null, null, "previous-app-instance")).toBe(true);
    tauriMode.current = true;
    let records = 0;
    invokeMock.mockImplementation((command: unknown, args: unknown) => {
      if (command === "record_recovery_discard") {
        records++;
        return records === 1 ? Promise.resolve((args as { id: string }).id) : Promise.reject(new Error("marker write failed"));
      }
      if (command === "remove_recovery_discard") return Promise.reject(new Error("rollback failed"));
      return Promise.resolve(undefined);
    });
    closeWindow.mockReset().mockRejectedValueOnce(new Error("close failed"));
    const originalSave = useLrcStore.getState().saveLrc;
    try {
      render(<App />);
      fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
      await waitFor(() => expect(closeRequestedHandler.current).toBeTypeOf("function"));
      act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
      fireEvent.click(await screen.findByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
      await waitFor(() => expect(invokeMock).toHaveBeenCalledWith("remove_recovery_discard", expect.anything()));
      const marked = (invokeMock.mock.calls.find(([cmd]) => cmd === "record_recovery_discard")![1] as { entries: { key: string }[] }).entries;
      const safetyKey = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
        .find((key) => key?.startsWith("lyrical-sync-recovery:") && !marked.some((entry) => entry.key === key));
      expect(safetyKey).toBeTruthy();
      const savedBackup = localStorage.getItem(safetyKey!);
      useLrcStore.setState({ saveLrc: async () => { useLrcStore.setState({ isDirty: false }); return true; } });
      clickHeaderAction(useI18nStore.getState().t.save);
      await waitFor(() => expect(records).toBe(2));
      expect(localStorage.getItem(safetyKey!)).toBe(savedBackup);
      expect(useToastStore.getState().toasts.some((item) => item.message === useI18nStore.getState().t.recovery.discardFailed)).toBe(true);
    } finally {
      useLrcStore.setState({ saveLrc: originalSave });
    }
  });
  it("preserves a restored snapshot changed by another window before discard", async () => {
    const doc = defaultDocument();
    doc.lines = [{ id: "recovered", text: "Original", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, null, null, null, null, "previous-app-instance")).toBe(true);
    const previousKey = loadRecoverySnapshot()!.storageKey!;
    closeWindow.mockReset().mockResolvedValue(undefined);
    closeRequestedHandler.current = null;
    render(<App />);
    fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
    const changed = JSON.parse(localStorage.getItem(previousKey)!);
    changed.doc.lines[0].text = "Another window's update";
    localStorage.setItem(previousKey, JSON.stringify(changed));
    await waitFor(() => expect(closeRequestedHandler.current).toBeTypeOf("function"));
    act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
    fireEvent.click(await screen.findByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalledOnce());
    expect(JSON.parse(localStorage.getItem(previousKey)!).doc.lines[0].text).toBe("Another window's update");
  });
  it("removes a restored legacy-key snapshot on explicit discard", async () => {
    const doc = defaultDocument();
    doc.lines = [{ id: "legacy", text: "Legacy draft", timestamp: 1 }];
    localStorage.setItem("lyrical-sync-recovery", JSON.stringify({ doc, lrcPath: null, audioPath: null, savedAt: Date.now() }));
    closeWindow.mockReset().mockResolvedValue(undefined);
    closeRequestedHandler.current = null;
    render(<App />);
    fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
    await waitFor(() => expect(closeRequestedHandler.current).toBeTypeOf("function"));
    act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
    fireEvent.click(await screen.findByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalledOnce());
    expect(localStorage.getItem("lyrical-sync-recovery")).toBeNull();
    expect(loadRecoverySnapshot()).toBeNull();
  });
  it("keeps the latest recovered edits if removing the previous snapshot fails", async () => {
    const { storage, restore } = installMemoryLocalStorage();
    const doc = defaultDocument();
    doc.lines = [{ id: "recovered", text: "Original", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, null, null, null, null, "previous-app-instance")).toBe(true);
    const previousKey = loadRecoverySnapshot()!.storageKey!;
    const removeItem = storage.removeItem.bind(storage);
    const removeSpy = vi.spyOn(storage, "removeItem").mockImplementation((key) => {
      if (key === previousKey) throw new Error("storage unavailable");
      removeItem(key);
    });
    closeWindow.mockReset().mockResolvedValue(undefined);
    closeRequestedHandler.current = null;
    try {
      render(<App />);
      fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
      act(() => useLrcStore.getState().updateLine(useLrcStore.getState().doc.lines[0].id, { text: "Latest edit" }));
      await waitFor(() => expect(closeRequestedHandler.current).toBeTypeOf("function"));
      act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
      fireEvent.click(await screen.findByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
      expect(closeWindow).not.toHaveBeenCalled();
      expect(screen.getByRole("dialog", { name: useI18nStore.getState().t.closeUnsavedTitle })).toBeTruthy();
      expect(loadRecoverySnapshot()?.doc.lines[0].text).toBe("Latest edit");
      expect(JSON.parse(storage.getItem(previousKey)!).doc.lines[0].text).toBe("Original");
      removeSpy.mockRestore();
      fireEvent.click(screen.getByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
      await waitFor(() => expect(closeWindow).toHaveBeenCalledOnce());
      expect(loadRecoverySnapshot()).toBeNull();
    } finally { cleanup(); restore(); }
  });
  it("keeps the original recovered snapshot if a current backup cannot be written", async () => {
    const { storage, restore } = installMemoryLocalStorage();
    const doc = defaultDocument();
    doc.lines = [{ id: "recovered", text: "Original", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, null, null, null, null, "previous-app-instance")).toBe(true);
    const previousKey = loadRecoverySnapshot()!.storageKey!;
    const setItem = storage.setItem.bind(storage);
    closeWindow.mockReset().mockResolvedValue(undefined);
    closeRequestedHandler.current = null;
    try {
      render(<App />);
      fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
      act(() => useLrcStore.getState().updateLine(useLrcStore.getState().doc.lines[0].id, { text: "Latest edit" }));
      vi.spyOn(storage, "setItem").mockImplementation((key, value) => {
        if (key.startsWith("lyrical-sync-recovery:") && key !== previousKey) throw new Error("storage unavailable");
        setItem(key, value);
      });
      await waitFor(() => expect(closeRequestedHandler.current).toBeTypeOf("function"));
      act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
      fireEvent.click(await screen.findByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
      expect(closeWindow).not.toHaveBeenCalled();
      expect(screen.getByRole("dialog", { name: useI18nStore.getState().t.closeUnsavedTitle })).toBeTruthy();
      expect(screen.getByText(useI18nStore.getState().t.toast.recoveryFailed)).toBeTruthy();
      expect(JSON.parse(storage.getItem(previousKey)!).doc.lines[0].text).toBe("Original");
      expect(useLrcStore.getState().doc.lines[0].text).toBe("Latest edit");
    } finally { cleanup(); restore(); }
  });
  it("keeps the current backup and permits retry when its removal fails", async () => {
    const { storage, restore } = installMemoryLocalStorage();
    const doc = defaultDocument();
    doc.lines = [{ id: "recovered", text: "Original", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, null, null, null, null, "previous-app-instance")).toBe(true);
    const previousKey = loadRecoverySnapshot()!.storageKey!;
    const removeItem = storage.removeItem.bind(storage);
    closeWindow.mockReset().mockResolvedValue(undefined);
    closeRequestedHandler.current = null;
    try {
      render(<App />);
      fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
      act(() => useLrcStore.getState().updateLine(useLrcStore.getState().doc.lines[0].id, { text: "Latest edit" }));
      const removeSpy = vi.spyOn(storage, "removeItem").mockImplementation((key) => {
        if (key.startsWith("lyrical-sync-recovery:") && key !== previousKey) throw new Error("storage unavailable");
        removeItem(key);
      });
      await waitFor(() => expect(closeRequestedHandler.current).toBeTypeOf("function"));
      act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
      fireEvent.click(await screen.findByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
      expect(closeWindow).not.toHaveBeenCalled();
      await waitFor(() => expect(storage.getItem(previousKey)).toBeNull());
      expect(loadRecoverySnapshot()?.doc.lines[0].text).toBe("Latest edit");
      removeSpy.mockRestore();
      fireEvent.click(screen.getByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
      await waitFor(() => expect(closeWindow).toHaveBeenCalledOnce());
      expect(loadRecoverySnapshot()).toBeNull();
    } finally { cleanup(); restore(); }
  });
  it("restores a recovery copy when closing a discarded recovered document fails", async () => {
    const doc = defaultDocument();
    doc.lines = [{ id: "recovered", text: "Original", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, null, null, null, null, "previous-app-instance")).toBe(true);
    closeWindow.mockReset().mockRejectedValueOnce(new Error("close failed"));
    closeRequestedHandler.current = null;
    render(<App />);
    fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
    act(() => useLrcStore.getState().updateLine(useLrcStore.getState().doc.lines[0].id, { text: "Latest edit" }));
    await waitFor(() => expect(closeRequestedHandler.current).toBeTypeOf("function"));
    act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
    fireEvent.click(await screen.findByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
    await waitFor(() => expect(screen.getByText(useI18nStore.getState().t.toast.runtimeFailed)).toBeTruthy());
    expect(useLrcStore.getState().isDirty).toBe(true);
    expect(loadRecoverySnapshot()?.doc.lines[0].text).toBe("Latest edit");
    await waitFor(() => expect(closeRequestedHandler.current).toBeTypeOf("function"));
    act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
    fireEvent.click(await screen.findByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
    await waitFor(() => expect(closeWindow).toHaveBeenCalledTimes(2));
    expect(loadRecoverySnapshot()).toBeNull();
  });
  it("clears the restored snapshot when discarding before application quit", async () => {
    const doc = defaultDocument();
    doc.lines = [{ id: "recovered", text: "Original", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, null, null, null, null, "previous-app-instance")).toBe(true);
    const previousKey = loadRecoverySnapshot()!.storageKey!;
    exitApplication.mockReset().mockResolvedValue(undefined);
    render(<App />);
    fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
    act(() => appMenuHandlers.current?.quit?.());
    fireEvent.click(await screen.findByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
    await waitFor(() => expect(exitApplication).toHaveBeenCalledOnce());
    expect(localStorage.getItem(previousKey)).toBeNull();
    expect(loadRecoverySnapshot()).toBeNull();
  });
  it("restores the latest recovery copy when application quit fails", async () => {
    const doc = defaultDocument();
    doc.lines = [{ id: "recovered", text: "Original", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, null, null, null, null, "previous-app-instance")).toBe(true);
    exitApplication.mockReset().mockRejectedValueOnce(new Error("quit failed"));
    render(<App />);
    fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
    act(() => useLrcStore.getState().updateLine(useLrcStore.getState().doc.lines[0].id, { text: "Latest edit" }));
    act(() => appMenuHandlers.current?.quit?.());
    fireEvent.click(await screen.findByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
    await waitFor(() => expect(screen.getByText(useI18nStore.getState().t.toast.runtimeFailed)).toBeTruthy());
    expect(useLrcStore.getState().isDirty).toBe(true);
    expect(loadRecoverySnapshot()?.doc.lines[0].text).toBe("Latest edit");
  });
  it("restores the first lyric as active with the recovered document", () => {
    snapshot();
    render(<App />);
    fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
    const state = useLrcStore.getState();
    expect(state.doc.lines[0]?.text).toBe('Recovered lyric');
    expect(state.activeLineId).toBe(state.doc.lines[0]?.id);
  });
  it("clears a prior-instance recovery snapshot when starting a new document", async () => {
    const doc = defaultDocument();
    doc.lines = [{ id: "recovered", text: "Disposable recovered lyric", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, null, null, null, null, "previous-app-instance", 4, 7)).toBe(true);
    const user = userEvent.setup();
    render(<App />);

    const t = useI18nStore.getState().t;
    await user.click(screen.getByText(t.recovery.restore));
    expect(useLrcStore.getState().doc.lines[0]?.text).toBe("Disposable recovered lyric");
    await clickHeaderAction(t.newFileBtn);
    const confirm = screen.getByRole("dialog", { name: t.confirmNewTitle });
    await user.click(within(confirm).getByRole("button", { name: t.confirmNewOk }));

    expect(useLrcStore.getState().doc.lines).toEqual([]);
    expect(loadRecoverySnapshot()).toBeNull();
  });
  it("keeps recovered edits when their snapshot cannot be removed before New", async () => {
    const { storage, restore } = installMemoryLocalStorage();
    const doc = defaultDocument();
    doc.lines = [{ id: "recovered", text: "Protected recovered lyric", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, null, null, null, null, "previous-app-instance", 4, 7)).toBe(true);
    const recoveryKey = loadRecoverySnapshot()?.storageKey;
    expect(recoveryKey).toBe("lyrical-sync-recovery:previous-app-instance");
    const removeItem = storage.removeItem.bind(storage);
    vi.spyOn(storage, "removeItem").mockImplementation((key) => {
      if (key === recoveryKey) throw new Error("storage unavailable");
      removeItem(key);
    });
    const user = userEvent.setup();

    try {
      render(<App />);
      const t = useI18nStore.getState().t;
      await user.click(screen.getByText(t.recovery.restore));
      await clickHeaderAction(t.newFileBtn);
      const confirm = screen.getByRole("dialog", { name: t.confirmNewTitle });
      await user.click(within(confirm).getByRole("button", { name: t.confirmNewOk }));

      expect(useLrcStore.getState().doc.lines[0]?.text).toBe("Protected recovered lyric");
      expect(useLrcStore.getState().isDirty).toBe(true);
      expect(screen.getByRole("dialog", { name: t.confirmNewTitle })).toBeTruthy();
      expect(screen.getByText(t.recovery.discardFailed)).toBeTruthy();
      expect(loadRecoverySnapshot()?.doc.lines[0]?.text).toBe("Protected recovered lyric");
    } finally {
      restore();
    }
  });
  it("clears a prior-instance recovery snapshot after saving the restored document", async () => {
    const doc = defaultDocument();
    doc.lines = [{ id: "recovered", text: "Saved recovered lyric", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, "/tmp/recovered.lrc", null, null, null, "previous-app-instance", 4, 7)).toBe(true);
    const saveLrc = vi.fn(async () => {
      useLrcStore.setState({ isDirty: false });
      return true;
    });
    const originalSaveLrc = useLrcStore.getState().saveLrc;
    useLrcStore.setState({ saveLrc });
    const user = userEvent.setup();
    try {
      render(<App />);

      const t = useI18nStore.getState().t;
      await user.click(screen.getByText(t.recovery.restore));
      await clickHeaderAction(t.save);

      expect(saveLrc).toHaveBeenCalledOnce();
      expect(await screen.findByText(t.toast.saved)).toBeTruthy();
      expect(loadRecoverySnapshot()).toBeNull();
    } finally {
      useLrcStore.setState({ saveLrc: originalSaveLrc });
    }
  });
  it("preserves restored recovery after a failed write and clears it after a successful retry", async () => {
    const doc = defaultDocument();
    doc.lines = [{ id: "recovered", text: "Recovered unsaved lyric", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, null, null, null, null, "previous-app-instance", 4, 7)).toBe(true);
    dialogSave.mockReset().mockResolvedValue("/tmp/recovered-retry.lrc");
    let attempts = 0;
    invokeMock.mockReset().mockImplementation((command: unknown) => {
      if (command !== "write_lrc_file") return Promise.resolve(undefined);
      attempts += 1;
      return attempts === 1 ? Promise.reject(new Error("permission denied")) : Promise.resolve("b".repeat(64));
    });
    const user = userEvent.setup();
    try {
      render(<App />);
      const t = useI18nStore.getState().t;
      await user.click(screen.getByText(t.recovery.restore));
      await clickHeaderAction(t.saveAs);
      await user.click(screen.getByRole("button", { name: /LRC \(\.lrc\)/ }));
      await waitFor(() => expect(useToastStore.getState().toasts.some(toast => toast.message === t.toast.saveFailed)).toBe(true));
      expect(loadRecoverySnapshot()?.doc.lines[0]?.text).toBe("Recovered unsaved lyric");
      expect(useLrcStore.getState().isDirty).toBe(true);
      expect(useLrcStore.getState().lrcPath).toBeNull();

      await clickHeaderAction(t.saveAs);
      await user.click(screen.getByRole("button", { name: /LRC \(\.lrc\)/ }));
      await waitFor(() => expect(useToastStore.getState().toasts.some(toast => toast.message === t.toast.saved)).toBe(true));
      expect(attempts).toBe(2);
      expect(useLrcStore.getState().isDirty).toBe(false);
      expect(useLrcStore.getState().lrcPath).toBe("/tmp/recovered-retry.lrc");
      expect(loadRecoverySnapshot()).toBeNull();
    } finally {
      dialogSave.mockReset();
      invokeMock.mockReset().mockResolvedValue(undefined);
    }
  });
  it("keeps recovery data after exporting a dirty restored document to SRT", async () => {
    const doc = defaultDocument();
    doc.lines = [{ id: "recovered", text: "Recovered lyric", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, null, null, null, null, "previous-app-instance", 4, 7)).toBe(true);
    dialogSave.mockResolvedValue("/tmp/recovered.srt");
    vi.spyOn(useLrcStore.getState(), "saveLrcAs").mockResolvedValue(true);
    const user = userEvent.setup();
    render(<App />);
    const t = useI18nStore.getState().t;
    await user.click(screen.getByText(t.recovery.restore));
    act(() => useLrcStore.getState().updateLine("recovered", { text: "Edited recovered lyric" }));
    await clickHeaderAction(t.saveAs);
    await user.click(screen.getByRole("button", { name: /SubRip/ }));
    await waitFor(() => expect(screen.getByText(t.toast.saved)).toBeTruthy());
    expect(useLrcStore.getState().isDirty).toBe(true);
    expect(loadRecoverySnapshot()?.doc.lines[0]?.text).toBe("Recovered lyric");
  });
  it("clears the prior recovery snapshot when another document replaces the restored one", () => {
    const doc = defaultDocument();
    doc.lines = [{ id: "recovered", text: "Old recovered lyric", timestamp: 1 }];
    expect(saveRecoverySnapshot(doc, null, null, null, null, "previous-app-instance", 4, 7)).toBe(true);
    const recoveryKey = loadRecoverySnapshot()?.storageKey;
    render(<App />);

    fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.restore));
    const replacement = defaultDocument();
    replacement.lines = [{ id: "replacement", text: "Replacement lyric", timestamp: 2 }];
    act(() => useLrcStore.getState().restoreDoc(replacement, "/tmp/replacement.lrc", null));

    expect(useLrcStore.getState().doc.lines[0]?.text).toBe("Replacement lyric");
    expect(localStorage.getItem(recoveryKey!)).toBeNull();
  });
  it("removes the expected snapshot on explicit discard", () => {
    snapshot();
    render(<App />);
    fireEvent.click(screen.getByText(useI18nStore.getState().t.recovery.discard));
    expect(loadRecoverySnapshot()).toBeNull();
  });
  it("keeps the recovery prompt and snapshot when discard storage removal fails", () => {
    const { storage, restore } = installMemoryLocalStorage();
    const doc = snapshot();
    const recoveryKey = loadRecoverySnapshot()?.storageKey;
    expect(recoveryKey).toMatch(/^lyrical-sync-recovery:/);
    const removeItem = storage.removeItem.bind(storage);
    vi.spyOn(storage, "removeItem").mockImplementation((key) => {
      if (key === recoveryKey) throw new Error("storage unavailable");
      removeItem(key);
    });
    try {
      render(<App />);
      const t = useI18nStore.getState().t;
      fireEvent.click(screen.getByText(t.recovery.discard));
      expect(screen.getByRole("dialog", { name: t.recovery.title })).toBeTruthy();
      expect(loadRecoverySnapshot()?.doc).toEqual(doc);
      expect(screen.getByText(t.recovery.discardFailed)).toBeTruthy();
    } finally {
      restore();
    }
  });

  it("keeps a recovery checkpoint during continuous edits", () => {
    vi.useFakeTimers();
    render(<App />);
    act(() => useLrcStore.getState().loadFromRawText("[00:01.00]start"));
    const id = useLrcStore.getState().doc.lines[0].id;
    for (let i = 1; i <= 6; i++) {
      act(() => { useLrcStore.getState().updateLine(id, { text: `edit ${i}` }); vi.advanceTimersByTime(1000); });
    }
    expect(loadRecoverySnapshot()?.doc.lines[0].text).toBe("edit 5");
  });
  it("reports a failed recovery write without destroying the editor", () => {
    const { storage, restore } = installMemoryLocalStorage();
    const originalSetItem = storage.setItem.bind(storage);
    const setItemSpy = vi.spyOn(storage, "setItem").mockImplementation((key, value) => {
      if (key.startsWith("lyrical-sync-recovery:")) throw new Error("quota exceeded");
      originalSetItem(key, value);
    });
    try {
      render(<App />);
      act(() => useLrcStore.getState().loadFromRawText("[00:01.00]not saved"));
      fireEvent(window, new Event("pagehide"));
      expect(setItemSpy).toHaveBeenCalledWith(expect.stringMatching(/^lyrical-sync-recovery:/), expect.any(String));
      expect(screen.getByText(useI18nStore.getState().t.toast.recoveryFailed)).toBeTruthy();
      expect(useLrcStore.getState().doc.lines[0].text).toBe("not saved");
    } finally {
      restore();
    }
  });
  it("flushes the latest edits on pagehide before the debounce fires", () => {
    render(<App />);
    // Direct store action is the same edit boundary used by editor components.
    fireEvent(window, new Event("pagehide"));
    useLrcStore.getState().loadFromRawText("[00:01.00]latest edit");
    fireEvent(window, new Event("pagehide"));
    expect(loadRecoverySnapshot()?.doc.lines[0].text).toBe("latest edit");
  });
  it("flushes dirty work when App unmounts before the recovery debounce", () => {
    const app = render(<App />);
    act(() => useLrcStore.getState().loadFromRawText("[00:01.00]unmounted draft"));

    app.unmount();

    expect(loadRecoverySnapshot()?.doc.lines[0].text).toBe("unmounted draft");
  });
  it("does not autosave or recreate recovery after explicit close discard", async () => {
    vi.useFakeTimers();
    closeWindow.mockClear();
    closeRequestedHandler.current = null;
    useSettingsStore.setState({ autoSave: true });
    resetLrc({ lrcPath: "/tmp/discarded.lrc" });
    const app = render(<App />);
    const saveSpy = vi.spyOn(useLrcStore.getState(), "saveLrc");
    act(() => useLrcStore.getState().loadFromRawText("[00:01.00]Disposable draft"));
    fireEvent(window, new Event("pagehide"));
    expect(loadRecoverySnapshot()?.doc.lines[0].text).toBe("Disposable draft");

    act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
    fireEvent.click(screen.getByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));
    await act(async () => { await Promise.resolve(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(6000); });

    expect(saveSpy).not.toHaveBeenCalled();
    expect(loadRecoverySnapshot()).toBeNull();
    app.unmount();
    expect(loadRecoverySnapshot()).toBeNull();
  });
  it("keeps a dirty document open when its recovery snapshot cannot be removed", async () => {
    const { storage, restore } = installMemoryLocalStorage();
    closeWindow.mockClear();
    closeRequestedHandler.current = null;
    resetLrc();
    render(<App />);
    act(() => useLrcStore.getState().loadFromRawText("[00:01.00]Protected draft"));
    fireEvent(window, new Event("pagehide"));
    const recoveryKey = loadRecoverySnapshot()?.storageKey;
    expect(recoveryKey).toMatch(/^lyrical-sync-recovery:/);
    const removeItem = storage.removeItem.bind(storage);
    vi.spyOn(storage, "removeItem").mockImplementation((key) => {
      if (key === recoveryKey) throw new Error("storage unavailable");
      removeItem(key);
    });

    act(() => closeRequestedHandler.current?.({ preventDefault: vi.fn() }));
    fireEvent.click(screen.getByRole("button", { name: useI18nStore.getState().t.closeWithoutSaving }));

    expect(screen.getByRole("dialog", { name: useI18nStore.getState().t.closeUnsavedTitle })).toBeTruthy();
    expect((await screen.findAllByText(useI18nStore.getState().t.recovery.discardFailed)).length).toBeGreaterThan(0);
    expect(closeWindow).not.toHaveBeenCalled();
    expect(useLrcStore.getState().isDirty).toBe(true);
    expect(loadRecoverySnapshot()?.doc.lines[0].text).toBe("Protected draft");
    restore();
  });
  it("announces settings persistence failures to the user", () => {
    useToastStore.setState({ toasts: [] });
    render(<App />);

    act(() => useSettingsPersistenceStore.getState().reportFailure());

    expect(screen.getByText(useI18nStore.getState().t.toast.settingsSaveFailed)).toBeTruthy();
  });
});


import { invoke } from "@tauri-apps/api/core";
describe("App — paired drop transactions", () => {
  beforeEach(() => {
    localStorage.clear();
    resetLrc({ audioPath: "/old.mp3", lrcPath: "/old.lrc" });
    vi.mocked(invoke).mockReset();
    useSettingsStore.setState({ autoCheckUpdate: false, spotifyMode: false, deviceMode: false });
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });
  it("shows a dedicated message when a lyric file exceeds the safe read limit", async () => {
    vi.mocked(invoke).mockImplementation((command) => command === "read_lrc_file_with_hash"
      ? Promise.reject("LYRIC_RESOURCE_LIMIT") : Promise.resolve(undefined));
    render(<App />);
    act(() => dragDropHandler.current?.({ payload: { type: "drop", paths: ["/large.lrc"] } }));
    fireEvent.click(screen.getByText(useI18nStore.getState().t.drop.replaceOk));

    expect(await screen.findByText(useI18nStore.getState().t.toast.lyricResourceLimit)).toBeTruthy();
    expect(useLrcStore.getState().lrcPath).toBe("/old.lrc");
  });

  it("retains the old audio if the confirmed replacement lyrics fail to read", async () => {
    vi.mocked(invoke).mockImplementation(command => command === "read_lrc_file_with_hash"
      ? Promise.reject(new Error("unreadable")) : Promise.resolve(undefined));
    render(<App />);
    act(() => dragDropHandler.current?.({ payload: { type: "drop", paths: ["/new.mp3", "/new.lrc"] } }));
    await userEvent.setup().click(screen.getByText(useI18nStore.getState().t.drop.replaceOk));
    expect(invoke).toHaveBeenCalledWith("read_lrc_file_with_hash", { path: "/new.lrc" });
    expect(await screen.findByText(useI18nStore.getState().t.toast.openFailed)).toBeTruthy();
    expect(useLrcStore.getState().audioPath).toBe("/old.mp3");
    expect(useLrcStore.getState().lrcPath).toBe("/old.lrc");
  });
});

it("shows a recoverable error without losing the current document", () => {
  localStorage.clear(); resetLrc();
  useSettingsStore.setState({ autoCheckUpdate: false, spotifyMode: false, deviceMode: false });
  const view = render(<App />);
  act(() => useLrcStore.getState().loadFromRawText("[00:01.00]current edit"));
  fireEvent(window, new CustomEvent("lyrical-runtime-error", { detail: "background error" }));
  expect(screen.getByText(useI18nStore.getState().t.toast.runtimeFailed)).toBeTruthy();
  expect(useLrcStore.getState().doc.lines[0].text).toBe("current edit");
  expect(useLrcStore.getState().isDirty).toBe(true);
  view.unmount();
});

describe("App — compact header file menu", () => {
  afterEach(() => cleanup());

  it("restores focus to the document menu after closing the batch dialog", async () => {
    localStorage.clear();
    resetLrc();
    const user = userEvent.setup();
    render(<App />);
    const { t } = useI18nStore.getState();
    const trigger = screen.getByRole("button", { name: `${t.newFileTitle}, ${t.modeSelect}` });
    await user.click(trigger);
    await user.click(within(screen.getByRole("group", { name: `${t.newFileTitle}, ${t.modeSelect} actions` })).getByRole("button", { name: t.batchTitle }));
    await screen.findByRole("dialog", { name: t.batchTitle });
    await user.keyboard("{Escape}");
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("keeps file actions available from the document title dropdown", async () => {
    localStorage.clear();
    resetLrc();
    const user = userEvent.setup();
    render(<App />);
    const { t } = useI18nStore.getState();
    const trigger = screen.getByRole("button", { name: `${t.newFileTitle}, ${t.modeSelect}` });

    await user.click(trigger);

    const menu = screen.getByRole("group", { name: `${t.newFileTitle}, ${t.modeSelect} actions` });
    expect(within(menu).getByRole("button", { name: t.openLrc })).toBeTruthy();
    expect(within(menu).getByRole("button", { name: t.newFileBtn })).toBeTruthy();
    expect(within(menu).getByRole("button", { name: t.save })).toBeTruthy();
    expect(within(menu).getByRole("button", { name: t.saveAs })).toBeTruthy();
    expect(within(menu).getByRole("button", { name: t.batchTitle })).toBeTruthy();

    await user.keyboard("{Escape}");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });
});
