// @vitest-environment jsdom
import { Profiler } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));
import { PreviewModal } from "./PreviewModal";
import { audioControls } from "../../utils/audioControls";
import { useLrcStore } from "../../stores/useLrcStore";
import { defaultDocument } from "../../types/lrc";
beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
  useLrcStore.setState({ doc: { ...defaultDocument(), metadata: { ...defaultDocument().metadata, title: "song" },
    lines: [{ id: "a", text: "first", timestamp: 1 }, { id: "b", text: "second", timestamp: 3 }] },
    currentTime: 1, duration: 10, isPlaying: false, audioPath: "/song.mp3" });
});
afterEach(() => { cleanup(); delete (HTMLElement.prototype as unknown as { scrollIntoView?: unknown }).scrollIntoView; vi.restoreAllMocks(); });
it("does not rerender for unrelated store changes but reflects document, time and playback", () => {
  const rendered = vi.fn();
  const { container, getByText } = render(<Profiler id="preview" onRender={rendered}><PreviewModal onOpenStyleSettings={() => {}} onClose={() => {}} /></Profiler>);
  const initial = rendered.mock.calls.length;
  act(() => useLrcStore.setState({ _audioSelection: useLrcStore.getState()._audioSelection + 1, isDirty: true }));
  expect(rendered.mock.calls.length).toBe(initial);
  act(() => useLrcStore.getState().setMetadata({ title: "changed" }));
  expect(getByText("changed")).toBeTruthy();
  act(() => useLrcStore.setState({ currentTime: 4, isPlaying: true }));
  expect(container.textContent).toContain("0:00:04.000");
  expect(getByText("second").className).toContain("relative");
  expect(container.querySelector('path[d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"]')).not.toBeNull();
});

it("selects playback rows by timestamp and ends karaoke at the next chronological row", () => {
  useLrcStore.setState({ currentTime: 8, duration: 30, doc: { ...defaultDocument(), lines: [
    { id: "late", text: "late", timestamp: 10 },
    { id: "early", text: "early", timestamp: 2, syllables: [{ text: "A", time: 2 }, { text: "B", time: 6 }] },
  ] } });
  const { getByRole, getByText } = render(<PreviewModal onOpenStyleSettings={() => {}} onClose={() => {}} />);
  const earlyRow = getByRole("button", { name: "0:00:02.000" }).parentElement?.parentElement;
  const lateRow = getByRole("button", { name: "0:00:10.000" }).parentElement?.parentElement;
  expect(earlyRow?.querySelector("span.relative")).not.toBeNull();
  expect(lateRow?.querySelector("span.relative")).toBeNull();
  expect(getByText("B").style.background).toContain("50%");
  act(() => useLrcStore.setState({ currentTime: 11 }));
  expect(lateRow?.querySelector("span.relative")).not.toBeNull();
  expect(earlyRow?.querySelector("span.relative")).toBeNull();
});

it("uses an explicit SRT cue end for karaoke preview across overlapping cues", () => {
  useLrcStore.setState({ currentTime: 8, duration: 30, doc: { ...defaultDocument(), lines: [
    { id: "first", text: "AB", timestamp: 1, srtEndTime: 10, syllables: [{ text: "A", time: 1 }, { text: "B", time: 6 }] },
  ] } });
  const { getByText } = render(<PreviewModal onOpenStyleSettings={() => {}} onClose={() => {}} />);
  expect(getByText("B").style.background).toContain("50%");
});

it("exposes the lyric preview as a named modal dialog", () => {
  const { getByRole } = render(<PreviewModal onOpenStyleSettings={() => {}} onClose={() => {}} />);
  expect(getByRole("dialog", { name: "song" })).toBeTruthy();
});

it("reserves the native window control area on macOS only", () => {
  const original = Object.getOwnPropertyDescriptor(navigator, "platform");
  try {
    Object.defineProperty(navigator, "platform", { configurable: true, value: "MacIntel" });
    const view = render(<PreviewModal onOpenStyleSettings={() => {}} onClose={() => {}} />);
    const header = view.getByText("song").parentElement?.parentElement?.parentElement;
    expect(header?.getAttribute("style")).toContain("5.75rem");
    view.unmount();
    Object.defineProperty(navigator, "platform", { configurable: true, value: "Win32" });
    const windows = render(<PreviewModal onOpenStyleSettings={() => {}} onClose={() => {}} />);
    const windowsHeader = windows.getByText("song").parentElement?.parentElement?.parentElement;
    expect(windowsHeader?.getAttribute("style")).toBeNull();
  } finally {
    if (original) Object.defineProperty(navigator, "platform", original);
    else delete (navigator as unknown as { platform?: string }).platform;
  }
});

it("supports keyboard seeking from the progress bar and timed lyric rows", async () => {
  const { useI18nStore } = await import("../../stores/useI18nStore");
  const seek = vi.spyOn(audioControls, "seekTo").mockImplementation(() => {});
  const { getByRole } = render(<PreviewModal onOpenStyleSettings={() => {}} onClose={() => {}} />);
  const progress = getByRole("slider", { name: useI18nStore.getState().t.tooltipViewSeekBar });
  fireEvent.keyDown(progress, { key: "ArrowRight" });
  expect(seek).toHaveBeenLastCalledWith(2);

  const lyric = getByRole("button", { name: "first" });
  fireEvent.keyDown(lyric, { key: "Enter" });
  fireEvent.keyDown(lyric, { key: " " });
  expect(seek.mock.calls.slice(-2).map(([time]) => time)).toEqual([1, 1]);
});

it("updates rendered lyric font, active color and accent glow when preview settings change", async () => {
  const { useSettingsStore } = await import("../../stores/useSettingsStore");
  useSettingsStore.setState({ previewFontScale: 1, previewActiveColor: "#ffffff", previewAccentColor: "#6366f1", previewGlowEnabled: true });
  const { getByText } = render(<PreviewModal onOpenStyleSettings={() => {}} onClose={() => {}} />);
  act(() => useSettingsStore.setState({ previewFontScale: 1.5, previewActiveColor: "#ff0000", previewAccentColor: "#00ff00" }));
  const lyric = getByText("first").parentElement!;
  expect(lyric.style.fontSize).toBe("2.25rem");
  expect(lyric.parentElement!.style.color).toBe("rgb(255, 0, 0)");
  expect(lyric.style.textShadow.replace(/\s/g, "")).toContain("0,255,0");
  const underline = getByText("first").querySelector("span")!;
  expect(underline.style.backgroundColor).toBe("rgb(0, 255, 0)");
  expect(underline.style.backgroundImage).toBe("");
  expect(underline.style.boxShadow).toBe("");
  act(() => useSettingsStore.getState().setPreviewGlowEnabled(false));
  expect(lyric.style.textShadow).toBe("");
  expect(underline.style.boxShadow).toBe("");
});

it("uses the selected active color for timed glyph fill", async () => {
  const { useSettingsStore } = await import("../../stores/useSettingsStore");
  useSettingsStore.setState({ previewActiveColor: "#ff8800" });
  useLrcStore.setState({ currentTime: 2, doc: { ...useLrcStore.getState().doc,
    lines: [{ id: "a", text: "AB", timestamp: 1, syllables: [{ text: "A", time: 1 }, { text: "B", time: 3 }] }] } });
  const { getByText } = render(<PreviewModal onOpenStyleSettings={() => {}} onClose={() => {}} />);
  expect(getByText("A").style.background).toContain("rgb(255, 136, 0) 50%");
});

it("ignores composition Enter and Escape while editing timestamps", () => {
  const close = vi.fn();
  const { getByRole, queryByRole } = render(<PreviewModal onOpenStyleSettings={() => {}} onClose={close} />);
  fireEvent.click(getByRole("button", { name: "0:00:01.000" }));
  const input = getByRole("textbox");
  fireEvent.change(input, { target: { value: "00:02.00" } });
  fireEvent.keyDown(input, { key: "Enter", isComposing: true });
  expect(useLrcStore.getState().doc.lines[0].timestamp).toBe(1);
  expect(queryByRole("textbox")).not.toBeNull();
  fireEvent.keyDown(input, { key: "Escape", keyCode: 229 });
  expect(queryByRole("textbox")).not.toBeNull();
  expect(close).not.toHaveBeenCalled();
  fireEvent.keyDown(input, { key: "Escape" });
  expect(queryByRole("textbox")).toBeNull();
  expect(close).not.toHaveBeenCalled();
});

it("does not close the preview on composition Escape", () => {
  const close = vi.fn();
  const { getByRole } = render(<PreviewModal onOpenStyleSettings={() => {}} onClose={close} />);
  const dialog = getByRole("dialog");
  fireEvent.keyDown(dialog, { key: "Escape", isComposing: true });
  fireEvent.keyDown(dialog, { key: "Escape", keyCode: 229 });
  expect(close).not.toHaveBeenCalled();
  fireEvent.keyDown(dialog, { key: "Escape" });
  expect(close).toHaveBeenCalledTimes(1);
});


it("renders translations and multiline originals without guessing or joining text", () => {
  useLrcStore.setState({ doc: { ...defaultDocument(), lines: [{ id: "a", text: "first\nsecond", translation: "translated\ncontinued", timestamp: 1 }] } });
  const { container, getByText } = render(<PreviewModal onOpenStyleSettings={() => {}} onClose={() => {}} />);
  expect(container.textContent).toContain("translated\ncontinued");
  expect(getByText(/translated/).style.whiteSpace).toBe("pre-wrap");
  expect(getByText(/first/).closest("div")!.style.whiteSpace).toBe("pre-wrap");
});

it("preserves millisecond and submillisecond timestamps on an unchanged preview edit", () => {
  const timestamp = 3602.36912345;
  useLrcStore.setState({ doc: { ...defaultDocument(), lines: [{ id: "a", text: "precise", timestamp }] }, _history: [], _future: [] });
  const original = useLrcStore.getState().doc;
  const { getByRole } = render(<PreviewModal onOpenStyleSettings={() => {}} onClose={() => {}} />);
  fireEvent.click(getByRole("button", { name: "1:00:02.369" }));
  fireEvent.blur(getByRole("textbox"));
  expect(useLrcStore.getState().doc).toBe(original);
  expect(useLrcStore.getState()._history).toHaveLength(0);
});

it("does not apply an unfinished preview timestamp edit to a replacement document with the same line id", () => {
  useLrcStore.setState({ doc: { ...defaultDocument(), lines: [{ id: "same", text: "old", timestamp: 1 }] }, _documentSession: 10 });
  const { getByRole } = render(<PreviewModal onOpenStyleSettings={() => {}} onClose={() => {}} />);
  fireEvent.click(getByRole("button", { name: "0:00:01.000" }));
  const input = getByRole("textbox");
  fireEvent.change(input, { target: { value: "0:00:05.000" } });
  act(() => useLrcStore.setState({ doc: { ...defaultDocument(), lines: [{ id: "same", text: "new", timestamp: 2 }] }, _documentSession: 11 }));
  fireEvent.blur(input);
  expect(useLrcStore.getState().doc.lines[0]).toMatchObject({ id: "same", text: "new", timestamp: 2 });
});

it("names the preview playback control and exposes playback state", async () => {
  const { useI18nStore } = await import("../../stores/useI18nStore");
  const { getByRole } = render(<PreviewModal onOpenStyleSettings={() => {}} onClose={() => {}} />);
  const play = getByRole("button", { name: useI18nStore.getState().t.keys.playPause });
  expect(play.getAttribute("aria-pressed")).toBe("false");
  act(() => useLrcStore.setState({ isPlaying: true }));
  expect(play.getAttribute("aria-pressed")).toBe("true");
});

it("uses device playback state and routes preview seeking to the device controller", async () => {
  const { useSettingsStore } = await import("../../stores/useSettingsStore");
  const { useDeviceStore } = await import("../../stores/useDeviceStore");
  const { invoke } = await import("@tauri-apps/api/core");
  useSettingsStore.setState({ deviceMode: true, spotifyMode: false });
  useDeviceStore.setState({ positionMs: 4000, durationMs: 12000, isPlaying: true, hasSession: true });
  const { getByText, container } = render(<PreviewModal onOpenStyleSettings={() => {}} onClose={() => {}} />);
  expect(container.textContent).toContain("0:00:04.000");
  fireEvent.click(getByText("first"));
  expect(invoke).toHaveBeenCalledWith("now_playing_seek", { positionMs: 1000 });
  expect(invoke).not.toHaveBeenCalledWith("seek_audio", expect.anything());
});
