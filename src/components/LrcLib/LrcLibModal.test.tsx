// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { formatLrcLibDuration, LrcLibModal } from './LrcLibModal';
import { useLrcStore } from '../../stores/useLrcStore';
import { useI18nStore } from '../../stores/useI18nStore';

const { lrclibSearch } = vi.hoisted(() => ({ lrclibSearch: vi.fn() }));
vi.mock('../../utils/lrclib', () => ({ lrclibSearch, sortByAccuracy: (results: unknown[]) => results }));
afterEach(cleanup);

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

it.each([
  [59.4, '0:59'],
  [59.8, '1:00'],
  [60, '1:00'],
  [3599.8, '60:00'],
  [Number.NaN, ''],
])('formats duration %s without a 60-second field', (seconds, expected) => {
  expect(formatLrcLibDuration(seconds)).toBe(expected);
});

it('ignores composing Enter and Escape keys', () => {
  const onClose = vi.fn();
  useLrcStore.getState().newLrc();
  render(<LrcLibModal onClose={onClose} />);
  const title = screen.getAllByRole('textbox')[0];

  fireEvent.change(title, { target: { value: 'Song' } });
  fireEvent.keyDown(title, { key: 'Enter', isComposing: true });
  fireEvent.keyDown(title, { key: 'Escape', isComposing: true });

  expect(lrclibSearch).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
});

it('exposes labeled search fields and an isolated dialog', () => {
  const { t } = useI18nStore.getState();
  render(<LrcLibModal onClose={() => {}} />);
  expect(screen.getByRole('dialog', { name: t.lrclib.title })).toBeTruthy();
  expect(screen.getByRole('textbox', { name: t.lrclib.fieldTitle })).toBeTruthy();
  expect(screen.getByRole('textbox', { name: t.lrclib.fieldArtist })).toBeTruthy();
  expect(screen.getByRole('textbox', { name: t.lrclib.fieldAlbum })).toBeTruthy();
});

it('removes old LRCLIB results while a new search is pending', async () => {
  const t = useI18nStore.getState().t;
  const oldResult = {
    id: 1, trackName: 'Old Song', artistName: 'Old Artist', albumName: 'Old Album',
    duration: 120, instrumental: false, syncedLyrics: '[00:01.00]old', plainLyrics: null,
  };
  const next = deferred<typeof oldResult[]>();
  lrclibSearch.mockReset().mockResolvedValueOnce([oldResult]).mockReturnValueOnce(next.promise);
  useLrcStore.getState().newLrc();
  render(<LrcLibModal onClose={() => {}} />);
  const title = screen.getByRole('textbox', { name: t.lrclib.fieldTitle });
  const search = screen.getByRole('button', { name: t.lrclib.search });

  fireEvent.change(title, { target: { value: 'Old Song' } });
  fireEvent.click(search);
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
  expect(screen.getByText('Old Song')).toBeTruthy();

  fireEvent.change(title, { target: { value: 'New Song' } });
  fireEvent.click(screen.getByRole('button', { name: t.lrclib.search }));
  expect(screen.queryByText('Old Song')).toBeNull();
  expect(screen.getAllByText(t.lrclib.searching)).toHaveLength(2);

  await act(async () => { next.resolve([]); await next.promise; });
});

it('uses plain lyrics when synchronized lyrics are an empty string', async () => {
  const t = useI18nStore.getState().t;
  const result = {
    id: 2, trackName: 'Plain Fallback', artistName: 'Artist', albumName: '',
    duration: 90, instrumental: false, syncedLyrics: '', plainLyrics: 'Plain text fallback',
  };
  const apply = vi.fn().mockResolvedValue('applied');
  lrclibSearch.mockReset().mockResolvedValueOnce([result]);
  useLrcStore.getState().newLrc();
  useLrcStore.setState({ requestApplyFetchedLyrics: apply as never });
  const onClose = vi.fn();
  render(<LrcLibModal onClose={onClose} />);
  fireEvent.change(screen.getByRole('textbox', { name: t.lrclib.fieldTitle }), { target: { value: 'Plain Fallback' } });
  fireEvent.click(screen.getByRole('button', { name: t.lrclib.search }));
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });

  fireEvent.click(screen.getByRole('button', { name: `${t.lrclib.preview}: Plain Fallback — Artist` }));
  expect(screen.getByText('Plain text fallback')).toBeTruthy();
  const confirmButtons = screen.getAllByRole('button', { name: `${t.lrclib.confirm}: Plain Fallback — Artist` });
  fireEvent.click(confirmButtons[confirmButtons.length - 1]);
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });

  expect(apply).toHaveBeenCalledWith('Plain text fallback', {
    title: 'Plain Fallback', artist: 'Artist', album: '',
  }, expect.any(Number));
  expect(onClose).toHaveBeenCalledOnce();
});

it('does not close a newly opened dialog when an older apply finishes', async () => {
  const t = useI18nStore.getState().t;
  const result = {
    id: 3, trackName: 'Deferred Song', artistName: 'Artist', albumName: '',
    duration: 90, instrumental: false, syncedLyrics: '[00:01.00]line', plainLyrics: null,
  };
  const apply = deferred<'applied' | 'cancelled'>();
  lrclibSearch.mockReset().mockResolvedValueOnce([result]);
  useLrcStore.getState().newLrc();
  useLrcStore.setState({ requestApplyFetchedLyrics: vi.fn(() => apply.promise) as never });
  const onClose = vi.fn();
  const oldDialog = render(<LrcLibModal onClose={onClose} />);
  fireEvent.change(screen.getByRole('textbox', { name: t.lrclib.fieldTitle }), { target: { value: 'Deferred Song' } });
  fireEvent.click(screen.getByRole('button', { name: t.lrclib.search }));
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
  fireEvent.click(screen.getByRole('button', { name: `${t.lrclib.confirm}: Deferred Song — Artist` }));
  oldDialog.unmount();
  render(<LrcLibModal onClose={onClose} />);

  await act(async () => { apply.resolve('applied'); await apply.promise; });

  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByRole('dialog', { name: t.lrclib.title })).toBeTruthy();
});

it('shows a search error instead of no-results when LRCLIB returns an unexpected payload', async () => {
  const t = useI18nStore.getState().t;
  lrclibSearch.mockReset().mockRejectedValueOnce(new Error('LRCLIB unexpected response shape'));
  useLrcStore.getState().newLrc();
  render(<LrcLibModal onClose={() => {}} />);
  fireEvent.change(screen.getByRole('textbox', { name: t.lrclib.fieldTitle }), { target: { value: 'Song' } });
  fireEvent.click(screen.getByRole('button', { name: t.lrclib.search }));
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });

  expect(screen.getByText(t.lrclib.error)).toBeTruthy();
  expect(screen.queryByText(t.lrclib.noResults)).toBeNull();
});
