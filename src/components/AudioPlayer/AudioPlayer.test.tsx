// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, fireEvent, render, cleanup, waitFor, screen } from "@testing-library/react";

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

// wavesurfer.js는 실제 오디오/캔버스 렌더링이 필요해 jsdom에서 그대로 쓸 수 없음 —
// audioprocess 핸들러(줄 반복 경계 로직)만 검증할 수 있게, on()으로 등록되는 콜백을
// 캡처하고 getDuration/seekTo를 스파이할 수 있는 최소 mock으로 대체.
const { wsHandlers, wsMock, wsMedia, regionsMock, waveSurferCreate, setWaveformViewportWidth, setWaveformCurrentTime } = vi.hoisted(() => {
  const handlers: Record<string, (...args: unknown[]) => void> = {};
  let waveformViewportWidth = 400;
  let waveformCurrentTime = 0;
  const wrapper = { classList: { add: () => {} }, querySelector: () => null, scrollWidth: 2000, getBoundingClientRect: () => ({ width: 100 }) };
  const entries: Array<{ id: string; start: number; end: number; element: HTMLDivElement; setOptions: (next: { start?: number; end?: number; color?: string }) => void }> = [];
  const regions = { on: () => {}, destroy: () => {}, clearRegions: () => { entries.length = 0; }, getRegions: () => entries, addRegion: (options: { id: string; start: number; color: string }) => {
    const element = document.createElement("div");
    document.body.appendChild(element);
    element.dataset.time = String(options.start);
    element.style.borderLeft = `2px solid ${options.color}`;
    const region = { id: options.id, element, start: options.start, end: options.start, setOptions: (next: { start?: number; end?: number; color?: string }) => {
      if (next.start !== undefined) region.start = next.start;
      if (next.end !== undefined) region.end = next.end;
      if (next.color) element.style.backgroundColor = next.color;
      element.dataset.time = String(region.start);
    } };
    entries.push(region);
    return region;
  } };
  const media = document.createElement("audio");
  const mock = {
    getMediaElement: () => media,
    getWrapper: () => wrapper,
    getWidth: () => waveformViewportWidth,
    setScroll: vi.fn(),
    setOptions: vi.fn(),
    registerPlugin: () => regions,
    on: (event: string, cb: (...args: unknown[]) => void) => { handlers[event] = cb; },
    getDuration: () => 100,
    getCurrentTime: () => waveformCurrentTime,
    getDecodedData: () => ({ length: 4, sampleRate: 4, duration: 1, numberOfChannels: 1, getChannelData: () => new Float32Array([0, 1, -.5, 0]) }),
    seekTo: () => {},
    exportPeaks: () => [[]],
    setPlaybackRate: () => {},
    setVolume: () => {},
    zoom: () => {},
    load: vi.fn((_url: string, _peaks?: Array<Float32Array | number[]>, _duration?: number) => Promise.resolve()),
    loadBlob: vi.fn((_blob: Blob) => Promise.resolve()),
    play: () => {},
    pause: () => {},
    playPause: () => {},
    destroy: () => {},
  };
  const create = vi.fn(() => mock);
  return {
    wsHandlers: handlers,
    wsMock: mock,
    wsMedia: media,
    regionsMock: regions,
    waveSurferCreate: create,
    setWaveformViewportWidth: (width: number) => { waveformViewportWidth = width; },
    setWaveformCurrentTime: (time: number) => { waveformCurrentTime = time; },
  };
});

vi.mock("wavesurfer.js", () => ({
  default: { create: waveSurferCreate },
}));
const spectrumCreate = vi.hoisted(() => vi.fn((options: {
  frequenciesDataUrl?: string;
  sampleRate?: number;
  frequencyMax?: number;
}) => ({ type: "spectrum", options, destroy: vi.fn() })));
vi.mock("wavesurfer.js/dist/plugins/spectrogram.esm.js", () => ({ default: { create: spectrumCreate } }));
vi.mock("wavesurfer.js/dist/plugins/regions.esm.js", () => ({
  default: { create: () => regionsMock },
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(() => Promise.resolve(undefined)) }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(() => Promise.resolve(() => {})) }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn() }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));

import { useI18nStore } from "../../stores/useI18nStore";
import { useSettingsStore } from "../../stores/useSettingsStore";
import { useWaveformStore } from "../../stores/useWaveformStore";
import { useServiceStore } from "../../stores/useServiceStore";
import { useToastStore } from "../../stores/useToastStore";
import { AudioPlayer } from "./AudioPlayer";
import { invoke } from "@tauri-apps/api/core";
import { audioControls } from "../../utils/audioControls";
import { useLrcStore } from "../../stores/useLrcStore";
import { defaultDocument } from "../../types/lrc";
import type { LrcLine } from "../../types/lrc";

const resetLrc = (lines: LrcLine[], loopLineId: string | null) => {
  useLrcStore.setState({
    doc: { ...defaultDocument(), lines },
    audioPath: null,
    loopLineId,
    activeLineId: null,
    _history: [],
    _future: [],
  });
};

const playSpy = vi.spyOn(wsMock, "play");
const seekToSpy = vi.spyOn(wsMock, "seekTo");
const loadSpy = vi.spyOn(wsMock, "load");
const loadBlobSpy = vi.spyOn(wsMock, "loadBlob");
const playPauseSpy = vi.spyOn(wsMock, "playPause");

function waveformSummaryBuffer(): ArrayBuffer {
  const bins = 4;
  const header = 48;
  const spectrogramBands = 64;
  const spectrogramFrames = 1;
  const bytes = new Uint8Array(header + bins * 8 + spectrogramBands * spectrogramFrames);
  const view = new DataView(bytes.buffer);
  bytes.set([76, 83, 87, 70]);
  view.setUint16(4, 2, false);
  view.setUint16(6, header, false);
  view.setUint32(8, 48_000, false);
  bytes[12] = 1;
  view.setBigUint64(16, BigInt(bins * 256), false);
  view.setBigUint64(24, BigInt(Math.floor(bins * 256 * 1e9 / 48_000)), false);
  view.setUint32(32, 256, false);
  view.setUint32(36, bins, false);
  view.setUint32(40, spectrogramBands, false);
  view.setUint32(44, spectrogramFrames, false);
  const minima = [0, -0.25, -0.5, 0];
  const maxima = [0, 0.5, 0.25, 0];
  for (let index = 0; index < bins; index++) {
    view.setFloat32(header + index * 8, minima[index], false);
    view.setFloat32(header + index * 8 + 4, maxima[index], false);
  }
  return bytes.buffer;
}

function mockSuccessfulAudioStream() {
  let streamNumber = 0;
  vi.mocked(invoke).mockImplementation((command: string) => {
    if (command === "prepare_audio_stream") {
      streamNumber += 1;
      return Promise.resolve({
        streamUrl: `lyrical-audio://localhost/${String(streamNumber).padStart(64, "0")}`,
        playbackUrl: `lyrical-audio://localhost/${String(streamNumber).padStart(64, "0")}`,
        contentType: "audio/mpeg",
        fileBytes: 12,
        durationSeconds: 0,
        sampleRate: 48_000,
        channels: 1,
      }) as ReturnType<typeof invoke>;
    }
    if (command === "summarize_audio_stream") return Promise.resolve(waveformSummaryBuffer()) as ReturnType<typeof invoke>;
    if (command === "read_audio_metadata") return Promise.resolve({ title: "", artist: "", album: "" }) as ReturnType<typeof invoke>;
    return Promise.resolve(undefined) as ReturnType<typeof invoke>;
  });
}

describe("AudioPlayer — local audio loading", () => {
  it("updates the local duration when the media reports a later finite duration", async () => {
    resetLrc([], null);
    const duration = vi.spyOn(wsMock, "getDuration").mockReturnValue(2);
    try {
      const view = render(<AudioPlayer />);
      act(() => useLrcStore.setState({ audioPath: "/music/duration.flac" }));
      await waitFor(() => expect(loadSpy).toHaveBeenCalled());
      useLrcStore.setState({ duration: 0 });
      act(() => wsMedia.dispatchEvent(new Event("durationchange")));
      expect(useLrcStore.getState().duration).toBe(0);
      act(() => wsHandlers.ready());
      expect(useLrcStore.getState().duration).toBe(2);
      duration.mockReturnValue(2.048);
      act(() => wsMedia.dispatchEvent(new Event("durationchange")));
      expect(useLrcStore.getState().duration).toBe(2.048);
      expect(screen.getByText("0:00:02.048")).toBeTruthy();
      duration.mockReturnValue(Infinity);
      act(() => wsMedia.dispatchEvent(new Event("durationchange")));
      expect(useLrcStore.getState().duration).toBe(2.048);
      view.unmount();
      duration.mockReturnValue(9);
      act(() => wsMedia.dispatchEvent(new Event("durationchange")));
      expect(useLrcStore.getState().duration).toBe(2.048);
    } finally {
      duration.mockRestore();
    }
  });

  it("refreshes media duration during playback even without a durationchange event", async () => {
    resetLrc([], null);
    const duration = vi.spyOn(wsMock, "getDuration").mockReturnValue(2);
    try {
      render(<AudioPlayer />);
      act(() => useLrcStore.setState({ audioPath: "/music/duration.flac" }));
      await waitFor(() => expect(loadSpy).toHaveBeenCalled());
      act(() => wsHandlers.ready());
      duration.mockReturnValue(2.048);
      act(() => wsHandlers.audioprocess(2.048));
      expect(useLrcStore.getState().duration).toBe(2.048);
      expect(useLrcStore.getState().currentTime).toBe(2.048);
    } finally {
      duration.mockRestore();
    }
  });

  it("gives local volume and waveform zoom sliders localized accessible names", () => {
    const t = useI18nStore.getState().t;
    render(<AudioPlayer />);

    expect(screen.getByRole("slider", { name: t.volume })).toBeTruthy();
    expect(screen.getByRole("slider", { name: t.zoom })).toBeTruthy();
  });

  it("keeps global playback shortcuts inert until local audio is ready", async () => {
    resetLrc([], null);
    render(<AudioPlayer />);
    audioControls.togglePlay();
    expect(playPauseSpy).not.toHaveBeenCalled();

    act(() => useLrcStore.setState({ audioPath: "/music/loading.mp3" }));
    await waitFor(() => expect(loadSpy).toHaveBeenCalledTimes(1));
    audioControls.togglePlay();
    expect(playPauseSpy).not.toHaveBeenCalled();

    act(() => wsHandlers.ready());
    audioControls.togglePlay();
    expect(playPauseSpy).toHaveBeenCalledOnce();
  });

  it("applies a dragged lyric marker through the timestamp store action", async () => {
    resetLrc([{ id: "drag-line", timestamp: 5, text: "drag target", syllables: [{ text: "drag target", time: 5 }] }], null);
    render(<AudioPlayer />);
    act(() => useLrcStore.setState({ audioPath: "/music/drag.mp3" }));
    await waitFor(() => expect(loadSpy).toHaveBeenCalled());
    act(() => wsHandlers.ready());
    const marker = document.querySelector(".lyric-marker")!;
    const pointer = (type: string, x: number) => { const event = new MouseEvent(type, { bubbles: true, button: 0, clientX: x }); Object.defineProperty(event, "pointerId", { value: 1 }); return event; };
    act(() => { marker.dispatchEvent(pointer("pointerdown", 0)); window.dispatchEvent(pointer("pointermove", 10)); window.dispatchEvent(pointer("pointerup", 10)); });
    expect(useLrcStore.getState().doc.lines[0]).toMatchObject({
      timestamp: 15,
      syllables: [{ text: "drag target", time: 15 }],
    });
  });

  it("keeps point marker borders in sync with the active lyric and playhead palette", async () => {
    resetLrc([
      { id: "first", timestamp: 5, text: "first" },
      { id: "second", timestamp: 10, text: "second" },
    ], null);
    render(<AudioPlayer />);
    act(() => useLrcStore.setState({ audioPath: "/music/markers.mp3", activeLineId: "first" }));
    await waitFor(() => expect(loadSpy).toHaveBeenCalled());
    act(() => wsHandlers.ready());

    const first = document.querySelector<HTMLElement>('.lyric-marker[data-time="5"]')!;
    const second = document.querySelector<HTMLElement>('.lyric-marker[data-time="10"]')!;
    expect(first.style.top).toBe("0px");
    expect(first.style.height).toBe("calc(100% - 9px)");
    expect(first.style.borderLeftColor).toBe("var(--ls-playhead)");
    expect(second.style.borderLeftColor).toBe("color-mix(in srgb, var(--ls-playhead) 78%, transparent)");

    act(() => useLrcStore.setState({ activeLineId: "second" }));
    expect(first.style.borderLeftColor).toBe("color-mix(in srgb, var(--ls-playhead) 78%, transparent)");
    expect(second.style.borderLeftColor).toBe("var(--ls-playhead)");
  });

  it("keeps a sought playhead near the leading quarter of a zoomed waveform", async () => {
    resetLrc([], null);
    render(<AudioPlayer />);
    act(() => useLrcStore.setState({ audioPath: "/music/anchor.mp3" }));
    await waitFor(() => expect(loadSpy).toHaveBeenCalled());
    expect(waveSurferCreate).toHaveBeenCalledWith(expect.objectContaining({ autoScroll: false, autoCenter: false }));
    act(() => wsHandlers.ready());

    act(() => wsHandlers.seeking(50));
    await waitFor(() => expect(wsMock.setScroll).toHaveBeenCalledWith(906));
  });

  it("temporarily respects manual waveform scrolling during playback", async () => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(10_000);
    try {
      resetLrc([], null);
      const { container } = render(<AudioPlayer />);
      act(() => useLrcStore.setState({ audioPath: "/music/manual-scroll.mp3" }));
      await waitFor(() => expect(loadSpy).toHaveBeenCalled());
      act(() => wsHandlers.ready());
      wsMock.setScroll.mockClear();
      fireEvent.wheel(container.querySelector(".ls-player-waveform")!, { deltaX: 100 });
      act(() => { wsHandlers.audioprocess(50); wsHandlers.timeupdate(50); });
      expect(wsMock.setScroll).not.toHaveBeenCalled();
      act(() => wsHandlers.seeking(50));
      await waitFor(() => expect(wsMock.setScroll).toHaveBeenCalledWith(906));
      wsMock.setScroll.mockClear();
      fireEvent.touchMove(container.querySelector(".ls-player-waveform")!);
      clock.mockReturnValue(12_001);
      act(() => wsHandlers.timeupdate(50));
      expect(wsMock.setScroll).toHaveBeenCalledWith(906);
    } finally {
      clock.mockRestore();
    }
  });

  it("does not recenter while the user drags the waveform scrollbar", async () => {
    resetLrc([], null);
    const { container } = render(<AudioPlayer />);
    act(() => useLrcStore.setState({ audioPath: "/music/scrollbar.mp3" }));
    await waitFor(() => expect(loadSpy).toHaveBeenCalled());
    act(() => wsHandlers.ready());
    wsMock.setScroll.mockClear();
    fireEvent.pointerDown(container.querySelector(".ls-player-waveform")!);
    act(() => wsHandlers.timeupdate(50));
    expect(wsMock.setScroll).not.toHaveBeenCalled();
  });

  it("repositions a paused playhead after the waveform viewport is resized", async () => {
    resetLrc([], null);
    setWaveformViewportWidth(400);
    render(<AudioPlayer />);
    act(() => useLrcStore.setState({ audioPath: "/music/resize-anchor.mp3" }));
    await waitFor(() => expect(loadSpy).toHaveBeenCalled());
    act(() => wsHandlers.ready());

    wsMock.setScroll.mockClear();
    setWaveformCurrentTime(50);
    act(() => wsHandlers.seeking(50));
    await waitFor(() => expect(wsMock.setScroll).toHaveBeenCalledWith(906));
    wsMock.setScroll.mockClear();
    setWaveformViewportWidth(200);
    act(() => window.dispatchEvent(new Event("resize")));

    await waitFor(() => expect(wsMock.setScroll).toHaveBeenCalledWith(953));
  });

  it("does not apply a cancelled marker drag", async () => {
    resetLrc([{ id: "cancel-line", timestamp: 5, text: "cancel target" }], null);
    render(<AudioPlayer />);
    act(() => useLrcStore.setState({ audioPath: "/music/cancel.mp3" }));
    await waitFor(() => expect(loadSpy).toHaveBeenCalled());
    act(() => wsHandlers.ready());
    const markers = document.querySelectorAll(".lyric-marker");
    const marker = markers[markers.length - 1];
    const pointer = (type: string, x: number) => { const event = new MouseEvent(type, { bubbles: true, button: 0, clientX: x }); Object.defineProperty(event, "pointerId", { value: 1 }); return event; };
    act(() => { marker.dispatchEvent(pointer("pointerdown", 0)); window.dispatchEvent(pointer("pointermove", 10)); window.dispatchEvent(pointer("pointercancel", 10)); window.dispatchEvent(pointer("pointerup", 10)); });
    expect(useLrcStore.getState().doc.lines[0].timestamp).toBe(5);
    expect(useLrcStore.getState()._history).toHaveLength(0);
  });

  it("restores the marker when an early glyph prevents moving the line", async () => {
    resetLrc([{ id: "bounded", timestamp: 5, text: "a", syllables: [{ text: "a", time: 0 }] }], null);
    render(<AudioPlayer />);
    act(() => useLrcStore.setState({ audioPath: "/music/bounded.mp3" }));
    await waitFor(() => expect(loadSpy).toHaveBeenCalled());
    act(() => wsHandlers.ready());
    const markers = document.querySelectorAll<HTMLElement>(".lyric-marker");
    const marker = markers[markers.length - 1];
    const pointer = (type: string, x: number) => { const event = new MouseEvent(type, { bubbles: true, button: 0, clientX: x }); Object.defineProperty(event, "pointerId", { value: 1 }); return event; };
    act(() => { marker.dispatchEvent(pointer("pointerdown", 10)); window.dispatchEvent(pointer("pointermove", 0)); window.dispatchEvent(pointer("pointerup", 0)); });
    expect(useLrcStore.getState().doc.lines[0].timestamp).toBe(5);
    expect(marker.dataset.time).toBe("5");
  });

  it("registers window drag listeners only during an active gesture", async () => {
    resetLrc([{ id: "listeners", timestamp: 5, text: "line" }], null);
    const add = vi.spyOn(window, "addEventListener");
    const remove = vi.spyOn(window, "removeEventListener");
    render(<AudioPlayer />);
    act(() => useLrcStore.setState({ audioPath: "/music/listeners.mp3" }));
    await waitFor(() => expect(loadSpy).toHaveBeenCalled());
    act(() => wsHandlers.ready());
    add.mockClear(); remove.mockClear();
    const markers = document.querySelectorAll(".lyric-marker");
    const marker = markers[markers.length - 1];
    const pointer = (type: string) => { const event = new MouseEvent(type, { bubbles: true, button: 0 }); Object.defineProperty(event, "pointerId", { value: 1 }); return event; };
    act(() => marker.dispatchEvent(pointer("pointerdown")));
    expect(add.mock.calls.filter(([type]) => type === "pointermove")).toHaveLength(1);
    act(() => window.dispatchEvent(pointer("pointercancel")));
    expect(remove.mock.calls.filter(([type]) => type === "pointermove")).toHaveLength(1);
    add.mockRestore(); remove.mockRestore();
  });

  beforeEach(() => {
    vi.mocked(invoke).mockReset();
    mockSuccessfulAudioStream();
    useToastStore.setState({ toasts: [] });
    loadSpy.mockClear();
    loadBlobSpy.mockClear();
    playPauseSpy.mockClear();
    wsMock.setScroll.mockClear();
    setWaveformViewportWidth(400);
    setWaveformCurrentTime(0);
    waveSurferCreate.mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it("keeps the waveform canvas visible without audio and hides the empty spectrogram", () => {
    resetLrc([], null);
    const showSpectrogram = useSettingsStore.getState().showSpectrogram;
    useSettingsStore.setState({ showSpectrogram: true });
    const view = render(<AudioPlayer />);
    try {
      expect(view.queryByText(/Open an audio file to display the waveform|오디오 파일을 열어 파형을 표시합니다|音声ファイルを開いて波形を表示します/)).toBeNull();
      const waveformAreas = view.container.querySelectorAll<HTMLDivElement>(".ls-panel > div:nth-child(-n+2)");
      expect([...waveformAreas].map((area) => area.style.display)).toEqual(["", "none"]);
    } finally {
      view.unmount();
      useSettingsStore.setState({ showSpectrogram });
    }
  });

  it("keeps the More menu in layout so it cannot cover the audio controls", () => {
    resetLrc([], null);
    const t = useI18nStore.getState().t;
    const view = render(<AudioPlayer />);
    fireEvent.click(view.getByRole("button", { name: t.playerMore }));

    const menu = view.getByRole("group", { name: t.playerMore });
    const openAudioControls = view.getByRole("button", { name: t.openAudio }).closest(".ls-audio-open-controls");
    expect(menu.className).not.toContain("absolute");
    expect(openAudioControls).not.toBeNull();
    expect(menu.compareDocumentPosition(openAudioControls!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("streams MP3 through WaveSurfer with bounded native peaks", async () => {
    resetLrc([], null);
    useLrcStore.setState({ audioPath: "/music/song.mp3" });

    render(<AudioPlayer />);

    await waitFor(() => expect(loadSpy).toHaveBeenCalledTimes(1));
    expect(loadSpy.mock.calls[0][0]).toMatch(/^lyrical-audio:\/\/localhost\//);
    expect(loadSpy.mock.calls[0][1]?.[0]).toEqual(new Float32Array([0, 0.5, -0.5, 0]));
    expect(loadSpy.mock.calls[0][2]).toBeCloseTo(1024 / 48_000);
    expect(loadBlobSpy).not.toHaveBeenCalled();
    expect(vi.mocked(invoke)).not.toHaveBeenCalledWith("read_audio_file", expect.anything());
    expect(vi.mocked(invoke)).toHaveBeenCalledWith("summarize_audio_stream", expect.objectContaining({
      streamUrl: expect.stringMatching(/^lyrical-audio:\/\/localhost\//),
    }));
  });

  it("uses the Windows playback URL while retaining the canonical URL for summary and cleanup", async () => {
    resetLrc([], null);
    const token = "1".repeat(64);
    const streamUrl = `lyrical-audio://localhost/${token}`;
    const playbackUrl = `http://lyrical-audio.localhost/${token}`;
    vi.mocked(invoke).mockImplementation((command: string) => {
      if (command === "prepare_audio_stream") return Promise.resolve({ streamUrl, playbackUrl, contentType: "audio/mpeg", fileBytes: 12, durationSeconds: 1, sampleRate: 48_000, channels: 1 }) as ReturnType<typeof invoke>;
      if (command === "summarize_audio_stream") return Promise.resolve(waveformSummaryBuffer()) as ReturnType<typeof invoke>;
      if (command === "read_audio_metadata") return Promise.resolve({ title: "", artist: "", album: "" }) as ReturnType<typeof invoke>;
      return Promise.resolve(undefined) as ReturnType<typeof invoke>;
    });
    useLrcStore.setState({ audioPath: "/music/windows.mp3" });
    const view = render(<AudioPlayer />);
    await waitFor(() => expect(loadSpy).toHaveBeenCalledWith(playbackUrl, expect.any(Array), expect.any(Number)));
    expect(vi.mocked(invoke)).toHaveBeenCalledWith("summarize_audio_stream", expect.objectContaining({ streamUrl }));
    view.unmount();
    await waitFor(() => expect(vi.mocked(invoke)).toHaveBeenCalledWith("revoke_audio_stream", { streamUrl }));
  });

  it("reports one media error and allows a subsequent track to load", async () => {
    resetLrc([], null);
    useLrcStore.getState().setAudioPath("/music/first.mp3");
    render(<AudioPlayer />);
    await waitFor(() => expect(loadSpy).toHaveBeenCalledTimes(1));
    act(() => { wsHandlers.ready(); wsHandlers.error(new Error("media failed")); wsHandlers.error(new Error("media failed")); });
    expect(useToastStore.getState().toasts).toHaveLength(1);
    expect(useLrcStore.getState().isPlaying).toBe(false);
    act(() => useLrcStore.getState().setAudioPath("/music/second.mp3"));
    await waitFor(() => expect(loadSpy).toHaveBeenCalledTimes(2));
    act(() => wsHandlers.ready());
    expect(useToastStore.getState().toasts).toHaveLength(1);
  });

  it("reports a rejected playback request once when a media error also arrives", async () => {
    resetLrc([], null);
    useLrcStore.getState().setAudioPath("/music/first.mp3");
    render(<AudioPlayer />);
    await waitFor(() => expect(loadSpy).toHaveBeenCalledTimes(1));
    act(() => wsHandlers.ready());
    playPauseSpy.mockImplementationOnce(() => Promise.reject(new Error("play rejected")) as never);
    await act(async () => { audioControls.togglePlay(); await Promise.resolve(); });
    act(() => wsHandlers.error(new Error("media failed")));
    expect(useToastStore.getState().toasts).toHaveLength(1);
    expect(useLrcStore.getState().isPlaying).toBe(false);
  });

  it("clears local playback state when restoring a lyrics-only snapshot", async () => {
    resetLrc([], null);
    useLrcStore.setState({ audioPath: "/music/old.mp3" });
    render(<AudioPlayer />);
    await waitFor(() => expect(loadSpy).toHaveBeenCalled());

    act(() => {
      useLrcStore.getState().setDuration(100);
      wsHandlers.audioprocess(42);
      wsHandlers.play();
    });
    expect(useLrcStore.getState()).toMatchObject({ currentTime: 42, duration: 100, isPlaying: true });

    act(() => useLrcStore.getState().restoreDoc(defaultDocument(), null, null));

    expect(useLrcStore.getState()).toMatchObject({ currentTime: 0, duration: 0, isPlaying: false });
  });

  it("loads the selected local file when Spotify mode is persisted but the user is logged out", async () => {
    resetLrc([], null);
    useLrcStore.setState({ audioPath: "/music/song.mp3" });
    useSettingsStore.setState({ spotifyMode: true, deviceMode: false });
    useServiceStore.setState({ isLoggedIn: false });

    render(<AudioPlayer />);

    await waitFor(() => expect(vi.mocked(invoke)).toHaveBeenCalledWith("prepare_audio_stream", expect.objectContaining({ path: "/music/song.mp3" })));
    await waitFor(() => expect(loadSpy).toHaveBeenCalledTimes(1));
  });

  it("shows a localized error when Spotify login cannot be initiated from the player", async () => {
    resetLrc([], null);
    useSettingsStore.setState({ spotifyMode: true, deviceMode: false, spotifyClientId: "client-id" });
    useServiceStore.setState({ isLoggedIn: false, startLogin: vi.fn().mockRejectedValue(new Error("callback listener failed")) });
    render(<AudioPlayer />);

    fireEvent.click(screen.getByRole("button", { name: useI18nStore.getState().t.spotifyConnect }));
    await waitFor(() => expect(useToastStore.getState().toasts).toHaveLength(1));
    expect(useToastStore.getState().toasts[0]).toMatchObject({ type: "error", message: useI18nStore.getState().t.toast.spotifyActionFailed });
  });

  it("prepares AIFF from the selected file path without moving bytes through JavaScript", async () => {
    resetLrc([], null);
    useLrcStore.setState({ audioPath: "C:/music/song.aiff" });

    render(<AudioPlayer />);

    await waitFor(() => expect(loadSpy).toHaveBeenCalledTimes(1));
    expect(vi.mocked(invoke)).toHaveBeenCalledWith("prepare_audio_stream", expect.objectContaining({ path: "C:/music/song.aiff" }));
    expect(loadBlobSpy).not.toHaveBeenCalled();
  });

  it("shows the localized guidance when audio exceeds the processing budget", async () => {
    vi.mocked(invoke).mockImplementation((command: string) => command === "prepare_audio_stream"
      ? Promise.reject(new Error("AUDIO_RESOURCE_LIMIT")) as ReturnType<typeof invoke>
      : Promise.resolve(undefined) as ReturnType<typeof invoke>);
    resetLrc([], null);
    useLrcStore.setState({ audioPath: "/music/long-song.mp3" });
    render(<AudioPlayer />);

    await waitFor(() => expect(useToastStore.getState().toasts[useToastStore.getState().toasts.length - 1]?.message)
      .toBe(useI18nStore.getState().t.toast.audioResourceLimit));
  });

  it("does not import audio tags when loading the selected audio fails", async () => {
    vi.mocked(invoke).mockImplementation((command: string) => command === "prepare_audio_stream"
      ? Promise.reject(new Error("AUDIO_RESOURCE_LIMIT")) as ReturnType<typeof invoke>
      : Promise.resolve(undefined) as ReturnType<typeof invoke>);
    resetLrc([], null);
    useLrcStore.setState({ audioPath: "/music/unplayable.mp3" });
    render(<AudioPlayer />);

    await waitFor(() => expect(useToastStore.getState().toasts[useToastStore.getState().toasts.length - 1]?.message)
      .toBe(useI18nStore.getState().t.toast.audioResourceLimit));

    expect(vi.mocked(invoke)).not.toHaveBeenCalledWith("read_audio_metadata", { path: "/music/unplayable.mp3" });
    expect(useLrcStore.getState().doc.metadata).toMatchObject({ title: "", artist: "" });
  });

  it("imports empty metadata fields after audio loads successfully", async () => {
    vi.mocked(invoke).mockImplementation((command: string) => command === "read_audio_metadata"
      ? Promise.resolve({ title: "Tagged title", artist: "Tagged artist", album: "" }) as ReturnType<typeof invoke>
      : command === "summarize_audio_stream"
        ? Promise.resolve(waveformSummaryBuffer()) as ReturnType<typeof invoke>
        : command === "prepare_audio_stream"
          ? Promise.resolve({ streamUrl: `lyrical-audio://localhost/${"1".repeat(64)}`, playbackUrl: `lyrical-audio://localhost/${"1".repeat(64)}`, contentType: "audio/mpeg", fileBytes: 1, durationSeconds: 1, sampleRate: 48_000, channels: 1 }) as ReturnType<typeof invoke>
          : Promise.resolve(undefined) as ReturnType<typeof invoke>);
    resetLrc([], null);
    useLrcStore.setState({ audioPath: "/music/valid.mp3" });
    render(<AudioPlayer />);

    await waitFor(() => expect(useLrcStore.getState().doc.metadata).toMatchObject({
      title: "Tagged title", artist: "Tagged artist",
    }));
  });

  it("publishes decoded detail after loading and clears it when audio is unloaded", async () => {
    resetLrc([], null); useLrcStore.setState({ audioPath: "/music/song.wav" });
    render(<AudioPlayer />);
    await waitFor(() => expect(useWaveformStore.getState().source).not.toBeNull());
    expect([...useWaveformStore.getState().source!.getEnvelope(0, 1, 4)!.min]).toEqual([0, -.25, -.5, 0]);
    act(() => useLrcStore.setState({ audioPath: null }));
    expect(useWaveformStore.getState().source).toBeNull();
  });

});

describe("AudioPlayer — loop-line boundary (audioprocess handler)", () => {
  beforeEach(() => {
    seekToSpy.mockClear();
    playSpy.mockClear();
    for (const k of Object.keys(wsHandlers)) delete wsHandlers[k];
  });

  afterEach(() => cleanup());

  it("seeks back to the loop line's start once playback reaches the next stamped line", () => {
    resetLrc(
      [
        { id: "a", timestamp: 10, text: "loop me" },
        { id: "b", timestamp: 20, text: "next line" },
      ],
      "a"
    );
    render(<AudioPlayer />);
    const audioprocess = wsHandlers["audioprocess"];
    expect(audioprocess).toBeDefined();

    // 아직 구간(10~20) 안 — 되돌리지 않음
    audioprocess(15);
    expect(seekToSpy).not.toHaveBeenCalled();

    // 다음 스탬프 줄(20) 도달 — 반복 대상 줄 시작(10)으로 되돌림. duration=100 기준 10/100=0.1
    audioprocess(20);
    expect(seekToSpy).toHaveBeenCalledWith(0.1);
  });

  it("loops to the end of the track when the loop line is the last stamped line", () => {
    resetLrc([{ id: "a", timestamp: 10, text: "only line" }], "a");
    render(<AudioPlayer />);
    const audioprocess = wsHandlers["audioprocess"];

    // 다음 스탬프 줄이 없으므로 트랙 끝(getDuration()=100)이 구간 끝
    audioprocess(50);
    expect(seekToSpy).not.toHaveBeenCalled();

    audioprocess(100);
    expect(seekToSpy).toHaveBeenCalledWith(0.1);
  });

  it("restarts the final line at track finish", () => {
    resetLrc([{ id: "a", timestamp: 90, text: "last" }], "a");
    render(<AudioPlayer />);
    wsHandlers["finish"]();
    expect(seekToSpy).toHaveBeenCalledWith(.9);
    expect(playSpy).toHaveBeenCalledTimes(1);
  });

  it("gives line repeat priority over whole-track repeat at track finish", () => {
    resetLrc([{ id: "a", timestamp: 90, text: "last" }], "a");
    const { getByRole } = render(<AudioPlayer />);
    const t = useI18nStore.getState().t;
    fireEvent.click(getByRole("button", { name: t.playerMore }));
    fireEvent.click(getByRole("button", { name: t.tooltipLoop }));
    wsHandlers["finish"]();
    expect(seekToSpy).toHaveBeenCalledWith(.9);
    expect(seekToSpy).not.toHaveBeenCalledWith(0);
  });

  it("does not loop stale local audio while an external source is active", () => {
    resetLrc([{ id: "a", timestamp: 10, text: "first" }, { id: "b", timestamp: 20, text: "next" }], "a");
    render(<AudioPlayer />);
    act(() => useSettingsStore.setState({ deviceMode: true }));
    wsHandlers["audioprocess"](20); wsHandlers["finish"]();
    expect(seekToSpy).not.toHaveBeenCalled();
    expect(playSpy).not.toHaveBeenCalled();
    act(() => useSettingsStore.setState({ deviceMode: false }));
  });

  it("does not seek repeatedly for adjacent equal timestamps", () => {
    resetLrc([{ id: "a", timestamp: 10, text: "first" }, { id: "b", timestamp: 10, text: "same" },
      { id: "c", timestamp: 20, text: "next" }], "a");
    render(<AudioPlayer />);
    wsHandlers["audioprocess"](11);
    expect(seekToSpy).not.toHaveBeenCalled();
    wsHandlers["audioprocess"](20);
    expect(seekToSpy).toHaveBeenCalledWith(.1);
  });

  it("does nothing when no line is set to loop", () => {
    resetLrc([{ id: "a", timestamp: 10, text: "loop me" }, { id: "b", timestamp: 20, text: "next" }], null);
    render(<AudioPlayer />);
    const audioprocess = wsHandlers["audioprocess"];

    audioprocess(20);
    expect(seekToSpy).not.toHaveBeenCalled();
  });
});

describe('AudioPlayer — source ownership', () => {
  afterEach(cleanup);
  it('releases a late prepared stream before loading the replacement', async () => {
    let resolveFirst!: (value: unknown) => void;
    const first = new Promise<unknown>((resolve) => { resolveFirst = resolve; });
    const firstUrl = `lyrical-audio://localhost/${"1".repeat(64)}`;
    const secondUrl = `lyrical-audio://localhost/${"2".repeat(64)}`;
    let count = 0;
    vi.mocked(invoke).mockReset();
    loadSpy.mockClear();
    vi.mocked(invoke).mockImplementation((command: string) => {
      if (command === "prepare_audio_stream") {
        count += 1;
        if (count === 1) return first as ReturnType<typeof invoke>;
        return Promise.resolve({ streamUrl: secondUrl, playbackUrl: secondUrl, durationSeconds: 1 }) as ReturnType<typeof invoke>;
      }
      if (command === "summarize_audio_stream") return Promise.resolve(waveformSummaryBuffer()) as ReturnType<typeof invoke>;
      if (command === "read_audio_metadata") return Promise.resolve({ title: "", artist: "", album: "" }) as ReturnType<typeof invoke>;
      return Promise.resolve(undefined) as ReturnType<typeof invoke>;
    });
    useSettingsStore.setState({ spotifyMode: false, deviceMode: false });
    resetLrc([], null);
    useLrcStore.getState().setAudioPath('/first.mp3');
    render(<AudioPlayer />);
    await waitFor(() => expect(count).toBe(1));
    act(() => useLrcStore.getState().setAudioPath('/second.mp3'));
    await act(async () => { resolveFirst({ streamUrl: firstUrl, playbackUrl: firstUrl }); await first; });
    await waitFor(() => expect(loadSpy).toHaveBeenCalledWith(secondUrl, expect.any(Array), expect.any(Number)));
    expect(loadSpy).not.toHaveBeenCalledWith(firstUrl, expect.anything(), expect.anything());
    const calls = vi.mocked(invoke).mock.calls;
    const revoked = calls.findIndex(([command, args]) => command === "revoke_audio_stream" && (args as { streamUrl?: string })?.streamUrl === firstUrl);
    const secondPrepare = calls.findIndex(([command], index) => command === "prepare_audio_stream" && calls.slice(0, index).some(([earlier]) => earlier === "prepare_audio_stream"));
    expect(revoked).toBeGreaterThanOrEqual(0);
    expect(revoked).toBeLessThan(secondPrepare);
  });
  it('reloads a reselected path and ignores events from the replaced engine', async () => {
    vi.mocked(invoke).mockReset(); mockSuccessfulAudioStream();
    loadSpy.mockClear();
    useSettingsStore.setState({spotifyMode:false,deviceMode:false});
    resetLrc([],null); useLrcStore.getState().setAudioPath('/same.mp3');
    render(<AudioPlayer />); await waitFor(()=>expect(vi.mocked(invoke).mock.calls.filter(([command]) => command === "prepare_audio_stream")).toHaveLength(1));
    await waitFor(()=>expect(loadSpy).toHaveBeenCalledTimes(1));
    const preparedUrl = loadSpy.mock.calls[0][0];
    const oldReady=wsHandlers.ready, oldProcess=wsHandlers.audioprocess;
    act(()=>useLrcStore.getState().setAudioPath('/same.mp3'));
    await waitFor(()=>expect(vi.mocked(invoke).mock.calls.filter(([command]) => command === "prepare_audio_stream")).toHaveLength(2));
    const calls = vi.mocked(invoke).mock.calls;
    const revokeIndex = calls.findIndex(([command, args]) => command === "revoke_audio_stream"
      && (args as { streamUrl?: string } | undefined)?.streamUrl === preparedUrl);
    const secondPrepareIndex = calls.findIndex(([command], index) => command === "prepare_audio_stream"
      && calls.slice(0, index).filter(([previous]) => previous === "prepare_audio_stream").length === 1);
    expect(revokeIndex).toBeGreaterThanOrEqual(0);
    expect(revokeIndex).toBeLessThan(secondPrepareIndex);
    act(()=>{ useLrcStore.setState({duration:42,currentTime:5}); oldReady(); oldProcess(90); });
    expect(useLrcStore.getState().duration).toBe(42); expect(useLrcStore.getState().currentTime).toBe(5);
  });
});

it('reattaches an enabled spectrogram after replacing the audio engine', async () => {
  spectrumCreate.mockClear(); vi.mocked(invoke).mockReset(); mockSuccessfulAudioStream();
  useSettingsStore.setState({spotifyMode:false,deviceMode:false,showSpectrogram:true});
  resetLrc([],null); useLrcStore.getState().setAudioPath('/spectrogram.mp3');
  const view=render(<AudioPlayer />);
  try {
    await waitFor(()=>expect(spectrumCreate).toHaveBeenCalledTimes(1));
    expect(wsMock.setOptions).toHaveBeenCalledWith({});
    const spectrumOptions = spectrumCreate.mock.calls[0]?.[0];
    expect(spectrumOptions).toMatchObject({
      sampleRate: 48_000,
      frequencyMax: 24_000,
    });
    expect(spectrumOptions?.frequenciesDataUrl).toMatch(/^blob:/);
    act(()=>useLrcStore.getState().setAudioPath('/spectrogram.mp3'));
    await waitFor(()=>expect(spectrumCreate).toHaveBeenCalledTimes(2));
  } finally { view.unmount(); useSettingsStore.setState({showSpectrogram:false}); }
});

it("keeps the spectrogram data URL alive until its plugin is destroyed", async () => {
  const original = Object.getOwnPropertyDescriptor(URL, "createObjectURL");
  const originalRevoke = Object.getOwnPropertyDescriptor(URL, "revokeObjectURL");
  const createObjectURL = vi.fn((_blob: Blob) => "blob:waveform-summary");
  const revokeObjectURL = vi.fn();
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectURL });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeObjectURL });
  spectrumCreate.mockClear();
  vi.mocked(invoke).mockReset(); mockSuccessfulAudioStream();
  useSettingsStore.setState({ spotifyMode: false, deviceMode: false, showSpectrogram: true });
  resetLrc([], null); useLrcStore.getState().setAudioPath("/spectrogram-lifetime.mp3");
  const view = render(<AudioPlayer />);
  try {
    await waitFor(() => expect(spectrumCreate).toHaveBeenCalled());
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const [blob] = createObjectURL.mock.calls[0] ?? [];
    expect(blob?.type).toBe("application/json");
    const channels = JSON.parse(await blob.text()) as number[][][];
    expect(channels).toHaveLength(1);
    expect(channels[0]).toHaveLength(1);
    expect(channels[0]?.[0]).toHaveLength(64);
    expect(revokeObjectURL).not.toHaveBeenCalled();
  } finally {
    view.unmount();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:waveform-summary");
    if (original) Object.defineProperty(URL, "createObjectURL", original);
    else Reflect.deleteProperty(URL, "createObjectURL");
    if (originalRevoke) Object.defineProperty(URL, "revokeObjectURL", originalRevoke);
    else Reflect.deleteProperty(URL, "revokeObjectURL");
    useSettingsStore.setState({ showSpectrogram: false });
  }
});

it('retains decoded waveform data when only the lyric document changes', async () => {
  vi.mocked(invoke).mockReset(); mockSuccessfulAudioStream();
  useSettingsStore.setState({spotifyMode:false,deviceMode:false}); resetLrc([],null);
  useLrcStore.getState().setAudioPath('/kept.mp3'); const view=render(<AudioPlayer />);
  try {
    await waitFor(()=>expect(useWaveformStore.getState().source).not.toBeNull());
    const source=useWaveformStore.getState().source;
    act(()=>useLrcStore.setState(s=>({_documentSession:s._documentSession+1})));
    expect(useWaveformStore.getState().source).toBe(source);
  } finally { view.unmount(); }
});
it('keeps the selected volume when the audio engine is replaced', async () => {
  const volumeSpy=vi.spyOn(wsMock,'setVolume');
  vi.mocked(invoke).mockReset(); mockSuccessfulAudioStream();
  useSettingsStore.setState({spotifyMode:false,deviceMode:false}); resetLrc([],null);
  useLrcStore.getState().setAudioPath('/volume.mp3'); const view=render(<AudioPlayer />);
  try {
    fireEvent.change(view.container.querySelector('input[max="1"]')!,{target:{value:'0.25'}});
    expect(volumeSpy).toHaveBeenLastCalledWith(.25); volumeSpy.mockClear();
    act(()=>useLrcStore.getState().setAudioPath('/volume.mp3'));
    expect(volumeSpy).toHaveBeenCalledWith(.25);
  } finally { view.unmount(); volumeSpy.mockRestore(); }
});

it("exposes waveform and seek bar selection states", async () => {
  const { useI18nStore } = await import("../../stores/useI18nStore");
  useSettingsStore.setState({ spotifyMode: false, deviceMode: false, youtubeMode: false });
  resetLrc([], null);
  const { getByRole } = render(<AudioPlayer />), t = useI18nStore.getState().t;
  expect(getByRole("button", { name: t.tooltipViewWaveform }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(getByRole("button", { name: t.tooltipViewSeekBar }));
  expect(getByRole("button", { name: t.tooltipViewSeekBar }).getAttribute("aria-pressed")).toBe("true");
  expect(getByRole("button", { name: t.tooltipViewWaveform }).getAttribute("aria-pressed")).toBe("false");
});


it("does not offer local playback speed while Spotify mode is selected", () => {
  cleanup();
  useSettingsStore.setState({ spotifyMode: true, deviceMode: false });
  useServiceStore.setState({ isLoggedIn: false });
  const t = useI18nStore.getState().t;
  const view = render(<AudioPlayer />);
  expect(view.queryByRole("button", { name: new RegExp(t.playerSpeed) })).toBeNull();
  cleanup();
});
