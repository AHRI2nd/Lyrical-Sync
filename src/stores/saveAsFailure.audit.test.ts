// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(() => Promise.resolve(() => {})) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));

import { invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { useLrcStore } from "./useLrcStore";
import { defaultDocument } from "../types/lrc";

describe("Save As failure and cancellation", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(invoke).mockReset();
    vi.mocked(save).mockReset();
    useLrcStore.getState().newLrc();
    useLrcStore.setState({
      doc: { ...defaultDocument(), lines: [{ id: "audit-row", text: "Audit lyric", timestamp: 1 }] },
      lrcPath: null,
      isDirty: true,
      duration: 3,
    });
  });

  it.each(["lrc", "srt", "vtt", "ass"] as const)("preserves the document after %s write failure and allows retry", async (format) => {
    const original = useLrcStore.getState().doc;
    vi.mocked(save).mockResolvedValue(`/tmp/audit-save.${format}`);
    vi.mocked(invoke).mockRejectedValueOnce(new Error("write denied")).mockResolvedValue("b".repeat(64));

    await expect(useLrcStore.getState().saveLrcAs(format)).rejects.toThrow("write denied");
    expect(useLrcStore.getState().doc).toBe(original);
    expect(useLrcStore.getState().isDirty).toBe(true);
    expect(useLrcStore.getState().lrcPath).toBeNull();

    await expect(useLrcStore.getState().saveLrcAs(format)).resolves.toBe(true);
    expect(useLrcStore.getState().doc).toBe(original);
    expect(useLrcStore.getState().lrcPath).toBe(format === "lrc" ? `/tmp/audit-save.${format}` : null);
    expect(useLrcStore.getState().isDirty).toBe(format !== "lrc");
  });

  it.each(["lrc", "srt", "vtt", "ass"] as const)("preserves the document when %s Save As is cancelled", async (format) => {
    const original = useLrcStore.getState().doc;
    vi.mocked(save).mockResolvedValue(null);
    await expect(useLrcStore.getState().saveLrcAs(format)).resolves.toBe(false);
    expect(vi.mocked(invoke)).not.toHaveBeenCalled();
    expect(useLrcStore.getState().doc).toBe(original);
    expect(useLrcStore.getState().isDirty).toBe(true);
    expect(useLrcStore.getState().lrcPath).toBeNull();
  });
});
