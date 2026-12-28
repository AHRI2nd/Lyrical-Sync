import { invoke, isTauri } from "@tauri-apps/api/core";
import { recoveryValuesForStartup, suppressDiscardedRecoveryValues, type RecoveryStorageValue } from "./recovery";

export async function initializeRecoveryDiscards(signal?: AbortSignal): Promise<void> {
  if (!isTauri()) return;
  const entries = recoveryValuesForStartup();
  const keys = await invoke<string[]>("match_recovery_discards", { entries });
  if (!Array.isArray(keys) || keys.some((key) => typeof key !== "string")) throw new Error("Invalid recovery discard response");
  if (signal?.aborted) return;
  suppressDiscardedRecoveryValues(entries, keys);
}

export function newRecoveryDiscardId(entries: RecoveryStorageValue[]): string | null {
  if (!isTauri() || entries.length === 0) return null;
  const random = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(random, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function recordRecoveryDiscard(entries: RecoveryStorageValue[], id: string | null): Promise<void> {
  if (id === null) return;
  const result = await invoke<string>("record_recovery_discard", { entries, id });
  if (result !== id) throw new Error("Invalid recovery discard marker ID");
}

export async function rollbackRecoveryDiscard(id: string | null): Promise<void> {
  if (id !== null) await invoke("remove_recovery_discard", { id });
}
