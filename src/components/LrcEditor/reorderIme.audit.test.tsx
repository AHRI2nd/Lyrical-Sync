// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn().mockRejectedValue(new Error("unavailable")) }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn().mockResolvedValue(() => {}) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));

import { LrcEditor } from "./LrcEditor";
import { useLrcStore } from "../../stores/useLrcStore";
import { defaultDocument } from "../../types/lrc";

beforeEach(() => {
  class TestPointerEvent extends MouseEvent {
    pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
    }
  }
  vi.stubGlobal("PointerEvent", TestPointerEvent);
  vi.stubGlobal("DragEvent", class extends MouseEvent {});
  Object.defineProperty(HTMLElement.prototype, "setPointerCapture", { configurable: true, value: vi.fn() });
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: vi.fn(() => null) });
  useLrcStore.setState({
    doc: { ...defaultDocument(), lines: ["a", "b"].map(id => ({ id, text: id, timestamp: null })) },
    syncMode: "line", activeLineId: "a", isDirty: false, _history: [], _future: [],
  });
});
afterEach(() => {
  cleanup();
  delete (document as unknown as { elementFromPoint?: unknown }).elementFromPoint;
  delete (HTMLElement.prototype as unknown as { setPointerCapture?: unknown }).setPointerCapture;
  delete (HTMLElement.prototype as unknown as { scrollIntoView?: unknown }).scrollIntoView;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it.each([{ isComposing: true }, { isComposing: false, keyCode: 229 }])(
  "preserves an active drag for IME Escape (%j) and cancels it for ordinary Escape", (composition) => {
  const { container } = render(<LrcEditor onPreview={() => {}} />);
  const row = container.querySelector<HTMLElement>('[data-line-id="a"]')!;
  const handle = row.querySelector<HTMLElement>('[data-reorder-handle]')!;
  fireEvent.pointerDown(handle, { pointerId: 1, button: 0, clientX: 0, clientY: 0 });
  fireEvent.pointerMove(handle, { pointerId: 1, clientX: 10, clientY: 0 });
  expect(row.classList.contains("opacity-40")).toBe(true);
  fireEvent.keyDown(window, { key: "Escape", ...composition });
  expect(row.classList.contains("opacity-40")).toBe(true);
  fireEvent.keyDown(window, { key: "Escape" });
  expect(row.classList.contains("opacity-40")).toBe(false);
  expect(useLrcStore.getState().doc.lines.map(line => line.id)).toEqual(["a", "b"]);
});
