// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installMemoryLocalStorage } from "../test/memoryLocalStorage";
import { defaultDocument } from "../types/lrc";
import { loadRecoverySnapshot, saveRecoverySnapshot, suppressDiscardedRecoveryValues } from "./recovery";

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: invokeMock, isTauri: () => true }));
import { initializeRecoveryDiscards, newRecoveryDiscardId, recordRecoveryDiscard, rollbackRecoveryDiscard } from "./recoveryDiscard";

describe("durable recovery discard decisions", () => {
  let restore: () => void;
  beforeEach(() => {
    ({ restore } = installMemoryLocalStorage());
    invokeMock.mockReset();
    suppressDiscardedRecoveryValues([], []);
  });
  afterEach(() => { suppressDiscardedRecoveryValues([], []); restore(); });

  it("suppresses only the exact recorded value and preserves subsequent updates", async () => {
    const doc = defaultDocument();
    doc.metadata.title = "Old draft";
    expect(saveRecoverySnapshot(doc, null, null, null, null, "other-window")).toBe(true);
    const key = "lyrical-sync-recovery:other-window";
    const raw = localStorage.getItem(key)!;
    invokeMock.mockResolvedValue([key]);
    await initializeRecoveryDiscards();
    expect(invokeMock).toHaveBeenCalledWith("match_recovery_discards", { entries: [{ key, value: raw }] });
    expect(loadRecoverySnapshot()).toBeNull();
    const updated = JSON.parse(raw);
    updated.doc.metadata.title = "Other window updated this";
    localStorage.setItem(key, JSON.stringify(updated));
    expect(loadRecoverySnapshot()?.doc.metadata.title).toBe("Other window updated this");
  });

  it("keeps a recovery candidate visible if journal lookup fails", async () => {
    const doc = defaultDocument();
    doc.metadata.title = "Keep";
    expect(saveRecoverySnapshot(doc, null, null, null, null, "previous")).toBe(true);
    invokeMock.mockRejectedValue(new Error("unavailable"));
    await expect(initializeRecoveryDiscards()).rejects.toThrow("unavailable");
    expect(loadRecoverySnapshot()?.doc.metadata.title).toBe("Keep");
  });

  it("does not apply a late journal response after startup falls back", async () => {
    const doc = defaultDocument();
    doc.metadata.title = "Keep";
    expect(saveRecoverySnapshot(doc, null, null, null, null, "previous")).toBe(true);
    let resolve!: (keys: string[]) => void;
    invokeMock.mockReturnValue(new Promise<string[]>((done) => { resolve = done; }));
    const abort = new AbortController();
    const initialization = initializeRecoveryDiscards(abort.signal);
    abort.abort();
    resolve(["lyrical-sync-recovery:previous"]);
    await initialization;
    expect(loadRecoverySnapshot()?.doc.metadata.title).toBe("Keep");
  });

  it("uses a known operation ID so a failed response can be rolled back", async () => {
    const entries = [{ key: "lyrical-sync-recovery:previous", value: "draft" }];
    const id = newRecoveryDiscardId(entries)!;
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    invokeMock.mockRejectedValueOnce(new Error("lost response")).mockResolvedValueOnce(undefined);
    await expect(recordRecoveryDiscard(entries, id)).rejects.toThrow("lost response");
    await rollbackRecoveryDiscard(id);
    expect(invokeMock).toHaveBeenLastCalledWith("remove_recovery_discard", { id });
  });
});
