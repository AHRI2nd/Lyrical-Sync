// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { YouTubeModal } from "./YouTubeModal";
import { useI18nStore } from "../../stores/useI18nStore";
import { useSettingsStore } from "../../stores/useSettingsStore";

afterEach(() => { cleanup(); useSettingsStore.setState({ youtubeDisclaimerAccepted: false }); });

it("lets the user cancel the disclaimer without accepting it", () => {
  useSettingsStore.setState({ youtubeDisclaimerAccepted: false });
  const onClose = vi.fn();
  const { t } = useI18nStore.getState();
  render(<YouTubeModal t={t} ytUrl="" ytLoading={false} ytError={null}
    onChangeUrl={() => {}} onLoad={() => {}} onCancel={() => {}} onClose={onClose} />);
  expect(screen.queryByRole("textbox")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: t.youtubeCancel }));
  expect(onClose).toHaveBeenCalledOnce();
  expect(useSettingsStore.getState().youtubeDisclaimerAccepted).toBe(false);
});

it("shows URL controls after accepting the disclaimer and permits loading", () => {
  useSettingsStore.setState({ youtubeDisclaimerAccepted: false });
  const onLoad = vi.fn();
  const { t } = useI18nStore.getState();
  render(<YouTubeModal t={t} ytUrl="https://youtu.be/example" ytLoading={false} ytError={null}
    onChangeUrl={() => {}} onLoad={onLoad} onCancel={() => {}} onClose={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: t.youtubeAgree }));
  expect(useSettingsStore.getState().youtubeDisclaimerAccepted).toBe(true);
  expect(screen.getByRole("textbox", { name: t.youtubeUrlPlaceholder })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: t.youtubeLoad }));
  expect(onLoad).toHaveBeenCalledOnce();
});

it("keeps composing Enter and Escape from submitting or dismissing the YouTube dialog", () => {
  useSettingsStore.setState({ youtubeDisclaimerAccepted: true });
  const onLoad = vi.fn();
  const onClose = vi.fn();
  const { t } = useI18nStore.getState();
  render(<YouTubeModal t={t} ytUrl="https://youtu.be/example" ytLoading={false} ytError={null}
    onChangeUrl={() => {}} onLoad={onLoad} onCancel={() => {}} onClose={onClose} />);
  const input = screen.getByRole("textbox");

  fireEvent.keyDown(input, { key: "Enter", isComposing: true });
  fireEvent.keyDown(input, { key: "Enter", keyCode: 229 });
  fireEvent.keyDown(input, { key: "Escape", isComposing: true });
  fireEvent.keyDown(input, { key: "Escape", keyCode: 229 });

  expect(onLoad).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByRole("dialog", { name: t.youtubeModalTitle })).toBeTruthy();
});

it("keeps the close and cancel actions available with a long error", () => {
  useSettingsStore.setState({ youtubeDisclaimerAccepted: true });
  const onClose = vi.fn();
  const { t } = useI18nStore.getState();
  const error = "error ".repeat(6000).trim();
  render(<YouTubeModal t={t} ytUrl="https://youtu.be/example" ytLoading={false} ytError={error}
    onChangeUrl={() => {}} onLoad={() => {}} onCancel={() => {}} onClose={onClose} />);

  const dialog = screen.getByRole("dialog", { name: t.youtubeModalTitle });
  const scrollableBody = screen.getByText(error).parentElement;
  expect(dialog.className).toContain("max-h-");
  expect(scrollableBody?.className).toContain("overflow-y-auto");
  const cancel = screen.getByRole("button", { name: t.youtubeCancel });
  expect(scrollableBody?.contains(cancel)).toBe(false);
  fireEvent.click(cancel);
  expect(onClose).toHaveBeenCalledOnce();
});

it("keeps cancellation available while a download is in progress", () => {
  useSettingsStore.setState({ youtubeDisclaimerAccepted: true });
  const onCancel = vi.fn();
  const { t } = useI18nStore.getState();
  render(<YouTubeModal t={t} ytUrl="https://youtu.be/example" ytLoading ytError={null}
    onChangeUrl={() => {}} onLoad={() => {}} onCancel={onCancel} onClose={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: t.youtubeCancel }));
  expect(onCancel).toHaveBeenCalledOnce();
});
