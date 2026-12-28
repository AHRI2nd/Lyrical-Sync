import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { ErrorBoundary } from "./ErrorBoundary";
import "./index.css";
import { initializeRecoveryDiscards } from "./utils/recoveryDiscard";
import { toast } from "./stores/useToastStore";
import { useI18nStore } from "./stores/useI18nStore";

// Recovery decisions must see the durable discard journal before selecting a candidate.
const recoveryStartupAbort = new AbortController();
const recoveryStartupTimeout = setTimeout(() => recoveryStartupAbort.abort(), 5000);
const recoveryStartupDeadline = new Promise<never>((_, reject) => {
  recoveryStartupAbort.signal.addEventListener("abort", () => reject(new Error("Recovery discard journal timed out")), { once: true });
});
void Promise.race([initializeRecoveryDiscards(recoveryStartupAbort.signal), recoveryStartupDeadline]).catch((error) => {
  // Prefer showing a potentially stale recovery over hiding an unsaved document.
  console.error("Failed to read recovery discard journal", error);
  toast.error(useI18nStore.getState().t.toast.recoveryFailed);
}).finally(() => {
  clearTimeout(recoveryStartupTimeout);
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </React.StrictMode>,
  );
});
