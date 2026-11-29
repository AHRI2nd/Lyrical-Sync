// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SpeedControl } from "./SpeedControl";
import { useI18nStore } from "../../stores/useI18nStore";
afterEach(cleanup);
it("shows speed controls directly and enforces the lower limit", () => {
  const t = useI18nStore.getState().t;
  const up = vi.fn();
  render(<SpeedControl t={t} playbackRate={0.25} speedMin={0.25} speedMax={2} onSpeedDown={() => {}} onSpeedUp={up} />);
  expect(screen.getByLabelText(`${t.playerSpeed}: 0.25×`)).toBeTruthy();
  expect(screen.getByRole("button", { name: t.tooltipSpeedDown }).hasAttribute("disabled")).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: t.tooltipSpeedUp }));
  expect(up).toHaveBeenCalledOnce();
});

it("disables increasing at the upper limit", () => {
  const t = useI18nStore.getState().t;
  render(<SpeedControl t={t} playbackRate={2} speedMin={0.25} speedMax={2} onSpeedDown={() => {}} onSpeedUp={() => {}} />);
  expect(screen.getByRole("button", { name: t.tooltipSpeedUp }).hasAttribute("disabled")).toBe(true);
});
