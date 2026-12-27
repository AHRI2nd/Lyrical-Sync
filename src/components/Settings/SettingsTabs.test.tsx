// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { SettingsTabBar, TabBtn } from "./SettingsTabs";
afterEach(cleanup);
it("preserves translated names and independent native button actions", () => {
  const general = vi.fn(), shortcuts = vi.fn();
  const { getByRole } = render(<SettingsTabBar><TabBtn active onClick={general}>一般</TabBtn><TabBtn active={false} onClick={shortcuts}>ショートカット</TabBtn></SettingsTabBar>);
  expect(getByRole("button", { name: "一般" }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(getByRole("button", { name: "ショートカット" }));
  expect(shortcuts).toHaveBeenCalledOnce();
  expect(general).not.toHaveBeenCalled();
});

it('brings a selected tab into view inside the tab bar', () => {
  const original = HTMLElement.prototype.getBoundingClientRect;
  const rect = (left: number, right: number) => ({ left, right, top: 0, bottom: 40, width: right - left, height: 40, x: left, y: 0, toJSON: () => ({}) });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('ls-settings-tabs') ? rect(0, 200) : rect(220, 280);
  });
  try {
    const { container } = render(<SettingsTabBar><TabBtn active onClick={() => {}}>YouTube</TabBtn></SettingsTabBar>);
    expect((container.querySelector('.ls-settings-tabs') as HTMLElement).scrollLeft).toBe(80);
  } finally { HTMLElement.prototype.getBoundingClientRect = original; vi.restoreAllMocks(); }
});

it.each([0.7, 1, 1.3])('converts visual overflow to scroll coordinates at %s scale', (scale) => {
  const rect = (left: number, right: number) => ({ left, right, top: 0, bottom: 40, width: right - left, height: 40, x: left, y: 0, toJSON: () => ({}) });
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200);
  const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('ls-settings-tabs') ? rect(0, 200 * scale) : rect(220 * scale, 280 * scale);
  });
  const { container, rerender } = render(<SettingsTabBar><TabBtn active onClick={() => {}}>YouTube</TabBtn></SettingsTabBar>);
  const bar = container.querySelector('.ls-settings-tabs') as HTMLElement;
  expect(bar.scrollLeft).toBeCloseTo(80);
  bar.scrollLeft = 100;
  bounds.mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('ls-settings-tabs') ? rect(0, 200 * scale) : rect(-30 * scale, 30 * scale);
  });
  rerender(<SettingsTabBar><TabBtn active={false} onClick={() => {}}>YouTube</TabBtn></SettingsTabBar>);
  rerender(<SettingsTabBar><TabBtn active onClick={() => {}}>YouTube</TabBtn></SettingsTabBar>);
  expect(bar.scrollLeft).toBeCloseTo(70);
  vi.restoreAllMocks();
});

it('rounds fractional scroll corrections toward the hidden edge', () => {
  const rect = (left: number, right: number) => ({ left, right, top: 0, bottom: 40, width: right - left, height: 40, x: left, y: 0, toJSON: () => ({}) });
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200);
  const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('ls-settings-tabs') ? rect(0, 200) : rect(190, 209.125);
  });
  const { container, rerender } = render(<SettingsTabBar><TabBtn active onClick={() => {}}>YouTube</TabBtn></SettingsTabBar>);
  const bar = container.querySelector('.ls-settings-tabs') as HTMLElement;
  expect(bar.scrollLeft).toBe(10);
  bar.scrollLeft = 50;
  bounds.mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('ls-settings-tabs') ? rect(0, 200) : rect(-9.125, 10);
  });
  rerender(<SettingsTabBar><TabBtn active={false} onClick={() => {}}>YouTube</TabBtn></SettingsTabBar>);
  rerender(<SettingsTabBar><TabBtn active onClick={() => {}}>YouTube</TabBtn></SettingsTabBar>);
  expect(bar.scrollLeft).toBe(40);
  vi.restoreAllMocks();
});
