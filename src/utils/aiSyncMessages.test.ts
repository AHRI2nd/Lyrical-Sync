import { describe, expect, it } from "vitest";
import { translations } from "../i18n/translations";
import { localizeAiSyncError } from "./aiSyncMessages";

describe("localizeAiSyncError", () => {
  it("shows location for empty tokens and indicates omitted details", () => {
    const message = 'AI_SYNC_ERROR:unsupported_lyrics:{"version":1,"truncated":true,"unsupported":[{"index":2,"characters":[],"reason":"empty"}]}';
    const result = localizeAiSyncError(message, translations.en);
    expect(result).toContain("Line 3");
    expect(result).toContain(translations.en.aiSyncDetailsTruncated);
  });
  it("shows unsupported characters and original line numbers", () => {
    const message = 'AI_SYNC_ERROR:unsupported_lyrics:{"unsupported":[{"index":7,"characters":["🙂"]}]}';
    expect(localizeAiSyncError(message, translations.en)).toContain("🙂");
    expect(localizeAiSyncError(message, translations.en)).toContain("8");
  });
  it.each(["en", "ja"] as const)("maps stable sidecar error codes to the %s locale", (lang) => {
    const t = translations[lang];
    expect(localizeAiSyncError("AI_SYNC_ERROR:audio_too_short", t)).toBe(t.aiSyncErrorAudioTooShort);
    expect(localizeAiSyncError("AI_SYNC_ERROR:unsupported_lyrics", t)).toBe(t.aiSyncErrorUnsupported);
    expect(localizeAiSyncError("AI_SYNC_ERROR:unrecognized_code", t)).toBe(t.aiSyncErrorGeneral);
  });

  it.each(["en", "ja"] as const)("maps sidecar failures to the %s locale without exposing raw diagnostics", (lang) => {
    const t = translations[lang];
    expect(localizeAiSyncError("Error: 패키지 임포트 실패: /private/user/path", t)).toBe(t.aiSyncErrorPackages);
    expect(localizeAiSyncError("Error: 모델 로드 실패: /private/user/model.onnx", t)).toBe(t.aiSyncErrorModel);
    expect(localizeAiSyncError("오디오가 너무 짧습니다 (0.20초)", t)).toBe(t.aiSyncErrorAudioTooShort);
    expect(localizeAiSyncError("정렬 모델이 지원하지 않는 문자가 포함되어 있습니다", t)).toBe(t.aiSyncErrorUnsupported);
    expect(localizeAiSyncError("unexpected platform exception", t)).toBe(t.aiSyncErrorGeneral);
  });
});
