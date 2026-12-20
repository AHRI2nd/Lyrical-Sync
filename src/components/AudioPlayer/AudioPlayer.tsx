import { useEffect, useRef, useState, useCallback, useMemo, lazy, Suspense } from "react";
import WaveSurfer from "wavesurfer.js";
import RegionsPlugin from "wavesurfer.js/dist/plugins/regions.esm.js";
// 스펙트로그램 플러그인(~36KB)은 토글로 켰을 때만 필요 → 동적 임포트로 초기 번들에서 제외
import { invoke } from "@tauri-apps/api/core";
import { useLrcStore } from "../../stores/useLrcStore";
import { useShallow } from "zustand/react/shallow";
import { useI18nStore } from "../../stores/useI18nStore";
import { toast } from "../../stores/useToastStore";
import { useServiceStore } from "../../stores/useServiceStore";
import { useSettingsStore } from "../../stores/useSettingsStore";
import { beginWaveformPreparation, clearWaveform, publishWaveformSummary } from "../../stores/useWaveformStore";
import { getLinePlaybackRange } from "../../utils/linePlaybackRange";
import { audioControls } from "../../utils/audioControls";
import { parseAudioWaveformSummary, type AudioWaveformSummary } from "../../utils/audioWaveformSummary";
import { activateSpotifyPlayer } from "../../utils/spotifyPlayer";
import { formatDisplayTime } from "../../utils/lrcParser";
import { ServicePlayerPanel } from "../Service/ServicePlayerPanel";
import { DevicePlayerPanel } from "../Service/DevicePlayerPanel";
import { TrackInfoHeader } from "./TrackInfoHeader";
import { SeekBar } from "./SeekBar";
import { NoTrackAlert } from "./NoTrackAlert";
import { useYouTubeLoad } from "./useYouTubeLoad";
import { TransportControls } from "./TransportControls";
import { SpeedControl } from "./SpeedControl";
// YouTube 모드일 때만 필요 → 지연 로드(초기 번들 절감)
const YouTubeModal = lazy(() => import("./YouTubeModal").then((m) => ({ default: m.YouTubeModal })));
import { VolumeIcon, ZoomIcon, FileGlyph, YouTubeGlyph, YouTubeLinkIcon } from "./icons";

const audioSessionId = crypto.randomUUID();
let audioSessionInitialization: Promise<void> | undefined;
function initializeAudioSession(): Promise<void> {
  if (!audioSessionInitialization) {
    audioSessionInitialization = invoke<void>("initialize_audio_stream_session", { sessionId: audioSessionId })
      .catch((error) => { audioSessionInitialization = undefined; throw error; });
  }
  return audioSessionInitialization;
}

const SPEED_STEPS = [0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0];

// Zoom slider uses a logarithmic scale so that equal slider movements produce
// equal *ratios* of zoom change (better UX) and the default sits exactly at
// the visual center (level 50 out of 0–100).
//   level=0   → 10 px/s  (zoomed out)
//   level=50  → ~71 px/s (default, center)
//   level=100 → 500 px/s (zoomed in)
const ZOOM_PX_MIN = 10;
const ZOOM_PX_MAX = 500;
const ACTIVE_LYRIC_MARKER_COLOR = "var(--ls-playhead)";
const INACTIVE_LYRIC_MARKER_COLOR = "color-mix(in srgb, var(--ls-playhead) 78%, transparent)";
const PLAYHEAD_VIEWPORT_ANCHOR = 0.235;
const zoomLevelToPixels = (level: number) =>
  Math.round(ZOOM_PX_MIN * Math.pow(ZOOM_PX_MAX / ZOOM_PX_MIN, level / 100));

interface AudioPlayerProps {
  onSpotifySearch?: () => void;
  onSpotifyNoClientId?: () => void;
}

export function AudioPlayer({ onSpotifySearch, onSpotifyNoClientId }: AudioPlayerProps = {}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const spectrogramContainerRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const regionsRef = useRef<ReturnType<typeof RegionsPlugin.create> | null>(null);
  const isLoopingRef = useRef(false);
  const playbackRateRef = useRef(1.0);
  const zoomDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isPlaying, setIsPlayingLocal] = useState(false);
  const [isAudioReady, setIsAudioReady] = useState(false);
  const [duration, setDurationLocal] = useState(0);
  const [spectrogramData, setSpectrogramData] = useState<{
    audioPath: string;
    audioSelection: number;
    summary: AudioWaveformSummary;
  } | null>(null);
  const [currentTime, setCurrentTimeLocal] = useState(0);
  const [zoomLevel, setZoomLevel] = useState(50); // 0–100, center=50
  const [volume, setVolume] = useState(1.0);
  const [isLooping, setIsLooping] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [viewMode, setViewMode] = useState<"waveform" | "bar">("waveform");
  const [showNoTrackAlert, setShowNoTrackAlert] = useState(false);
  const streamCleanupRef = useRef<Promise<void>>(Promise.resolve());
  const mediaErrorRef = useRef(false);
  const reportMediaError = useCallback((ws: WaveSurfer, error: unknown) => {
    if (wsRef.current !== ws || mediaErrorRef.current || (error instanceof Error && error.name === "AbortError")) return;
    mediaErrorRef.current = true;
    setIsAudioReady(false);
    setIsPlayingLocal(false);
    useLrcStore.getState().setIsPlaying(false);
    toast.error(useI18nStore.getState().t.toast.audioLoadFailed);
  }, []);
  const handlePlayback = useCallback((ws: WaveSurfer, action: () => unknown) => {
    try {
      void Promise.resolve(action()).catch((error) => reportMediaError(ws, error));
    } catch (error) {
      reportMediaError(ws, error);
    }
  }, [reportMediaError]);

  // 자체 로컬 상태(currentTimeLocal 등)로 UI를 그리므로 스토어 currentTime은 구독하지 않음
  const { audioPath, setCurrentTime, setIsPlaying, setDuration, openAudio, setAudioPath } = useLrcStore(
    useShallow((s) => ({
      audioPath: s.audioPath, setCurrentTime: s.setCurrentTime, setIsPlaying: s.setIsPlaying,
      setDuration: s.setDuration, openAudio: s.openAudio, setAudioPath: s.setAudioPath,
    }))
  );
  const audioSelection = useLrcStore(s => s._audioSelection);
  const lines = useLrcStore((s) => s.doc.lines);
  const metadata = useLrcStore((s) => s.doc.metadata);
  const activeLineId = useLrcStore((s) => s.activeLineId);
  const [showMarkers, setShowMarkers] = useState(true);
  const { t } = useI18nStore();
  const { isLoggedIn, startLogin, fetchCurrentlyPlaying, transferPlaybackToApp } = useServiceStore();
  const {
    spotifyMode, spotifyClientId, youtubeMode, deviceMode,
    showSpectrogram, setShowSpectrogram,
  } = useSettingsStore();
  const isServiceMode = isLoggedIn && spotifyMode;

  const {
    ytUrl, ytLoading, ytError, ytModalOpen,
    setYtUrl, setYtError, setYtModalOpen,
    handleYtLoad, handleYtCancel, handleYtModalClose,
  } = useYouTubeLoad(setAudioPath);

  useEffect(() => {
    if (!containerRef.current) return;

    let disposed = false;
    const container = containerRef.current;
    let manualScrollUntil = 0;
    let pointerActive = false;
    const deferFollow = () => { manualScrollUntil = Date.now() + 2000; };
    const beginPointer = () => { pointerActive = true; deferFollow(); };
    const endPointer = () => { if (pointerActive) { pointerActive = false; deferFollow(); } };
    container.addEventListener("wheel", deferFollow, { passive: true });
    container.addEventListener("touchmove", deferFollow, { passive: true });
    container.addEventListener("pointerdown", beginPointer);
    window.addEventListener("pointerup", endPointer);
    window.addEventListener("pointercancel", endPointer);
    window.addEventListener("blur", endPointer);
    mediaErrorRef.current = false;
    const ws = WaveSurfer.create({
      container,
      waveColor: "#b8a8e8",
      progressColor: "#d3c4fa",
      cursorColor: "#e8bb72",
      height: 100,
      barWidth: 2,
      barGap: 2,
      normalize: true,
      interact: true,
      autoScroll: false,
      autoCenter: false,
    });
    // Windows의 가로 스크롤바가 파형 하단을 가리는 문제 방지
    ws.getWrapper().classList.add("ws-scroll");
    const playhead = ws.getWrapper().querySelector<HTMLElement>('[part="cursor"]');
    if (playhead) {
      playhead.style.top = "0";
      playhead.style.height = "calc(100% - 9px)";
    }
    const keepPlayheadAtLeadingQuarter = (time: number) => {
      const wrapper = ws.getWrapper();
      const duration = ws.getDuration();
      const viewportWidth = ws.getWidth();
      const waveformWidth = wrapper.scrollWidth;
      if (duration <= 0 || viewportWidth <= 0 || waveformWidth <= viewportWidth) return;
      const maxScroll = waveformWidth - viewportWidth;
      const playheadX = Math.max(0, Math.min(1, time / duration)) * waveformWidth;
      ws.setScroll(Math.max(0, Math.min(maxScroll, playheadX - viewportWidth * PLAYHEAD_VIEWPORT_ANCHOR)));
    };
    let resizeFrame: number | null = null;
    const updatePlayheadAfterResize = () => {
      if (resizeFrame !== null) cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = null;
        if (!disposed && wsRef.current === ws && !pointerActive && Date.now() >= manualScrollUntil) keepPlayheadAtLeadingQuarter(ws.getCurrentTime());
      });
    };
    window.addEventListener("resize", updatePlayheadAfterResize);

    // 가사 타임스탬프 마커 플러그인
    const regions = ws.registerPlugin(RegionsPlugin.create());
    regionsRef.current = regions;

    // 파형의 가사 마커 클릭 → 해당 줄 선택 (에디터가 activeLineId 변경에 따라 자동 스크롤)
    regions.on("region-clicked", (region, e) => {
      if (typeof region.id === "string" && region.id.startsWith("lyric:")) {
        e.stopPropagation(); // 파형 탐색(시크) 방지
        useLrcStore.getState().setActiveLineId(region.id.slice("lyric:".length));
      }
    });

    // Spotify/기기 감지 모드에선 로컬 파형이 전역 재생상태(currentTime/isPlaying/duration)를
    // 덮어쓰지 않도록 차단(해당 모드가 단일 소스). 로컬 UI 상태(*Local)는 항상 갱신.
    const inService = () => {
      const settings = useSettingsStore.getState();
      return (useServiceStore.getState().isLoggedIn && settings.spotifyMode) || settings.deviceMode;
    };

    let mediaReady = false;
    let lastMediaDuration = 0;
    const media = ws.getMediaElement();
    const syncMediaDuration = () => {
      if (disposed || wsRef.current !== ws || !mediaReady) return;
      const nextDuration = ws.getDuration();
      if (!Number.isFinite(nextDuration) || nextDuration <= 0 || nextDuration === lastMediaDuration) return;
      lastMediaDuration = nextDuration;
      setDurationLocal(nextDuration);
      if (!inService()) setDuration(nextDuration);
    };
    media.addEventListener("durationchange", syncMediaDuration);

    ws.on("error", (error) => {
      if (!disposed) reportMediaError(ws, error);
    });
    ws.on("ready", () => {
      if (disposed || wsRef.current !== ws) return;
      mediaReady = true;
      syncMediaDuration();
      setIsAudioReady(true);
      // 새 오디오 로드 시 미디어 엘리먼트가 배속을 1.0으로 초기화하므로 재적용
      if (playbackRateRef.current !== 1.0) {
        ws.setPlaybackRate(playbackRateRef.current);
      }
    });
    ws.on("audioprocess", (t) => {
      if (disposed || wsRef.current !== ws) return;
      syncMediaDuration();
      if (!pointerActive && Date.now() >= manualScrollUntil) keepPlayheadAtLeadingQuarter(t);
      setCurrentTimeLocal(t);
      if (!inService()) setCurrentTime(t);
      const { loopLineId, doc } = useLrcStore.getState();
      const range = !inService() ? getLinePlaybackRange(doc.lines, loopLineId, ws.getDuration()) : null;
      if (range && t >= range.end) ws.seekTo(range.start / ws.getDuration());
    });
    ws.on("seeking", (t) => {
      if (disposed || wsRef.current !== ws) return;
      syncMediaDuration();
      manualScrollUntil = 0;
      requestAnimationFrame(() => {
        if (!disposed && wsRef.current === ws) keepPlayheadAtLeadingQuarter(t);
      });
      setCurrentTimeLocal(t);
      if (!inService()) setCurrentTime(t);
    });
    ws.on("timeupdate", (t) => {
      if (disposed || wsRef.current !== ws) return;
      if (!pointerActive && Date.now() >= manualScrollUntil) keepPlayheadAtLeadingQuarter(t);
    });
    ws.on("play", () => {
      if (disposed || wsRef.current !== ws) return; setIsPlayingLocal(true); if (!inService()) setIsPlaying(true); });
    ws.on("pause", () => {
      if (disposed || wsRef.current !== ws) return; setIsPlayingLocal(false); if (!inService()) setIsPlaying(false); });
    ws.on("finish", () => {
      if (disposed || wsRef.current !== ws) return;
      syncMediaDuration();
      const { loopLineId, doc } = useLrcStore.getState();
      const range = !inService() ? getLinePlaybackRange(doc.lines, loopLineId, ws.getDuration()) : null;
      if (range) {
        ws.seekTo(range.start / ws.getDuration());
        handlePlayback(ws, () => ws.play());
      } else if (isLoopingRef.current && !inService()) {
        ws.seekTo(0);
        handlePlayback(ws, () => ws.play());
      } else {
        setIsPlayingLocal(false);
        if (!inService()) setIsPlaying(false);
      }
    });

    wsRef.current = ws;
    return () => {
      disposed = true;
      media.removeEventListener("durationchange", syncMediaDuration);
      container.removeEventListener("wheel", deferFollow);
      container.removeEventListener("touchmove", deferFollow);
      container.removeEventListener("pointerdown", beginPointer);
      window.removeEventListener("pointerup", endPointer);
      window.removeEventListener("pointercancel", endPointer);
      window.removeEventListener("blur", endPointer);
      window.removeEventListener("resize", updatePlayheadAfterResize);
      if (resizeFrame !== null) cancelAnimationFrame(resizeFrame);
      ws.destroy();
      clearWaveform();
    };
  }, [setCurrentTime, audioPath, audioSelection, spotifyMode, deviceMode, handlePlayback, reportMediaError]);

  useEffect(() => {
    audioControls.togglePlay = () => {
      if (!audioPath || !isAudioReady || isServiceMode || deviceMode) return;
      const ws = wsRef.current;
      if (ws) handlePlayback(ws, () => ws.playPause());
    };
    audioControls.pause = () => wsRef.current?.pause();
    audioControls.skip = (delta: number) => {
      const ws = wsRef.current;
      if (!ws) return;
      if (useLrcStore.getState().loopLineId) useLrcStore.getState().setLoopLine(null);
      const d = ws.getDuration();
      if (!d) return;
      const t = Math.max(0, Math.min(d, ws.getCurrentTime() + delta));
      ws.seekTo(t / d);
    };
    audioControls.stopAndReset = () => {
      const ws = wsRef.current;
      if (!ws) return;
      if (useLrcStore.getState().loopLineId) useLrcStore.getState().setLoopLine(null);
      ws.pause();
      ws.seekTo(0);
      setCurrentTimeLocal(0);
      setCurrentTime(0);
    };
    audioControls.seekTo = (seconds: number) => {
      const ws = wsRef.current;
      if (!ws) return;
      const d = ws.getDuration();
      if (!d) return;
      ws.seekTo(Math.max(0, Math.min(1, seconds / d)));
    };
  });

  // 언마운트 시 debounce 타이머 정리
  useEffect(() => () => {
    if (zoomDebounceRef.current) clearTimeout(zoomDebounceRef.current);
  }, []);

  useEffect(() => {
    // Spotify/기기 감지 모드에서는 로컬 오디오를 재생하지 않는다. audioPath는 파일 모드
    // 때의 값이 모드 전환 후에도 스토어에 남아있을 수 있어(전환 시 일부러 안 지움 —
    // 파일 모드로 돌아오면 다시 쓰도록), 여기서 걸러야 크래시 복구 후 엉뚱한 파일을
    // 다시 로드 시도하는 걸 막을 수 있다.
    clearWaveform();
    setSpectrogramData(null);
    if (!wsRef.current || isServiceMode || deviceMode) return;
    if (!audioPath) {
      setIsAudioReady(false);
      setIsPlayingLocal(false);
      setCurrentTimeLocal(0);
      setDurationLocal(0);
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      return;
    }
    let cancelled = false;
    let nativeOperation: Promise<unknown> | null = null;
    let streamUrl: string | null = null;
    const runId = `audio-${crypto.randomUUID()}`;
    const previousCleanup = streamCleanupRef.current;
    const ownerDocumentSession = useLrcStore.getState()._documentSession;

    setIsAudioReady(false);
    // ready 이벤트가 올 때까지 이전 트랙의 시간/재생 상태가 남아 있으면 스탬프와 UI가
    // 잘못된 곡 기준으로 동작할 수 있다. 로드를 시작하는 즉시 둘 다 초기화한다.
    setIsPlayingLocal(false);
    setCurrentTimeLocal(0);
    setDurationLocal(0);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);

    const isCurrentSelection = () => {
      const store = useLrcStore.getState();
      return !cancelled && store._documentSession === ownerDocumentSession
        && store.audioPath === audioPath && store._audioSelection === audioSelection;
    };

    void (async () => {
      await previousCleanup;
      if (!isCurrentSelection() || !wsRef.current) return;
      beginWaveformPreparation(audioPath);
      try {
        await initializeAudioSession();
        if (!isCurrentSelection() || !wsRef.current) return;
        const prepareOperation = invoke<{
          streamUrl: string;
          playbackUrl: string;
          contentType: string;
          fileBytes: number;
          durationSeconds: number;
          sampleRate: number;
          channels: number;
        }>("prepare_audio_stream", { path: audioPath, runId, sessionId: audioSessionId }).then((prepared) => {
          streamUrl = prepared.streamUrl;
          return prepared;
        });
        nativeOperation = prepareOperation;
        const prepared = await prepareOperation;
        if (nativeOperation === prepareOperation) nativeOperation = null;
        if (!isCurrentSelection()) return;

        const summaryOperation = invoke<ArrayBuffer>("summarize_audio_stream", {
          streamUrl: prepared.streamUrl,
          runId,
          sessionId: audioSessionId,
        });
        nativeOperation = summaryOperation;
        const summaryBytes = await summaryOperation;
        if (nativeOperation === summaryOperation) nativeOperation = null;
        const summary = parseAudioWaveformSummary(summaryBytes);
        if (!isCurrentSelection()) return;

        publishWaveformSummary(audioPath, summary);
        setSpectrogramData({ audioPath, audioSelection, summary });
        const ws = wsRef.current;
        if (!ws) return;
        await ws.load(prepared.playbackUrl, [summary.peaks], summary.duration);
        if (!isCurrentSelection()) return;

        void invoke<{ title: string; artist: string; album: string }>("read_audio_metadata", { path: audioPath })
          .then((metadata) => {
            const store = useLrcStore.getState();
            if (!isCurrentSelection() || store._documentSession !== ownerDocumentSession) return;
            const current = store.doc.metadata;
            const patch: { title?: string; artist?: string; album?: string } = {};
            if (!current.title.trim() && metadata.title) patch.title = metadata.title;
            if (!current.artist.trim() && metadata.artist) patch.artist = metadata.artist;
            if (!current.album.trim() && metadata.album) patch.album = metadata.album;
            if (Object.keys(patch).length > 0) store.setAudioMetadata(patch);
          })
          .catch(() => {});
      } catch (error) {
        if (streamUrl) {
          void invoke("revoke_audio_stream", { streamUrl }).catch(() => {});
          streamUrl = null;
        }
        if (!isCurrentSelection()) return;
        clearWaveform();
        const messages = useI18nStore.getState().t.toast;
        if (!mediaErrorRef.current) toast.error(String(error).includes("AUDIO_RESOURCE_LIMIT") ? messages.audioResourceLimit : messages.audioLoadFailed);
      }
    })();

    return () => {
      cancelled = true;
      clearWaveform();
      const cleanup = (async () => {
        const operation = nativeOperation;
        if (operation) {
          await invoke("cancel_audio_stream_preparation", { runId }).catch(() => {});
          await operation.catch(() => {});
        }
        if (streamUrl) {
          await invoke("revoke_audio_stream", { streamUrl }).catch(() => {});
          streamUrl = null;
        }
      })();
      streamCleanupRef.current = cleanup;
    };
  }, [audioPath, audioSelection, isServiceMode, deviceMode]);

  // 오디오 로드 완료 시 현재 zoom 값 적용 (슬라이더 조작 중 zoom은 debounce로 직접 처리)
  useEffect(() => {
    if (!wsRef.current || !isAudioReady) return;
    wsRef.current.zoom(zoomLevelToPixels(zoomLevel));
  }, [isAudioReady]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    wsRef.current?.setVolume(volume);
  }, [volume, audioPath, audioSelection, spotifyMode, deviceMode]);

  // 마커는 줄 id·타임스탬프·줄번호(인덱스)에만 의존 → 텍스트 편집(타임스탬프 불변)으로는
  // region을 재생성하지 않도록 시그니처로 의존성을 좁힘(키 입력마다 전체 region 재생성 방지).
  const markerSig = useMemo(
    () => lines.map((l, i) => (l.timestamp !== null ? `${l.id}:${l.timestamp}:${i}` : "")).filter(Boolean).join("|"),
    [lines]
  );

  // 가사 타임스탬프 마커를 파형에 동기화
  useEffect(() => {
    const regions = regionsRef.current;
    if (!regions || !isAudioReady) return;
    regions.clearRegions();
    if (!showMarkers) return;
    // 마커는 순수 시각 표시 — 파형 클릭(탐색)을 가로막지 않도록 pointer-events 해제하되,
    // 가사 마커만 clickable로 두어 클릭 시 해당 줄을 선택할 수 있게 함.
    const cleanupDrag: Array<() => void> = [];
    lines.forEach((l, i) => {
      if (l.timestamp === null) return;
      const isActive = l.id === activeLineId;
      const markerColor = isActive ? ACTIVE_LYRIC_MARKER_COLOR : INACTIVE_LYRIC_MARKER_COLOR;
      const r = regions.addRegion({
        id: `lyric:${l.id}`,
        start: l.timestamp,
        color: markerColor,
        drag: false,
        resize: false,
      });
      if (r.element) {
        const element = r.element;
        element.style.top = "0";
        element.style.height = "calc(100% - 9px)";
        let suppressClick = false;
        let active: { pointerId: number; x: number; start: number; session: number; audio: number; path: string | null; line: typeof l; moved: boolean } | null = null;
        const detach = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", cancel); window.removeEventListener("blur", restore); window.removeEventListener("keydown", key); };
        const restore = () => { if (active) r.setOptions({ start: active.start, end: active.start }); active = null; detach(); };
        const down = (event: PointerEvent) => {
          if (event.button !== 0 || active) return;
          const state = useLrcStore.getState();
          const line = state.doc.lines.find((entry) => entry.id === l.id);
          if (!line || line.timestamp === null) return;
          active = { pointerId: event.pointerId, x: event.clientX, start: line.timestamp, session: state._documentSession, audio: state._audioSelection, path: state.audioPath, line, moved: false };
          window.addEventListener("pointermove", move);
          window.addEventListener("pointerup", up);
          window.addEventListener("pointercancel", cancel);
          window.addEventListener("blur", restore);
          window.addEventListener("keydown", key);
        };
        const move = (event: PointerEvent) => {
          if (!active || event.pointerId !== active.pointerId) return;
          const rect = wsRef.current?.getWrapper().getBoundingClientRect();
          const duration = wsRef.current?.getDuration() ?? 0;
          if (!rect || rect.width <= 0 || duration <= 0) return;
          if (!active.moved && Math.abs(event.clientX - active.x) < 3) return;
          active.moved = true;
          event.preventDefault();
          const next = Math.max(0, Math.min(duration, active.start + (event.clientX - active.x) / rect.width * duration));
          r.setOptions({ start: next, end: next });
        };
        const up = (event: PointerEvent) => {
          if (!active || event.pointerId !== active.pointerId) return;
          const snapshot = active;
          const next = r.start;
          active = null;
          detach();
          const state = useLrcStore.getState();
          const line = state.doc.lines.find((entry) => entry.id === l.id);
          if (!snapshot.moved) return;
          suppressClick = true;
          window.setTimeout(() => { suppressClick = false; }, 0);
          if (state._documentSession !== snapshot.session || state._audioSelection !== snapshot.audio || state.audioPath !== snapshot.path || line !== snapshot.line || !Number.isFinite(next)) {
            if (line?.timestamp != null) r.setOptions({ start: line.timestamp, end: line.timestamp });
            return;
          }
          state.shiftLines([l.id], next - snapshot.start);
          const actual = useLrcStore.getState().doc.lines.find((entry) => entry.id === l.id)?.timestamp;
          if (actual != null) r.setOptions({ start: actual, end: actual });
        };
        const cancel = (event: PointerEvent) => { if (active?.pointerId === event.pointerId) restore(); };
        const key = (event: KeyboardEvent) => { if (event.key === "Escape") restore(); };
        const click = (event: MouseEvent) => { if (suppressClick) { event.preventDefault(); event.stopImmediatePropagation(); suppressClick = false; } };
        element.addEventListener("pointerdown", down);
        element.addEventListener("click", click, true);
        cleanupDrag.push(() => { restore(); element.removeEventListener("pointerdown", down); element.removeEventListener("click", click, true); });
        r.element.style.pointerEvents = "auto";
        r.element.style.cursor = "pointer";
        r.element.style.overflow = "visible";
        r.element.classList.add("lyric-marker");
        // 상단에 줄 번호(에디터 행 번호와 동일, 1-based). 활성 줄은 항상,
        // 비활성 줄은 겹침 방지를 위해 마커 호버 시에만 표시.
        const label = document.createElement("div");
        label.textContent = String(i + 1);
        label.className = "lyric-marker-num dim";
        label.style.cssText = [
          "position:absolute", "top:0", "left:50%", "transform:translateX(-50%)",
          "font:600 9px ui-monospace,SFMono-Regular,monospace", "line-height:1.4",
          "padding:0 3px", "border-radius:0 0 3px 3px", "color:#fff", "opacity:0", "transition:opacity 120ms ease",
          `background:${markerColor}`,
          "pointer-events:none", "white-space:nowrap", "z-index:5",
        ].join(";");
        element.addEventListener("mouseenter", () => { label.style.opacity = "1"; });
        element.addEventListener("mouseleave", () => { label.style.opacity = "0"; });
        r.element.appendChild(label);
      }
    });
    return () => { cleanupDrag.forEach((cleanup) => cleanup()); };
    // lines/activeLineId는 closure 최신값 사용. markerSig(마커 위치 변경)에만 재생성 →
    // 활성 줄만 바뀔 땐 아래 별도 effect가 스타일만 토글(전체 region 재생성 회피).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markerSig, isAudioReady, showMarkers]);

  // 활성 줄 변경: region을 다시 만들지 않고 색/라벨 스타일만 갱신
  useEffect(() => {
    const regions = regionsRef.current;
    if (!regions || !isAudioReady || !showMarkers) return;
    const activeRegionId = activeLineId ? `lyric:${activeLineId}` : null;
    regions.getRegions().forEach((r) => {
      const isActive = r.id === activeRegionId;
      const markerColor = isActive ? ACTIVE_LYRIC_MARKER_COLOR : INACTIVE_LYRIC_MARKER_COLOR;
      r.setOptions({ color: markerColor });
      if (r.element && r.start === r.end) r.element.style.borderLeftColor = markerColor;
      const label = r.element?.querySelector<HTMLElement>(".lyric-marker-num");
      if (label) {
        label.className = "lyric-marker-num dim";
        label.style.background = markerColor;
      }
    });
  }, [activeLineId, isAudioReady, showMarkers, markerSig]);

  // 스펙트로그램 플러그인(~36KB)은 켰을 때만 동적 임포트+생성(초기 번들·FFT 계산 낭비 방지),
  // 끄면 destroy()로 완전히 정리
  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || !showSpectrogram || !spectrogramContainerRef.current || !spectrogramData
      || spectrogramData.audioPath !== audioPath || spectrogramData.audioSelection !== audioSelection) return;
    const summary = spectrogramData.summary;
    let cancelled = false;
    let dataUrl: string | null = null;
    const revokeDataUrl = () => {
      if (dataUrl) {
        URL.revokeObjectURL(dataUrl);
        dataUrl = null;
      }
    };
    let plugin: InstanceType<typeof import("wavesurfer.js/dist/plugins/spectrogram.esm.js").default> | null = null;
    try {
      const rows = Array.from({ length: summary.spectrogramFrames }, (_, frame) => {
        const start = frame * summary.spectrogramBands;
        return Array.from(summary.spectrogram.subarray(start, start + summary.spectrogramBands));
      });
      dataUrl = URL.createObjectURL(new Blob([JSON.stringify([rows])], { type: "application/json" }));
      import("wavesurfer.js/dist/plugins/spectrogram.esm.js").then(({ default: SpectrogramPlugin }) => {
        if (cancelled || wsRef.current !== ws || !spectrogramContainerRef.current || !dataUrl) return;
        plugin = ws.registerPlugin(SpectrogramPlugin.create({
          container: spectrogramContainerRef.current,
          height: 80,
          labels: false,
          scale: "mel",
          frequenciesDataUrl: dataUrl,
          sampleRate: summary.sampleRate,
          frequencyMax: summary.sampleRate / 2,
        }));
        // Custom streamed audio is loaded with precomputed peaks, so WaveSurfer
        // has no decoded AudioBuffer and the plugin skips its initial render.
        // Force the renderer's normal redraw after the plugin subscribes.
        ws.setOptions({});
      }).catch(() => {
        if (!cancelled) toast.error(useI18nStore.getState().t.toast.spectrogramFailed);
        revokeDataUrl();
      });
    } catch {
      toast.error(useI18nStore.getState().t.toast.spectrogramFailed);
      revokeDataUrl();
    }
    return () => {
      cancelled = true;
      plugin?.destroy();
      revokeDataUrl();
    };
  }, [showSpectrogram, audioPath, audioSelection, spotifyMode, deviceMode, spectrogramData]);

  const togglePlay = useCallback(() => {
    const ws = wsRef.current;
    if (ws && isAudioReady) handlePlayback(ws, () => ws.playPause());
  }, [isAudioReady, handlePlayback]);

  const skip = useCallback((delta: number) => {
    const ws = wsRef.current;
    if (!ws) return;
    if (useLrcStore.getState().loopLineId) useLrcStore.getState().setLoopLine(null);
    const d = ws.getDuration();
    if (!d) return;
    const t = Math.max(0, Math.min(d, ws.getCurrentTime() + delta));
    ws.seekTo(t / d);
  }, []);

  const stopAndReset = useCallback(() => {
    const ws = wsRef.current;
    if (!ws) return;
    if (useLrcStore.getState().loopLineId) useLrcStore.getState().setLoopLine(null);
    ws.pause();
    ws.seekTo(0);
    setCurrentTimeLocal(0);
    setCurrentTime(0);
  }, [setCurrentTime]);

  const toggleLoop = useCallback(() => {
    setIsLooping((prev) => {
      isLoopingRef.current = !prev;
      return !prev;
    });
  }, []);

  const adjustSpeed = useCallback((dir: 1 | -1) => {
    setPlaybackRate((prev) => {
      const idx = SPEED_STEPS.indexOf(prev);
      const next = idx === -1
        ? 1.0
        : SPEED_STEPS[Math.max(0, Math.min(SPEED_STEPS.length - 1, idx + dir))];
      if (next !== prev) {
        playbackRateRef.current = next;
        wsRef.current?.setPlaybackRate(next);
      }
      return next;
    });
  }, []);

  const handleSpotifyLogin = async () => {
    if (!spotifyClientId.trim()) {
      onSpotifyNoClientId?.();
      return;
    }
    try { await startLogin(); } catch {
      toast.error(t.toast.spotifyActionFailed);
    }
  };

  const handleLoadCurrent = async () => {
    try {
      const track = await fetchCurrentlyPlaying();
      if (track) {
        await activateSpotifyPlayer(); // 사용자 제스처에서 오디오 잠금 해제(SDK 기기로 재생 위함)
        await transferPlaybackToApp();
      } else setShowNoTrackAlert(true);
    } catch { setShowNoTrackAlert(true); }
  };

  return (
    <>
      {showNoTrackAlert && (
        <NoTrackAlert t={t} onClose={() => setShowNoTrackAlert(false)} />
      )}
      {ytModalOpen && (
        <Suspense fallback={null}>
          <YouTubeModal
            t={t}
            ytUrl={ytUrl}
            ytLoading={ytLoading}
            ytError={ytError}
            onChangeUrl={(v) => { setYtUrl(v); setYtError(null); }}
            onLoad={handleYtLoad}
            onCancel={handleYtCancel}
            onClose={handleYtModalClose}
          />
        </Suspense>
      )}
    <div className="ls-panel ls-player flex flex-col gap-3 p-4 border border-transparent">
      {/* WaveSurfer container must always remain in the DOM while the component
          is mounted — removing it detaches the canvas and breaks the instance
          when switching back from Spotify mode. Hide with display:none instead. */}
      <div
        ref={containerRef}
        className={`ls-player-waveform relative w-full overflow-hidden bg-transparent border-b border-[var(--ls-border-subtle)] ${audioPath ? "cursor-pointer" : "cursor-default"}`}
        style={{ minHeight: 100, display: (isServiceMode || deviceMode || viewMode === "bar") ? "none" : "" }}
      >
        {!audioPath && !isServiceMode && !deviceMode && viewMode !== "bar" && (
          <span className="absolute inset-0 flex items-center justify-center text-xs text-[var(--ls-text-secondary)] pointer-events-none">
            {t.noAudioShort}
          </span>
        )}
      </div>
      <div
        ref={spectrogramContainerRef}
        className="w-full rounded-lg overflow-hidden bg-[var(--ls-control)]"
        style={{ minHeight: 80, display: (!audioPath || isServiceMode || deviceMode || viewMode === "bar" || !showSpectrogram) ? "none" : "" }}
      />

      {isServiceMode ? (
        <ServicePlayerPanel
          onSpotifySearch={onSpotifySearch}
          onLoadCurrent={handleLoadCurrent}
        />
      ) : deviceMode ? (
        <DevicePlayerPanel />
      ) : (
      <>
      {viewMode === "bar" && (
        <TrackInfoHeader
          icon={youtubeMode ? <YouTubeGlyph /> : <FileGlyph />}
          iconBgClass={youtubeMode ? "bg-red-500/15 text-red-400" : "bg-[var(--ls-selection)]/15 text-[var(--ls-accent)]"}
          title={metadata.title || (audioPath ? (audioPath.split(/[\\/]/).pop() ?? "") : "")}
          subtitle={[metadata.artist, metadata.album].filter(Boolean).join(" · ")}
          emptyMessage={t.noAudioShort}
        />
      )}

      {viewMode === "bar" && (
        <SeekBar
          position={currentTime}
          duration={duration}
          seekContextKey={`${youtubeMode ? "youtube" : "local"}:${audioPath ?? ytUrl}`}
          onSeek={audioControls.seekTo}
          accentClass={youtubeMode ? "bg-red-500" : "bg-[var(--ls-accent)]"}
        />
      )}

      {/* 시간 표시 (파형 모드에서만) */}
      {viewMode === "waveform" && (
        <div className="ls-audio-time-row flex justify-between text-xs text-[var(--ls-text-secondary)] font-mono px-1">
          <span>{formatDisplayTime(currentTime)}</span>
          <span>{formatDisplayTime(duration)}</span>
        </div>
      )}

      <TransportControls
        t={t}
        audioPath={audioPath}
        isAudioReady={isAudioReady}
        isPlaying={isPlaying}
        togglePlay={togglePlay}
        skip={skip}
        stopAndReset={stopAndReset}
        isLooping={isLooping}
        onToggleLoop={toggleLoop}
        showMarkers={showMarkers}
        onToggleMarkers={() => setShowMarkers((v) => !v)}
        showSpectrogram={showSpectrogram}
        onToggleSpectrogram={() => setShowSpectrogram(!showSpectrogram)}
      />

      {/* Open and speed controls share a row without changing the transport center. */}
      <div className="ls-audio-open-controls flex items-center justify-between gap-2 min-w-0">
      {spotifyMode ? (
        !isLoggedIn ? (
          <button
            onClick={handleSpotifyLogin}
            className="ls-button w-full bg-[var(--ls-primary)] hover:bg-[var(--ls-primary)] text-white text-sm transition-colors text-center truncate"
          >
            {t.spotifyConnect}
          </button>
        ) : (
          <div className="flex gap-2">
            <button
              onClick={handleLoadCurrent}
              className="ls-button flex-1 text-white text-sm transition-colors text-center truncate"
            >
              {t.spotifyLoadCurrent}
            </button>
            <button
              onClick={onSpotifySearch}
              className="ls-button flex-1 text-white text-sm transition-colors text-center truncate"
            >
              {t.spotifySearchTrack}
            </button>
          </div>
        )
      ) : youtubeMode ? (
        <button
          onClick={() => setYtModalOpen(true)}
          className="ls-button w-full bg-red-700 hover:bg-red-600 text-white text-sm transition-colors text-center truncate flex items-center justify-center gap-2"
        >
          <YouTubeLinkIcon />
          {ytLoading ? t.youtubeLoading : t.youtubeOpenLink}
        </button>
      ) : (
        <button
          onClick={openAudio}
        className="ls-button ls-button--secondary ls-audio-open-button max-w-[65%] text-sm transition-colors text-center truncate gap-2"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M3 6h7l2 2h9v11H3z" strokeLinejoin="round" /></svg>
          {t.openAudio}
        </button>
      )}

      {!spotifyMode && <SpeedControl t={t} playbackRate={playbackRate} speedMin={SPEED_STEPS[0]} speedMax={SPEED_STEPS[SPEED_STEPS.length - 1]} onSpeedDown={() => adjustSpeed(-1)} onSpeedUp={() => adjustSpeed(1)} />}
      </div>

      {/* 볼륨 (스피커 아이콘 + 슬림 슬라이더) */}
      <div className="ls-audio-range-row ls-audio-volume-row flex items-center gap-2.5 text-[var(--ls-text-secondary)]" title={`${t.volume} ${Math.round(volume * 100)}%`}>
        <span className="shrink-0"><VolumeIcon /></span>
        <input
          type="range" min={0} max={1} step={0.01} value={volume}
          aria-label={t.volume}
          onChange={(e) => setVolume(parseFloat(Number(e.target.value).toFixed(2)))}
          className="ls-range range-slim min-w-0 flex-1"
          style={{ backgroundImage: `linear-gradient(to right, #b8a8e8 ${Math.round(volume * 100)}%, #3f3f46 ${Math.round(volume * 100)}%)` }}
        />
        <span className="shrink-0 w-9 text-right text-xs text-[var(--ls-text-secondary)] tabular-nums">{Math.round(volume * 100)}%</span>
      </div>

      {/* Zoom and display mode are separate rows to keep both controls readable. */}
      {viewMode === "waveform" && (
      <div className="ls-audio-range-row ls-audio-zoom-row flex items-center gap-2.5 text-[var(--ls-text-secondary)]">
            <span className="shrink-0"><ZoomIcon /></span>
            <input
              type="range" min={0} max={100} value={zoomLevel}
              aria-label={t.zoom}
              onChange={(e) => {
                const v = Number(e.target.value);
                setZoomLevel(v);
                if (zoomDebounceRef.current) clearTimeout(zoomDebounceRef.current);
                zoomDebounceRef.current = setTimeout(() => {
                  if (wsRef.current && isAudioReady) wsRef.current.zoom(zoomLevelToPixels(v));
                }, 80);
              }}
              className="ls-range range-slim min-w-0 flex-1"
              style={{ backgroundImage: `linear-gradient(to right, #b8a8e8 ${zoomLevel}%, #3f3f46 ${zoomLevel}%)` }}
            />
            <span aria-hidden="true" className="shrink-0 w-12 text-right text-xs tabular-nums">{(zoomLevelToPixels(zoomLevel) / zoomLevelToPixels(50)).toFixed(2)}×</span>
      </div>
      )}
      <div className="ls-view-mode-toggle flex w-full overflow-hidden rounded-md border border-[var(--ls-border-subtle)]">
          <button
            onClick={() => setViewMode("waveform")}
            aria-pressed={viewMode === "waveform"}
            className={`ls-button ls-view-mode-button ls-button--compact flex-1 rounded-none border-b-2 text-xs font-medium transition-colors ${` ${
              viewMode === "waveform" ? "ls-button--selected" : "text-[var(--ls-text-secondary)] hover:text-[var(--ls-text-secondary)]"
            }`}`}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 10v4M7 7v10M11 4v16M15 7v10M19 10v4" /></svg>
            {t.tooltipViewWaveform}
          </button>
          <button
            onClick={() => setViewMode("bar")}
            aria-pressed={viewMode === "bar"}
            className={`ls-button ls-view-mode-button ls-button--compact flex-1 rounded-none border-b-2 text-xs font-medium transition-colors ${` ${
              viewMode === "bar" ? "ls-button--selected" : "text-[var(--ls-text-secondary)] hover:text-[var(--ls-text-secondary)]"
            }`}`}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m6 4 13 8-13 8z" /></svg>
            {t.tooltipViewSeekBar}
          </button>
      </div>

      </>
      )}
    </div>
    </>
  );
}
