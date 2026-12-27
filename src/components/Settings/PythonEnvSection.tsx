import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useI18nStore } from "../../stores/useI18nStore";
import { listenSafely } from "../../utils/safeListen";
import { useBusyStore } from "../../stores/useBusyStore";

const MAX_INSTALL_LOG_LINES = 200;
const MAX_INSTALL_LOG_LINE_CHARS = 2048;

function boundedInstallLogLine(line: string): string {
  const characters = Array.from(line);
  return characters.length <= MAX_INSTALL_LOG_LINE_CHARS
    ? line
    : `${characters.slice(0, MAX_INSTALL_LOG_LINE_CHARS).join("")}…`;
}

interface PythonEnvInfo {
  pythonReady: boolean;
  packagesReady: boolean;
  pipInstallCmd: string;
  pythonPath: string;
}

export function PythonEnvSection({ guide }: { guide?: ReactNode } = {}) {
  const { t } = useI18nStore();
  const mounted = useRef(true);
  const [info, setInfo] = useState<PythonEnvInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const refreshIdRef = useRef(0);
  const downloading = useBusyStore((state) => state.reasons.has("python-download"));
  const [dlPercent, setDlPercent] = useState<number | null>(null);
  const installing = useBusyStore((state) => state.reasons.has("python-packages"));
  const [progressUnavailable, setProgressUnavailable] = useState(false);
  const [installLog, setInstallLog] = useState<string[]>([]);
  const installError = useBusyStore((state) => state.errors["python-packages"] ?? state.errors["python-download"] ?? null);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      refreshIdRef.current += 1;
    };
  }, []);

  const refresh = useCallback(async () => {
    const refreshId = ++refreshIdRef.current;
    if (mounted.current) {
      setLoading(true);
      setLoadError(false);
    }
    try {
      const v = await invoke<PythonEnvInfo>("get_python_env_info");
      if (mounted.current && refreshIdRef.current === refreshId) setInfo(v);
    } catch {
      if (mounted.current && refreshIdRef.current === refreshId) {
        const environmentBusy = [...useBusyStore.getState().reasons]
          .some((reason) => reason === "python-download" || reason === "python-packages");
        if (!environmentBusy) {
          setInfo(null);
          setLoadError(true);
        }
      }
    } finally {
      if (mounted.current && refreshIdRef.current === refreshId) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (downloading || installing) {
      setLoading(false);
      return;
    }
    void refresh();
  }, [downloading, installing, refresh]);

  // Clear stale install error once packages are confirmed ready (handles the
  // case where pip exits with non-zero on Windows but packages are installed).
  useEffect(() => {
    if (info?.packagesReady) {
      useBusyStore.getState().clearError("python-packages");
    }
  }, [info]);

  useEffect(() => {
    return listenSafely((isActive) => listen<{ percent: number; done: boolean }>("python-download-progress", (e) => {
      if (!isActive() || !mounted.current) return;
      setDlPercent(e.payload.percent > 0 ? e.payload.percent : null);
    }), () => {
      if (mounted.current) setProgressUnavailable(true);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return listenSafely((isActive) => listen<{ line: string; done: boolean; success: boolean }>("pip-install-progress", (e) => {
      if (!isActive() || !mounted.current) return;
      if (!e.payload.done && e.payload.line) {
        const line = boundedInstallLogLine(e.payload.line);
        setInstallLog((prev) => [...prev.slice(-(MAX_INSTALL_LOG_LINES - 1)), line]);
      }
    }), () => {
      if (mounted.current) setProgressUnavailable(true);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [installLog]);

  const handleDownload = async () => {
    const busy = useBusyStore.getState().reasons;
    if (busy.has("python-download") || busy.has("python-packages")) return;
    const busyId = "python-download";
    useBusyStore.getState().markBusy(busyId);
    setDlPercent(null);
    setInstallLog([]);
    useBusyStore.getState().clearError(busyId);
    try {
      await invoke("download_embedded_python");
    } catch (e) {
      useBusyStore.getState().setError(busyId, String(e));
    } finally {
      useBusyStore.getState().clearBusy(busyId);
    }
  };

  const handleInstall = async () => {
    const busy = useBusyStore.getState().reasons;
    if (busy.has("python-download") || busy.has("python-packages")) return;
    const busyId = "python-packages";
    useBusyStore.getState().markBusy(busyId);
    setInstallLog([]);
    useBusyStore.getState().clearError(busyId);
    try {
      await invoke("install_python_packages");
    } catch (e) {
      useBusyStore.getState().setError(busyId, String(e));
    } finally {
      useBusyStore.getState().clearBusy(busyId);
    }
  };

  const statusColor = loading ? "text-[var(--ls-text-secondary)]"
    : loadError ? "text-red-400"
    : info?.packagesReady ? "text-[var(--ls-accent)]"
    : info?.pythonReady ? "text-[var(--ls-playhead)]"
    : "text-[var(--ls-text-secondary)]";
  const statusText = loading ? t.settingsVenvChecking
    : loadError ? t.settingsVenvCheckFailed
    : info?.packagesReady ? t.settingsVenvReady
    : info?.pythonReady ? t.settingsVenvNoPackages
    : t.settingsVenvNotCreated;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-[var(--ls-text)]">{t.settingsVenvTitle}</span>
        <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded text-[var(--ls-playhead)] bg-[var(--ls-playhead)]/40">
          {t.modelRequired}
        </span>
        <span className="ml-auto">{guide}</span>
        <button
          onClick={refresh}
          disabled={loading || downloading || installing}
          className="ls-button text-xs transition-colors disabled:opacity-40"
        >
          {t.settingsVenvRefresh}
        </button>
      </div>

      {/* Status row */}
      <div className="flex items-center gap-2">
        <span className={`text-xs font-mono ${statusColor}`}>●</span>
        <span
          role={loadError ? "alert" : undefined}
          className={`text-xs ${loadError ? "text-red-400" : "text-[var(--ls-text-secondary)]"}`}
        >
          {statusText}
        </span>
        {!loading && !loadError && !info?.pythonReady && !downloading && !installing && (
          <button
            onClick={handleDownload}
            className="ls-button ml-auto text-xs bg-[var(--ls-primary)] hover:bg-[var(--ls-selection)] text-white transition-colors ls-button--primary"
          >
            {t.settingsVenvCreate}
          </button>
        )}
      </div>

      {/* Python download progress bar */}
      {downloading && (
        <div className="flex flex-col gap-1">
          <span className="text-xs text-[var(--ls-text-secondary)]">{t.settingsVenvDownloadProgress}</span>
          <div className="flex items-center gap-2">
          <div role="progressbar" aria-label={t.settingsVenvDownloadProgress} aria-valuemin={0} aria-valuemax={100} aria-valuenow={dlPercent ?? undefined} className="flex-1 h-1.5 bg-[var(--ls-control)] rounded-full overflow-hidden">
            <div className="h-full bg-[var(--ls-accent)] rounded-full" style={{ width: `${dlPercent ?? 0}%` }} />
          </div>
          <span className="text-xs text-[var(--ls-text-secondary)] tabular-nums text-right">{dlPercent === null ? t.settingsVenvChecking : `${dlPercent}%`}</span>
          </div>
        </div>
      )}

      {/* Python path */}
      {info?.pythonReady && (
        <span className="text-xs text-[var(--ls-text-secondary)] bg-[var(--ls-control)] rounded px-2 py-1 truncate font-mono">
          {info.pythonPath}
        </span>
      )}

      {/* Package install — shown when Python ready but packages missing */}
      {info?.pythonReady && !info.packagesReady && (
        <div className="flex flex-col gap-2">
          <button
            onClick={handleInstall}
            disabled={installing || downloading}
            className="ls-button self-start text-xs bg-[var(--ls-primary)] hover:bg-[var(--ls-selection)] disabled:opacity-50 disabled:cursor-not-allowed text-white transition-colors ls-button--primary"
          >
            {installing ? t.settingsVenvInstalling : t.settingsVenvInstallBtn}
          </button>
        </div>
      )}
      {(downloading || installing || (!loading && !loadError && info && !info.packagesReady)) && (
        <>
          <p className="text-xs text-[var(--ls-playhead)]/80">{t.settingsVenvCmdWarning}</p>
          {(downloading || installing) && progressUnavailable && (
            <p role="status" className="text-xs text-[var(--ls-text-secondary)]">{t.settingsVenvProgressUnavailable}</p>
          )}
        </>
      )}
      <div className="flex flex-col gap-2">
          {installError && (
            <span role="alert" className="text-xs text-red-400 break-all">{installError.includes("restore failed:") ? t.setupErrorRestore : installError.includes("previous installation was retained") ? t.setupErrorRetained : installError.includes("AI environment is busy") ? t.setupErrorBusy : t.setupErrorGeneric}</span>
          )}
          {installLog.length > 0 && (
            <div
              ref={logRef}
              className="h-32 overflow-y-auto bg-[var(--ls-canvas)] rounded p-2 text-[10px] font-mono text-[var(--ls-text-secondary)] leading-relaxed"
            >
              {installLog.map((line, i) => (
                <div key={i}>{line}</div>
              ))}
            </div>
          )}
      </div>
    </div>
  );
}
