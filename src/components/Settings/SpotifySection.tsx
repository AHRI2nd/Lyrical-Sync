import { useId, useState, type ReactNode } from "react";
import { useI18nStore } from "../../stores/useI18nStore";
import { useServiceStore } from "../../stores/useServiceStore";

export function SpotifySection({
  clientId,
  onSaveClientId,
  spotifyMode,
  onToggleMode,
  guide,
}: {
  clientId: string;
  onSaveClientId: (v: string) => void;
  spotifyMode: boolean;
  onToggleMode: (v: boolean) => void;
  guide?: ReactNode;
}) {
  const { t } = useI18nStore();
  const modeReasonId = useId();
  const { isLoggedIn, isReady, trackName, artistName, startLogin, logout } = useServiceStore();
  const [draft, setDraft] = useState(clientId);
  const [saved, setSaved] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const draftMatchesSavedId = draft.trim() === clientId;
  const modeActive = spotifyMode && isLoggedIn;

  const handleSave = () => {
    onSaveClientId(draft.trim());
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  const handleConnect = async () => {
    setError(null);
    setConnecting(true);
    try {
      await startLogin();
    } catch (e) {
      setError(String(e).includes("spotify_callback_listener_unavailable")
        ? t.toast.spotifyCallbackListenerUnavailable
        : t.spotifyConnectError);
    } finally {
      setConnecting(false);
    }
  };

  return (
    <div className="p-5 flex flex-col gap-5">
      {/* Client ID input */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <span className="text-sm font-semibold text-[var(--ls-text)]">{t.spotifyClientId}</span>
          {guide}
        </div>
        <ol className="list-decimal pl-4 text-xs text-[var(--ls-text-secondary)] leading-relaxed">
          <li>{t.spotifySetupCreateApp}</li>
          <li>{t.spotifySetupRedirect}</li>
          <li>{t.spotifySetupSaveId}</li>
        </ol>
        <div className="flex gap-2 mt-1">
          <input
            type="text"
            aria-label={t.spotifyClientId}
            value={draft}
            onChange={(e) => { setDraft(e.target.value); setSaved(false); }}
            placeholder={t.spotifyClientIdPlaceholder}
            className="ls-field flex-1 text-sm"
          />
          <button
            onClick={handleSave}
            disabled={draft.trim() === clientId && !saved}
            className="ls-button text-xs disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {saved ? t.spotifyClientIdSaved : t.spotifyClientIdSave}
          </button>
        </div>
      </div>

      <div className="border-t border-[var(--ls-border-subtle)]" />

      {/* Connect / status */}
      <div className="flex flex-col gap-3">
        {isLoggedIn ? (
          <>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-[var(--ls-accent)]">●</span>
              <span className="text-sm text-[var(--ls-text)]">
                {isReady && trackName
                  ? `${trackName} — ${artistName}`
                  : t.spotifyConnected}
              </span>
            </div>
            <button
              onClick={logout}
              className="ls-button self-start text-xs transition-colors"
            >
              {t.spotifyLogout}
            </button>
          </>
        ) : (
          <>
            {!clientId && (
              <p className="text-xs text-[var(--ls-playhead)]">{t.spotifyNoClientIdDesc}</p>
            )}
            {!draftMatchesSavedId && (
              <p className="text-xs text-[var(--ls-playhead)]">{t.spotifyClientIdNeedsSave}</p>
            )}
            <button
              onClick={handleConnect}
              disabled={connecting || !clientId || !draftMatchesSavedId}
              className="ls-button self-start text-sm bg-[var(--ls-primary)] hover:bg-[var(--ls-control)] disabled:opacity-40 disabled:cursor-not-allowed text-white font-medium transition-colors"
            >
              {connecting ? t.spotifyConnecting : t.spotifyConnect}
            </button>
            {error && (
              <span role="alert" className="text-xs text-red-400">{error}</span>
            )}
          </>
        )}
      </div>

      <div className="border-t border-[var(--ls-border-subtle)]" />

      {/* Mode toggle */}
      <div className="flex items-center justify-between">
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-medium text-[var(--ls-text)]">{t.spotifyModeToggle}</span>
          <span className="text-xs text-[var(--ls-text-secondary)]">
            {modeActive ? t.spotifyModeActive : t.spotifyModeLocal}
          </span>
          {!isLoggedIn && <span id={modeReasonId} className="text-xs text-[var(--ls-text-secondary)]">{t.spotifyConnectFirst}</span>}
        </div>
        <button
          onClick={() => { if (isLoggedIn) onToggleMode(!spotifyMode); }}
          aria-disabled={!isLoggedIn}
          className={`ls-button ls-switch--spotify ${[
            "relative w-10 h-5 rounded-full transition-colors shrink-0 p-0 overflow-hidden",
            modeActive ? "bg-[var(--ls-primary)]" : "bg-[var(--ls-control)]",
            !isLoggedIn ? "opacity-40 cursor-not-allowed" : "",
          ].join(" ")}`}
          role="switch"
          aria-label={t.spotifyModeToggle}
          aria-checked={modeActive}
          aria-describedby={!isLoggedIn ? modeReasonId : undefined}
        >
          <span
            className={[
              "absolute top-[calc(50%-0.5rem)] left-0 w-4 h-4 rounded-full bg-white shadow transition-transform",
              modeActive ? "translate-x-[22px]" : "translate-x-0.5",
            ].join(" ")}
          />
        </button>
      </div>

      <div className="border-t border-[var(--ls-border-subtle)]" />

      <p className="text-xs text-[var(--ls-text-secondary)] leading-relaxed">{t.spotifyServiceModeInfo}</p>
    </div>
  );
}
