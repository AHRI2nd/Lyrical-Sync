import { expect, it } from 'vitest';
import { translations } from './translations';
import { SPOTIFY_REDIRECT_URI } from '../utils/spotifyAuth';

it('keeps the supported language dictionaries in parity', () => {
  const expected = Object.keys(translations.ko).sort();
  expect(Object.keys(translations.en).sort()).toEqual(expected);
  expect(Object.keys(translations.ja).sort()).toEqual(expected);
});

it('keeps Spotify settings labels translated in all supported languages', () => {
  for (const lang of ['ko', 'en', 'ja'] as const) {
    const t = translations[lang];
    expect(t.spotifyModeToggle).toBeTruthy();
    expect(t.spotifyModeActive).toBeTruthy();
    expect(t.spotifyModeLocal).toBeTruthy();
    expect(t.spotifyConnectFirst).toBeTruthy();
  }
  expect(translations.en.spotifyModeActive).not.toMatch(/[가-힣]/);
  expect(translations.ja.spotifyModeLocal).not.toMatch(/[가-힣]/);
});

it('keeps Spotify setup text aligned with the runtime redirect URI', () => {
  for (const lang of ['ko', 'en', 'ja'] as const) {
    expect(translations[lang].spotifySetupRedirect).toContain(SPOTIFY_REDIRECT_URI);
    expect(JSON.stringify(translations[lang].helpSpotifySteps)).toContain(SPOTIFY_REDIRECT_URI);
    expect(JSON.stringify(translations[lang])).not.toContain('54321');
    expect(JSON.stringify(translations[lang])).not.toContain('lyricsync://callback');
  }
});

it('describes the one-GiB audio file and decoded PCM limits in every language', () => {
  for (const lang of ['ko', 'en', 'ja'] as const) {
    expect(translations[lang].toast.audioResourceLimit).toContain('1 GiB');
  }
});

it('explains that AI alignment is available in File and YouTube modes', () => {
  expect(translations.ko.aiSyncModeUnsupported).toBe('AI 자동 동기화는 파일 또는 YouTube 모드에서만 사용할 수 있습니다');
  expect(translations.en.aiSyncModeUnsupported).toBe('AI auto sync is available only in File and YouTube modes');
  expect(translations.ja.aiSyncModeUnsupported).toBe('AI自動同期はファイルモードまたはYouTubeモードでのみ使用できます');
});
