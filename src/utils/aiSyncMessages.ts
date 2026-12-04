import type { Translations } from "../i18n/translations";

export function localizeAiSyncError(message: string, t: Translations): string {
  const normalized = message.replace(/^Error:\s*/i, "").trim();
  const detailPrefix = "AI_SYNC_ERROR:unsupported_lyrics:";
  if (normalized.startsWith(detailPrefix)) {
    try {
      const parsed = JSON.parse(normalized.slice(detailPrefix.length));
      if (Array.isArray(parsed.unsupported)) {
        const entries = parsed.unsupported.slice(0, 20).flatMap((entry: unknown) => {
          if (!entry || typeof entry !== "object") return [];
          const { index, characters } = entry as { index?: unknown; characters?: unknown };
          if (!Number.isSafeInteger(index) || (index as number) < 0 || !Array.isArray(characters)) return [];
          const chars = characters.filter((value: unknown): value is string =>
            typeof value === "string" && [...value].length === 1 && !/[\u0000-\u001f\u007f-\u009f]/u.test(value)).slice(0, 20);
          return chars.length ? [`${t.aiSyncUnsupportedLine} ${(index as number) + 1}: ${chars.join(" ")}`] : [];
        });
        if (entries.length) return `${t.aiSyncErrorUnsupported} ${entries.join("; ")}`;
      }
    } catch { /* Fall back to the generic localized error. */ }
    return t.aiSyncErrorUnsupported;
  }
  const code = /^AI_SYNC_ERROR:([a-z_]+)$/.exec(normalized)?.[1];
  if (code === "packages") return t.aiSyncErrorPackages;
  if (code === "model") return t.aiSyncErrorModel;
  if (code === "audio") return t.aiSyncErrorAudio;
  if (code === "audio_too_short") return t.aiSyncErrorAudioTooShort;
  if (code === "unsupported_lyrics") return t.aiSyncErrorUnsupported;
  if (/^(패키지 임포트 실패|demucs 패키지 미설치)/i.test(normalized)) return t.aiSyncErrorPackages;
  if (/^모델 로드 실패/i.test(normalized)) return t.aiSyncErrorModel;
  if (/^오디오가 너무 짧습니다/i.test(normalized)) return t.aiSyncErrorAudioTooShort;
  if (/^(오디오 로드 실패|보컬 분리 실패|저장 실패)/i.test(normalized)) return t.aiSyncErrorAudio;
  if (/지원하지 않는 문자/.test(normalized)) return t.aiSyncErrorUnsupported;
  return t.aiSyncErrorGeneral;
}
