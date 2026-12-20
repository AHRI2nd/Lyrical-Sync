import { useEffect, useId, useRef, useState } from "react";
import { type Translations } from "../../i18n/translations";
import { CtrlBtn } from "./CtrlBtn";
import { MorePopover } from "./MorePopover";
import { isComposingKeyEvent } from "../../utils/keybindings";
import {
  PlayIcon, PauseIcon, StopIcon, SkipBackIcon, SkipFwdIcon, TriLeftIcon, TriRightIcon, MoreIcon,
} from "./icons";

// 재생 컨트롤 한 줄: 정지(좌) · 스킵/재생(중앙) · 더보기(우, 반복·마커·스펙트로그램·배속).
// "더보기" 팝오버 열림 상태와 바깥 클릭 감지는 이 컴포넌트가 자체 소유.
export function TransportControls({
  t, audioPath, isAudioReady, isPlaying, togglePlay, skip, stopAndReset,
  isLooping, onToggleLoop, showMarkers, onToggleMarkers, showSpectrogram, onToggleSpectrogram,
}: {
  t: Translations;
  audioPath: string | null;
  isAudioReady: boolean;
  isPlaying: boolean;
  togglePlay: () => void;
  skip: (delta: number) => void;
  stopAndReset: () => void;
  isLooping: boolean;
  onToggleLoop: () => void;
  showMarkers: boolean;
  onToggleMarkers: () => void;
  showSpectrogram: boolean;
  onToggleSpectrogram: () => void;
}) {
  const [showMore, setShowMore] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const moreTrigger = useRef<HTMLButtonElement>(null);
  const moreId = useId();

  // 더보기 팝오버 바깥 클릭 시 닫기
  useEffect(() => {
    if (!showMore) return;
    const h = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) setShowMore(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [showMore]);

  useEffect(() => {
    if (!showMore) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || isComposingKeyEvent(event)) return;
      event.preventDefault();
      event.stopPropagation();
      setShowMore(false);
      moreTrigger.current?.focus();
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [showMore]);

  return (
    // Keep the popover in layout so it cannot cover the controls below.
    <div className="relative flex flex-col" ref={moreRef}>
      <div className="ls-transport flex items-center gap-1">
      <CtrlBtn onClick={stopAndReset} title={t.tooltipStop}>
        <StopIcon />
      </CtrlBtn>

      <div className="ls-transport-main flex-1 flex items-center justify-evenly gap-0.5">
        <CtrlBtn onClick={() => skip(-5)} title={t.tooltipSkipBack5}>
          <SkipBackIcon /><span aria-hidden="true" className="ls-transport-duration">5</span>
        </CtrlBtn>
        <CtrlBtn onClick={() => skip(-1)} title={t.tooltipSkipBack1}>
          <TriLeftIcon /><span aria-hidden="true" className="ls-transport-duration">1</span>
        </CtrlBtn>
        <CtrlBtn onClick={togglePlay} disabled={!audioPath || !isAudioReady} title={t.tooltipPlayPause} accent>
          {isPlaying ? <PauseIcon /> : <PlayIcon />}
        </CtrlBtn>
        <CtrlBtn onClick={() => skip(1)} title={t.tooltipSkipFwd1}>
          <span aria-hidden="true" className="ls-transport-duration">1</span><TriRightIcon />
        </CtrlBtn>
        <CtrlBtn onClick={() => skip(5)} title={t.tooltipSkipFwd5}>
          <span aria-hidden="true" className="ls-transport-duration">5</span><SkipFwdIcon />
        </CtrlBtn>
      </div>

      <CtrlBtn
        ref={moreTrigger}
        onClick={() => setShowMore((v) => !v)}
        title={t.playerMore}
        ariaExpanded={showMore}
        ariaControls={moreId}
        active={showMore || isLooping || showSpectrogram}
      >
        <MoreIcon />
      </CtrlBtn>
      </div>
      {showMore && (
        <div className="mt-2 flex justify-end">
          <MorePopover
            t={t}
            id={moreId}
            isLooping={isLooping} onToggleLoop={onToggleLoop}
            showMarkers={showMarkers} onToggleMarkers={onToggleMarkers}
            showSpectrogram={showSpectrogram} onToggleSpectrogram={onToggleSpectrogram}
          />
        </div>
      )}
    </div>
  );
}
