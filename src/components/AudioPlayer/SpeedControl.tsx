import type { Translations } from "../../i18n/translations";

export function SpeedControl({ t, playbackRate, speedMin, speedMax, onSpeedDown, onSpeedUp }: {
  t: Translations; playbackRate: number; speedMin: number; speedMax: number;
  onSpeedDown: () => void; onSpeedUp: () => void;
}) {
  return <div className="ls-speed-control flex shrink-0 items-center" role="group" aria-label={t.playerSpeed}>
    <button type="button" className="ls-button ls-button--icon" aria-label={t.tooltipSpeedDown} disabled={playbackRate <= speedMin} onClick={onSpeedDown}>−</button>
    <span className="ls-speed-value tabular-nums" aria-label={`${t.playerSpeed}: ${playbackRate.toFixed(2)}×`}>{playbackRate.toFixed(2)}×</span>
    <button type="button" className="ls-button ls-button--icon" aria-label={t.tooltipSpeedUp} disabled={playbackRate >= speedMax} onClick={onSpeedUp}>+</button>
  </div>;
}
