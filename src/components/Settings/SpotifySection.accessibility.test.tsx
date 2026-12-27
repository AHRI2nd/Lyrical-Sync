// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SpotifySection } from "./SpotifySection";
import { useI18nStore } from "../../stores/useI18nStore";

afterEach(cleanup);

it("requires saving a changed Client ID before Spotify Connect uses it", async () => {
  const { t } = useI18nStore.getState();
  const onSaveClientId = vi.fn();
  const user = userEvent.setup();
  const view = render(<SpotifySection clientId="saved-id" onSaveClientId={onSaveClientId} spotifyMode={false} onToggleMode={() => {}} />);
  const input = screen.getByRole("textbox", { name: t.spotifyClientId });

  await user.clear(input);
  await user.type(input, "draft-id");
  expect((screen.getByRole("button", { name: t.spotifyConnect }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText(t.spotifyClientIdNeedsSave)).toBeTruthy();

  await user.click(screen.getByRole("button", { name: t.spotifyClientIdSave }));
  expect(onSaveClientId).toHaveBeenCalledWith("draft-id");
  view.rerender(<SpotifySection clientId="draft-id" onSaveClientId={onSaveClientId} spotifyMode={false} onToggleMode={() => {}} />);
  expect((screen.getByRole("button", { name: t.spotifyConnect }) as HTMLButtonElement).disabled).toBe(false);
});

it("names the Spotify client ID field and mode switch", () => {
  const { t } = useI18nStore.getState();
  render(<SpotifySection clientId="client" onSaveClientId={() => {}} spotifyMode={false} onToggleMode={() => {}} />);
  expect(screen.getByRole("textbox", { name: t.spotifyClientId })).toBeTruthy();
  expect(screen.getByRole("switch", { name: t.spotifyModeToggle })).toBeTruthy();
});

it('explains Spotify setup in separate ordered steps', () => {
  const { t } = useI18nStore.getState();
  render(<SpotifySection clientId="" onSaveClientId={() => {}} spotifyMode={false} onToggleMode={() => {}} />);
  const steps = screen.getByRole('list').querySelectorAll('li');
  expect(steps).toHaveLength(3);
  expect(steps[0].textContent).toBe(t.spotifySetupCreateApp);
  expect(steps[1].textContent).toContain('http://127.0.0.1:8888/callback');
  expect(steps[2].textContent).toBe(t.spotifySetupSaveId);
});

it('shows a localized recovery message instead of raw connection errors', async () => {
  const service = await import('../../stores/useServiceStore');
  const original = service.useServiceStore.getState();
  const startLogin = vi.fn().mockRejectedValue(new Error('sensitive internal detail'));
  service.useServiceStore.setState({ isLoggedIn: false, startLogin });
  try {
    const t = useI18nStore.getState().t;
    render(<SpotifySection clientId="saved-id" onSaveClientId={() => {}} spotifyMode={false} onToggleMode={() => {}} />);
    await userEvent.setup().click(screen.getByRole('button', { name: t.spotifyConnect }));
    expect((await screen.findByRole('alert')).textContent).toBe(t.spotifyConnectError);
    expect(screen.queryByText(/sensitive internal detail/)).toBeNull();
  } finally { service.useServiceStore.setState({ startLogin: original.startLogin, isLoggedIn: original.isLoggedIn }); }
});

it('allows keyboard focus on the unavailable mode and explains why it cannot be toggled', async () => {
  const service = await import('../../stores/useServiceStore');
  const loggedIn = service.useServiceStore.getState().isLoggedIn;
  service.useServiceStore.setState({ isLoggedIn: false });
  try {
    const t = useI18nStore.getState().t;
    const toggle = vi.fn();
    render(<SpotifySection clientId="" onSaveClientId={() => {}} spotifyMode={false} onToggleMode={toggle} />);
    const reason = screen.getByText(t.spotifyConnectFirst);
    const mode = screen.getByRole('switch', { name: t.spotifyModeToggle });
    expect(mode.getAttribute('aria-describedby')).toBe(reason.id);
    expect(mode.getAttribute('aria-disabled')).toBe('true');
    mode.focus();
    expect(document.activeElement).toBe(mode);
    await userEvent.setup().keyboard('{Enter} ');
    expect(toggle).not.toHaveBeenCalled();
  } finally { service.useServiceStore.setState({ isLoggedIn: loggedIn }); }
});

it('reports local playback when a saved Spotify mode has no login', async () => {
  const service = await import('../../stores/useServiceStore');
  const loggedIn = service.useServiceStore.getState().isLoggedIn;
  service.useServiceStore.setState({ isLoggedIn: false });
  try {
    const t = useI18nStore.getState().t;
    render(<SpotifySection clientId="client" onSaveClientId={() => {}} spotifyMode onToggleMode={() => {}} />);
    expect(screen.getByRole('switch', { name: t.spotifyModeToggle }).getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText(t.spotifyModeLocal)).toBeTruthy();
  } finally { service.useServiceStore.setState({ isLoggedIn: loggedIn }); }
});
