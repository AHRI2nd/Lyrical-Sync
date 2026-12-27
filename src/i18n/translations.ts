export type Lang = "ko" | "en" | "ja";

export interface Translations {
  // Common
  close: string;
  cancelLabel: string;
  applyLabel: string;
  translationSplitTitle: string;
  translationSplitHint: string;
  translationFirstPart: string;
  translationSecondPart: string;
  translationSplitAction: string;
  translationPasteTitle: string;
  translationPasteHint: string;
  translationPasteLine: string;
  translationPasteApply: string;
  audioRequired: string;
  // Header
  newFileTitle: string;
  newFileBtn: string;
  openLrc: string;
  recentFiles: string;
  languagePicker: string;
  clearRecentFiles: string;
  save: string;
  saveAs: string;
  saveFormatTitle: string;
  saveFormatLrcDesc: string;
  saveFormatSrtDesc: string;
  saveFormatVttDesc: string;
  saveFormatAssDesc: string;
  unsavedChanges: string;
  undo: string;
  redo: string;
  historyPanelTitle: string;
  historyCurrent: string;
  historyStart: string;
  historyLabels: Record<
    | "commitSyllables" | "clearSyllables" | "stampLine" | "setLines" | "addLine"
    | "insertLines" | "deleteLine" | "duplicateLine" | "mergeLine"
    | "splitLine" | "moveLine" | "scaleTimestamps" | "deleteLines" | "shiftLines"
    | "clearTimestamps" | "loadDoc" | "applyOffset" | "shiftTimeRange" | "replaceAll" | "aiSync" | "snapBeatGrid"
    | "editText" | "editMetadata" | "convertFormat",
    string
  >;
  // Help modal
  helpTitle: string;
  helpTabShortcuts: string;
  helpTabAi: string;
  helpTabSpotify: string;
  shortcutsTitle: string;
  shortcutNote: string;
  helpGroupPlayback: string;
  helpGroupEdit: string;
  helpGroupMouse: string;
  helpGroupCharSync: string;
  shortcutDescs: {
    s1: string; s2: string; s3: string; s4: string; s5: string; s6: string;
    space: string; backspace: string;
    enter: string; splitLine: string; undo: string; redo: string; find: string;
    tsEditKey: string; tsEditDesc: string; tsStampKey: string; tsStampDesc: string;
    lineClickKey: string; lineClickDesc: string; markerClickKey: string; markerClickDesc: string;
    csStamp: string; csMove: string;
    csDragKey: string; csDragDesc: string; csClickKey: string; csClickDesc: string;
    csClearKey: string; csClearDesc: string; csNudgeKey: string; csNudgeDesc: string;
  };
  menu: {
    file: string; edit: string; playback: string; mode: string; view: string; help: string;
    settings: string; saveAsLrc: string; saveAsSrt: string; quit: string;
    playPause: string; skipBack5: string; skipBack1: string;
    skipFwd1: string; skipFwd5: string; stop: string;
  };
  drop: {
    overlayHint: string;
    replaceTitle: string;
    replaceAudio: string;
    replaceLyrics: string;
    replaceBoth: string;
    replaceOk: string;
    replaceCancel: string;
  };
  charSync: {
    glyphMarkerLane: string;
    selectedGlyph: string;
    selectedTime: string;
    currentLine: string;
    displaySpan: string;
    waveformView: string;
    glyphMarkers: string;
    playhead: string;
    help: string;
    more: string;
    waveformPreparing: string;
    waveformNoAudio: string;
    prevWindow: string;
    nextWindow: string;
    viewportFixed: string;
    repeatLine: string;
    repeatOn: string;
    repeatOff: string;
    repeatUnavailable: string;
    followPlayback: string;
    markerGroupHint: string;
    waveformHeight: string;
    waveformStyle: string;
    waveformContinuous: string;
    waveformBars: string;
    waveformUnavailable: string;
    timeRuler: string;
    modeLine: string;
    modeChar: string;
    unitLabel: string;
    unitChar: string;
    unitWord: string;
    hint: string;
    stampHint: string;
    clearTimingButton: string;
    clearSelectedGlyph: string;
    clearTimingTitle: string;
    clearTimingMessage: string;
    clearTimingConfirm: string;
    clearTimingDone: string;
    undoClear: string;
    shortcuts: string;
    previousSelection: string;
    shortcutSyncHint: string;
    fixedShortcuts: string;
    glyphSelection: string;
    nudgeShortcut: string;
    mouseControls: string;
    paintGesture: string;
    paintAction: string;
    clearGesture: string;
    clearAction: string;
    seekGesture: string;
    seekAction: string;
    replayLine: string;
    replayLineRequirement: string;
    replayLineOutOfRange: string;
    clearLine: string;
    current: string;
    empty: string;
    retokenizeTitle: string;
    retokenizeMsg: string;
    retokenizeOk: string;
    retokenizeCancel: string;
    unitChangeMsg: string;
    badge: string;
    endCell: string;
    glyphProgress: string;
    prevLine: string;
    nextLine: string;
  };
  devicePicker: {
    button: string;
    title: string;
    refresh: string;
    loading: string;
    empty: string;
    error: string;
    transferFailed: string;
    active: string;
    close: string;
    hint: string;
  };
  lrclib: {
    button: string; title: string;
    fieldTitle: string; fieldArtist: string; fieldAlbum: string;
    search: string; searching: string; noResults: string; error: string; hint: string;
    syncedOnly: string; plainOnly: string;
    preview: string; confirm: string;
    instrumental: string; noLyrics: string; synced: string; plain: string;
    previewTitle: string; close: string;
  };
  lrclibPublish: {
    button: string;
    title: string;
    duration: string;
    syncedLines: string;
    missing: string;
    needTitle: string;
    needArtist: string;
    needDuration: string;
    needSync: string;
    invalidTimestamp: string;
    unsupportedTimestampText: string;
    unsupportedMultiline: string;
    changed: string;
    hint: string;
    warning: string;
    confirm: string;
    publish: string;
    publishing: string;
    cancelNotice: string;
    success: string;
    failed: string;
    close: string;
    cancel: string;
  };
  helpAiSteps: { title: string; desc: string }[];
  helpSpotifySteps: { title: string; desc: string }[];
  helpYoutubeSteps: { title: string; desc: string }[];
  helpViewGuide: string;
  helpTabYouTube: string;
  settingsViewGuide: string;
  // AudioPlayer
  openAudio: string;
  zoom: string;
  zoomIn: string;
  zoomOut: string;
  volume: string;
  noAudioShort: string;
  audioPlaybackFailureHint: string;
  tooltipSkipBack5: string;
  tooltipSkipBack1: string;
  tooltipPlayPause: string;
  tooltipSkipFwd1: string;
  tooltipSkipFwd5: string;
  tooltipStop: string;
  tooltipLoop: string;
  tooltipMarkers: string;
  playerMore: string;
  playerSpeed: string;
  tooltipSpeedDown: string;
  tooltipSpeedUp: string;
  tooltipViewWaveform: string;
  tooltipViewSeekBar: string;
  // LrcEditor
  lyricsEditor: string;
  addLine: string;
  findReplace: string;
  editorTools: string;
  findPrevious: string;
  findNext: string;
  findPlaceholder: string;
  replacePlaceholder: string;
  replaceBtn: string;
  replaceAll: string;
  caseSensitive: string;
  noMatches: string;
  timeShift: string;
  tsScale: string;
  tsScaleFactor: string;
  tsScaleHint: string;
  translationToggle: string;
  translationPlaceholder: string;
  settingsTranslationDesc: string;
  translationWarningTitle: string;
  translationWarningMessage: string;
  translationWarningOk: string;
  translationWarningCancel: string;
  bpmTitle: string;
  bpmHint: string;
  bpmDetecting: string;
  bpmDetectFailed: string;
  bpmDecodeError: string;
  bpmLabel: string;
  bpmOffset: string;
  bpmTapTempo: string;
  bpmScopeAll: string;
  bpmScopeSelected: string;
  bpmConfidence: string;
  bpmAppliedAll: string;
  bpmAppliedCount: string;
  batchOutputFolder: string;
  batchOutputFolderEmpty: string;
  batchStatusCancelled: string;
  batchSummaryCancelled: string;
  batchStopping: string;
  bpmManualHint: string;
  batchTitle: string;
  batchHint: string;
  batchSelectFiles: string;
  batchNoFiles: string;
  batchNoAudioMatch: string;
  batchStatusPending: string;
  batchStatusProcessing: string;
  batchStatusDone: string;
  batchStatusError: string;
  batchOpOffset: string;
  batchOpConvert: string;
  batchOpTag: string;
  batchOffsetLabel: string;
  batchTagHint: string;
  batchRun: string;
  batchRunning: string;
  batchStop: string;
  batchSummaryDone: string;
  batchSummaryError: string;
  batchErrorAssUnrepresentable: string;
  batchErrorVttUnrepresentable: string;
  batchErrorVttInvalidSyllable: string;
  batchErrorDuplicateOutput: string;
  timeShiftTooltip: string;
  timeShiftFrom: string;
  timeShiftTo: string;
  timeShiftDelta: string;
  timeShiftApply: string;
  timeShiftSec: string;
  warnOutOfOrder: string;
  warnDuplicate: string;
  validationSummary: string;
  validationTitle: string;
  validationStatComplete: string;
  validationStatStamped: string;
  validationStatLines: string;
  validationUnstamped: string;
  validationNoIssues: string;
  noLines: string;
  stampTooltip: string;
  linePlaceholder: string;
  deleteLine: string;
  duplicateLine: string;
  mergeLineUp: string;
  loopLine: string;
  reorderLine: string;
  bulkSelected: string;
  bulkShift: string;
  bulkClearTs: string;
  bulkDelete: string;
  bulkDeselect: string;
  currentTimeLabel: string;
  // MetaEditor
  songInfo: string;
  metaTitle: { label: string; placeholder: string };
  metaArtist: { label: string; placeholder: string };
  metaAlbum: { label: string; placeholder: string };
  metaBy: { label: string; placeholder: string };
  metaOffset: string;
  metaSaveOptions: string;
  metaSaveOptionsLegend: string;
  metaWarnOmission: string;
  metaOmissionTitle: string;
  metaOmissionMessage: string;
  metaOffsetShort: string;
  applyOffset: string;
  applyOffsetTooltip: string;
  viewAll: string;
  importSrt: string;
  rawEditorTitle: string;
  rawEditorApply: string;
  rawEditorCancel: string;
  rawEditorStale: string;
  rawEditorReservedTagConflict: string;
  previewBtn: string;
  previewClose: string;
  previewUntitled: string;
  previewNoLyrics: string;
  previewNoTimestamps: string;
  // Confirm new file dialog
  confirmNewTitle: string;
  confirmNewMessage: string;
  confirmNewOk: string;
  confirmNewCancel: string;
  closeUnsavedTitle: string;
  closeUnsavedMessage: string;
  closeWithoutSaving: string;
  srtOnlyDataLossTitle: string;
  srtOnlyDataLossMessage: string;
  srtOnlyDataLossConfirm: string;
  // In-app updater
  updater: {
    title: string;
    readyTitle: string;
    errorTitle: string;
    newVersion: string;
    downloading: string;
    readyMessage: string;
    later: string;
    update: string;
    restart: string;
    close: string;
    busyHint: string;
  };
  // Settings modal
  settingsTitle: string;
  settingsTabGeneral: string;
  settingsTabShortcuts: string;
  settingsTabPreview: string;
  settingsTabModels: string;
  previewFontScaleLabel: string;
  previewActiveColorLabel: string;
  previewAccentColorLabel: string;
  previewGlowLabel: string;
  previewStyleSettingsTooltip: string;
  settingsAutoUpdate: string;
  settingsTimestampNudge: string;
  timestampEarlier: string;
  timestampLater: string;
  settingsAutoUpdateDesc: string;
  settingsAutoSave: string;
  settingsAutoSaveDesc: string;
  settingsElrcNotice: string;
  settingsElrcNoticeDesc: string;
  settingsLyricsFontSize: string;
  settingsGlyphMarkers: string;
  settingsGlyphMarkersDesc: string;
  settingsSpellCheck: string;
  settingsSpellCheckDesc: string;
  elrcNotice: {
    title: string;
    message: string;
    confirm: string;
    dontShowAgain: string;
  };
  recovery: {
    title: string;
    message: string;
    restore: string;
    discard: string;
    discardFailed: string;
    lines: string;
  };
  toast: {
    saved: string;
    saveFailed: string;
    saveDurabilityUnconfirmed: string;
    settingsSaveFailed: string;
    fileChanged: string;
    conflictPreserved: string;
    srtBlankRowsUnsupported: string;
    vttBlankRowsUnsupported: string;
    vttInvalidSyllableTime: string;
    srtLossyDocument: string;
    assUnrepresentableContent: string;
    assCueEndUnsupported: string;
    subtitleTimestampUnsupported: string;
    lrcInlineEscapeNotice: string;
    lrcInlineEscapeConflict: string;
    lrcMetadataLineBreak: string;
    lrcReservedTagConflict: string;
    invalidTimestamp: string;
    recoveryFailed: string;
    runtimeFailed: string;
    openFailed: string;
    recentFilesClearFailed: string;
    lyricResourceLimit: string;
    audioLoadFailed: string;
    audioResourceLimit: string;
    aiSyncDone: string;
    aiSyncFailed: string;
    modelDownloaded: string;
    modelDownloadFailed: string;
    deviceUnavailable: string;
    deviceControlFailed: string;
    spotifyActionFailed: string;
    spotifyCallbackListenerUnavailable: string;
    spotifySessionRestoreFailed: string;
    spotifyTokenCleanupFailed: string;
  };
  keys: {
    title: string;
    capturing: string;
    reset: string;
    conflict: string;
    reserved: string;
    fixedShortcutConflict: string;
    hint: string;
    skipBack5: string;
    skipBack1: string;
    playPause: string;
    skipFwd1: string;
    skipFwd5: string;
    stop: string;
    stamp: string;
    prevLine: string;
  };
  settingsCheckNow: string;
  settingsChecking: string;
  settingsUpToDate: string;
  settingsUiScale: string;
  settingsUiScaleReset: string;
  // Model download
  modelCategoryDemucs: string;
  modelCategoryCTC: string;
  modelCategoryWav2vec2: string;
  modelInstall: string;
  modelInstalling: string;
  modelInstalled: string;
  modelDelete: string;
  modelCancel: string;
  modelStoragePath: string;
  modelMb: string;
  notificationRegion: string;
  dismissNotification: string;
  estimatedSize: string;
  setupErrorGeneric: string;
  setupErrorBusy: string;
  setupErrorRestore: string;
  setupErrorRetained: string;
  modelErrorPrefix: string;
  modelDownloadSizeLimit: string;
  modelInUse: string;
  modelRequired: string;
  modelOptional: string;
  modelRequiredHint: string;
  modelOptionalHint: string;
  aiUsageTitle: string;
  aiUsageSeparation: string;
  aiUsageSeparationDesc: string;
  aiUsageVad: string;
  aiUsageVadDesc: string;
  aiUsageNeedModel: string;
  aiUsageNeedSeparation: string;
  modelChangeDir: string;
  modelResetDir: string;
  modelCopyPath: string;
  modelInstalledVariants: string;
  modelNoneInstalled: string;
  // AI Auto Sync
  aiLanguageLabel: string;
  aiLanguageAuto: string;
  aiLanguageEnglish: string;
  aiLanguageKorean: string;
  aiLanguageJapanese: string;
  aiAutoSync: string;
  aiAutoSyncDescription: string;
  aiSyncRunning: string;
  aiSyncCancel: string;
  aiSyncClear: string;
  aiSyncNoModel: string;
  aiSyncModelInventoryError: string;
  aiSyncRetryModelCheck: string;
  aiSyncCheckingModel: string;
  aiSyncGlyphWarnTitle: string;
  aiSyncGlyphWarnMsg: string;
  aiSyncGlyphWarnOk: string;
  aiSyncNoAudio: string;
  aiSyncModeUnsupported: string;
  aiSyncDone: string;
  aiSyncError: string;
  aiSyncErrorGeneral: string;
  aiSyncErrorPackages: string;
  aiSyncErrorModel: string;
  aiSyncErrorAudio: string;
  aiSyncErrorAudioTooShort: string;
  aiSyncErrorUnsupported: string;
  aiSyncUnsupportedLine: string;
  aiSyncEmptyToken: string;
  aiSyncDetailsTruncated: string;
  aiSyncSkippedRows: string;
  aiSyncRemovedSymbols: string;
  aiSyncWarning: string;
  aiSyncStatusLoadingModel: string;
  aiSyncStatusLoadingAudio: string;
  aiSyncStatusAnalyzing: string;
  aiSyncStatusAligning: string;
  aiSyncStatusDone: string;
  aiSyncConfidenceHigh: string;
  aiSyncConfidenceLow: string;
  aiSyncConfidenceLabel: string;
  aiConfidenceRelativeScore: string;
  aiSyncStatusPostprocessing: string;
  aiSyncBlankOffset: string;
  aiSyncBlankOffsetDesc: string;
  settingsVenvTitle: string;
  settingsVenvReady: string;
  settingsVenvNoPackages: string;
  settingsVenvNotCreated: string;
  settingsVenvCreate: string;
  settingsVenvCreating: string;
  settingsVenvInstallTitle: string;
  settingsVenvRefresh: string;
  settingsVenvChecking: string;
  settingsVenvCheckFailed: string;
  settingsVenvProgressUnavailable: string;
  settingsVenvDownloadProgress: string;
  settingsVenvInstallBtn: string;
  settingsVenvInstalling: string;
  settingsVenvCmdWarning: string;
  // Spotify
  settingsTabSpotify: string;
  spotifyClientId: string;
  spotifyModeToggle: string;
  spotifyModeActive: string;
  spotifyModeLocal: string;
  spotifyConnectFirst: string;
  spotifySetupCreateApp: string;
  spotifySetupRedirect: string;
  spotifySetupSaveId: string;
  spotifyConnectError: string;
  spotifyClientIdNeedsSave: string;
  spotifyClientIdPlaceholder: string;
  spotifyClientIdSave: string;
  spotifyClientIdSaved: string;
  spotifyConnect: string;
  spotifyConnecting: string;
  spotifyConnected: string;
  spotifyOpenInSpotify: string;
  spotifyLogout: string;
  spotifyNoClientId: string;
  spotifyNoClientIdDesc: string;
  spotifyPremiumRequired: string;
  spotifyCurrentlyPlaying: string;
  spotifyLoadThisTrack: string;
  spotifyLoadYes: string;
  spotifyLoadNo: string;
  spotifySearchTitle: string;
  spotifySearchPlaceholder: string;
  spotifyMyPlaylists: string;
  spotifyLoadMore: string;
  spotifySearchFailed: string;
  spotifyNoResults: string;
  spotifyLoading: string;
  spotifyPlaylistTrackCount: string;
  spotifyServiceModeInfo: string;
  spotifyBackToFileMode: string;
  spotifyNoTrackTitle: string;
  spotifyNoTrackMessage: string;
  spotifySearchTrack: string;
  modeSelect: string;
  modeFile: string;
  modeYouTube: string;
  modeComingSoon: string;
  modeDevice: string;
  deviceSourceApp: string;
  deviceWaiting: string;
  spotifyLoadCurrent: string;
  spotifyNoTrackAlertTitle: string;
  spotifyNoTrackAlertMessage: string;
  spotifyNoTrackAlertOk: string;
  spotifyPlaylistLoadFailed: string;
  spotifyNoPlayableDevices: string;
  spotifyPlaybackFailed: string;
  settingsTabYouTube: string;
  ytdlpTitle: string;
  ytdlpCancel: string;
  ytdlpInstalled: string;
  ytdlpNotInstalled: string;
  ytdlpVersion: string;
  ytdlpDownload: string;
  ytdlpUpdate: string;
  ytdlpDownloading: string;
  ytdlpChecking: string;
  ytdlpRefresh: string;
  ytdlpAudioQuality: string;
  ytdlpQualityBest: string;
  ytdlpQuality192: string;
  ytdlpQuality128: string;
  ytdlpCookiesFile: string;
  ytdlpCookiesFileDesc: string;
  ytdlpCookiesSelect: string;
  ytdlpCookiesClear: string;
  ytdlpCookieFileReselectRequired: string;
  ytdlpProxy: string;
  ytdlpProxyPlaceholder: string;
  ytdlpProxySave: string;
  ytdlpProxyAuthUnsupported: string;
  ytdlpInvalidUrl: string;
  timestampInputInvalid: string;
  ytdlpInfoText: string;
  youtubeUrlPlaceholder: string;
  youtubeDisclaimer: string;
  youtubeLoad: string;
  youtubeAgree: string;
  youtubeLoading: string;
  youtubeCancel: string;
  youtubeNotInstalled: string;
  youtubeOpenLink: string;
  youtubeModalTitle: string;
  youtubeModeLabel: string;
  youtubeModeRequiresYtdlp: string;
  youtubeModeOn: string;
  youtubeModeOff: string;
}

const ko: Translations = {
  close: "닫기",
  cancelLabel: "취소",
  applyLabel: "적용",
  translationSplitTitle: "번역 줄 나누기",
  translationSplitHint: "원문을 나눈 위치에 맞게 번역도 앞뒤로 나눠주세요.",
  translationFirstPart: "앞 줄 번역",
  translationSecondPart: "뒷 줄 번역",
  translationSplitAction: "줄 나누기",
  translationPasteTitle: "붙여넣은 줄 번역",
  translationPasteHint: "각 가사 줄의 번역을 입력하세요. 비워 두면 번역 없이 적용됩니다.",
  translationPasteLine: "줄",
  translationPasteApply: "붙여넣기 적용",
  audioRequired: "오디오 파일을 먼저 열어주세요",
  newFileTitle: "새 LRC 파일",
  newFileBtn: "새로 만들기",
  openLrc: "가사 열기",
  recentFiles: "최근 파일",
  languagePicker: "언어 선택",
  clearRecentFiles: "최근 파일 목록 지우기",
  save: "저장",
  saveAs: "다른 이름으로 저장",
  saveFormatTitle: "저장 형식 선택",
  saveFormatLrcDesc: "가사 동기화 파일",
  saveFormatSrtDesc: "영상 자막 파일",
  saveFormatVttDesc: "웹 영상 자막 (HTML5)",
  saveFormatAssDesc: "노래방 영상 자막 (글자 동기화 \\k)",
  unsavedChanges: "저장되지 않은 변경사항이 있습니다",
  undo: "실행 취소",
  redo: "다시 실행",
  historyPanelTitle: "편집 히스토리",
  historyCurrent: "현재",
  historyStart: "시작",
  historyLabels: {
      commitSyllables: "글자 동기화 입력",
      clearSyllables: "글자 동기화 해제",
      stampLine: "타임스탬프 찍기",
      setLines: "가사 줄 일괄 변경",
      addLine: "줄 추가",
      insertLines: "줄 삽입",
      deleteLine: "줄 삭제",
      duplicateLine: "줄 복제",
      mergeLine: "줄 병합",
      splitLine: "줄 분할",
      moveLine: "줄 순서 이동",
      scaleTimestamps: "타임스탬프 스케일",
      deleteLines: "줄 일괄 삭제",
      shiftLines: "타임스탬프 이동",
      clearTimestamps: "타임스탬프 지우기",
      loadDoc: "가사 불러오기",
      applyOffset: "오프셋 적용",
      shiftTimeRange: "구간 시간 이동",
      replaceAll: "찾아바꾸기 ({count}곳)",
      aiSync: "AI 자동 동기화",
      snapBeatGrid: "BPM 그리드 스냅",
      editText: "가사 편집",
      editMetadata: "메타데이터 편집",
      convertFormat: "파일 형식 변환",
  },
  helpTitle: "도움말",
  helpTabShortcuts: "단축키",
  helpTabAi: "AI 사용법",
  helpTabSpotify: "Spotify",
  shortcutsTitle: "단축키 안내",
  shortcutNote: "* 인풋 포커스 중일 때는 단축키가 동작하지 않습니다.",
  helpGroupPlayback: "재생 · 탐색",
  helpGroupEdit: "편집",
  helpGroupMouse: "마우스",
  helpGroupCharSync: "글자 동기화 모드",
  shortcutDescs: {
    s1: "−5초 뒤로 스킵",
    s2: "−1초 뒤로 스킵",
    s3: "재생 / 일시정지",
    s4: "+1초 앞으로 스킵",
    s5: "+5초 앞으로 스킵",
    s6: "정지 및 처음으로",
    space: "현재 줄에 타임스탬프 찍기 + 다음 줄로 이동",
    backspace: "이전 줄로 이동",
    enter: "가사 편집 중 현재 줄 아래에 새 줄 삽입",
    splitLine: "커서 위치에서 줄을 둘로 분할",
    undo: "실행 취소",
    redo: "다시 실행",
    find: "찾기 / 바꾸기 열기",
    tsEditKey: "좌클릭",
    tsEditDesc: "타임스탬프 직접 편집 (숫자키로 MM:SS.xx 입력, Enter 확정 · Esc 취소)",
    tsStampKey: "우클릭",
    tsStampDesc: "타임스탬프를 현재 재생 시간으로 설정",
    lineClickKey: "줄 클릭",
    lineClickDesc: "해당 타임스탬프로 재생 위치 이동",
    markerClickKey: "마커 클릭",
    markerClickDesc: "파형 마커 → 해당 가사 줄 선택",
    csStamp: "현재 글자에 타임스탬프 찍기 + 다음 글자로",
    csMove: "이전 / 다음 글자로 이동",
    csDragKey: "글자 드래그(칠하기)",
    csDragDesc: "재생 중 글자 위를 끌면 지나는 글자가 현재 재생 시간으로 찍히고 다음 글자가 준비됨(재생헤드 이동 없음)",
    csClickKey: "글자 클릭",
    csClickDesc: "글자를 활성(준비) 상태로 선택",
    csClearKey: "글자 우클릭",
    csClearDesc: "그 글자의 시각만 제거",
    csNudgeKey: "Shift + ← / →",
    csNudgeDesc: "현재 글자 시각을 ±0.05초 미세조정",
  },
  menu: {
    file: "파일", edit: "편집", playback: "재생", mode: "모드", view: "보기", help: "도움말",
    settings: "설정…", saveAsLrc: "LRC로 저장…", saveAsSrt: "SRT로 저장…", quit: "Lyrical Sync 종료",
    playPause: "재생 / 일시정지", skipBack5: "5초 뒤로", skipBack1: "1초 뒤로",
    skipFwd1: "1초 앞으로", skipFwd5: "5초 앞으로", stop: "정지",
  },
  drop: {
    overlayHint: "여기에 파일을 놓아 열기",
    replaceTitle: "파일 열기",
    replaceAudio: "작업 중인 오디오가 있습니다. 새 오디오로 교체하시겠습니까?",
    replaceLyrics: "작업 중인 가사가 있습니다. 저장하지 않은 변경 사항은 사라집니다. 교체하시겠습니까?",
    replaceBoth: "작업 중인 오디오·가사가 있습니다. 저장하지 않은 변경 사항은 사라집니다. 교체하시겠습니까?",
    replaceOk: "교체",
    replaceCancel: "취소",
  },
  charSync: {
    glyphMarkerLane: "시간축 글자 마커",
    selectedGlyph: "선택 항목",
    selectedTime: "타임스탬프",
    currentLine: "현재 줄",
    displaySpan: "{seconds}초 구간",
    waveformView: "파형 보기",
    glyphMarkers: "글자 마커 표시",
    playhead: "재생 위치",
    help: "조작 안내",
    more: "추가 작업",
    waveformPreparing: "파형 준비 중…",
    waveformNoAudio: "오디오를 열면 파형을 표시합니다",
    prevWindow: "이전 시간 구간",
    nextWindow: "다음 시간 구간",
    viewportFixed: "재생 위치 추적 · 중앙 기준",
    repeatLine: "줄 반복",
    repeatOn: "켜짐",
    repeatOff: "꺼짐",
    repeatUnavailable: "로컬 오디오와 유효한 줄 시작 시각이 필요합니다",
    followPlayback: "재생 위치 따라가기",
    markerGroupHint: "겹친 마커는 클릭할 때마다 다음 글자를 선택합니다",
    waveformHeight: "파형 높이",
    waveformStyle: "파형 스타일",
    waveformContinuous: "연속 파형",
    waveformBars: "막대 파형",
    waveformUnavailable: "이 재생 모드에서는 파형을 표시할 수 없습니다",
    timeRuler: "시간 눈금",
    modeLine: "줄 동기화",
    modeChar: "글자 동기화",
    unitLabel: "단위",
    unitChar: "글자",
    unitWord: "단어",
    hint: "글자 드래그=재생 시간으로 칠하기 · Space=찍기 · 우클릭=지우기 · Shift+←/→=미세조정 · 파형=탐색",
    stampHint: "타이핑",
    clearTimingButton: "타이밍 지우기…",
    clearSelectedGlyph: "선택 타이밍 지우기",
    clearTimingTitle: "현재 줄의 타이밍을 지울까요?",
    clearTimingMessage: "{count}개의 글자·단어 타이밍을 지웁니다. 가사와 줄 시작 시각은 유지됩니다.",
    clearTimingConfirm: "타이밍 지우기",
    clearTimingDone: "타이밍을 지웠습니다.",
    undoClear: "실행 취소",
    shortcuts: "단축키",
    previousSelection: "이전 줄·글자",
    shortcutSyncHint: "설정한 키는 줄 동기화에서도 사용됩니다.",
    fixedShortcuts: "고정 조작",
    glyphSelection: "이전·다음 글자 선택",
    nudgeShortcut: "타이밍 미세 조정 (0.05초)",
    mouseControls: "마우스 조작",
    paintGesture: "드래그",
    paintAction: "지나는 글자에 현재 재생 시각 기록",
    clearGesture: "우클릭",
    clearAction: "해당 글자 타이밍 지우기",
    seekGesture: "파형 클릭·드래그",
    seekAction: "재생 위치 이동",
    replayLine: "이 줄 재생",
    replayLineRequirement: "재생하려면 이 줄의 시작 시각과 재생 가능한 오디오가 필요합니다.",
    replayLineOutOfRange: "이 줄의 시작 시각이 오디오 길이 밖에 있습니다.",
    clearLine: "이 줄 초기화",
    current: "현재",
    empty: "가사 줄이 없습니다. 먼저 줄 동기화 모드에서 가사를 입력하세요.",
    retokenizeTitle: "글자 동기화 재설정",
    retokenizeMsg: "이 줄은 글자 단위로 동기화되어 있습니다. 텍스트를 수정하면 글자 타이밍이 모두 사라집니다. 계속하시겠습니까?",
    retokenizeOk: "수정하고 재설정",
    retokenizeCancel: "취소",
    unitChangeMsg: "이 줄은 이미 글자 타이밍이 있습니다. 단위를 바꾸면 타이밍이 모두 사라집니다. 계속하시겠습니까?",
    badge: "글자 동기화됨",
    endCell: "다음 줄로 (여기까지 칠하거나 클릭)",
    glyphProgress: "현재 줄의 글자 동기화 진행도",
    prevLine: "이전 줄",
    nextLine: "다음 줄",
  },
  devicePicker: {
    button: "재생 기기",
    title: "재생 기기 선택",
    refresh: "새로고침",
    loading: "기기 목록 불러오는 중…",
    empty: "사용 가능한 기기가 없습니다. Spotify 앱이 실행 중인지 확인하세요.",
    error: "기기 목록을 불러오지 못했습니다. 연결을 확인하고 다시 시도하세요.",
    transferFailed: "재생 기기를 변경하지 못했습니다. 다시 시도하세요.",
    active: "재생 중",
    close: "닫기",
    hint: "기기를 선택하면 해당 기기에서 재생됩니다.",
  },
  lrclib: {
    button: "LRCLIB 불러오기",
    title: "LRCLIB 가사 검색",
    fieldTitle: "제목",
    fieldArtist: "아티스트",
    fieldAlbum: "앨범",
    search: "검색",
    searching: "검색 중…",
    noResults: "검색 결과가 없습니다.",
    error: "검색에 실패했습니다.",
    hint: "제목·아티스트·앨범으로 검색하세요. (제목 우선순위 높음)",
    syncedOnly: "동기화 가사만",
    plainOnly: "일반 가사만",
    preview: "미리보기",
    confirm: "확인",
    instrumental: "연주곡",
    noLyrics: "가사 없음",
    synced: "동기화",
    plain: "가사",
    previewTitle: "가사 미리보기",
    close: "닫기",
  },
  lrclibPublish: {
    button: "LRCLIB에 업로드",
    title: "LRCLIB에 가사 기여",
    duration: "길이",
    syncedLines: "동기화 줄",
    missing: "업로드하려면 다음이 필요합니다:",
    needTitle: "제목",
    needArtist: "아티스트",
    needDuration: "오디오 길이(오디오를 열어주세요)",
    needSync: "타임스탬프가 있는 동기화 가사",
    invalidTimestamp: "유효한 타임스탬프를 사용할 수 없는 줄이 있습니다. 타임스탬프를 수정한 뒤 다시 시도하세요.",
    unsupportedTimestampText: "가사에 타임스탬프 형식의 리터럴 문자가 있어 안전하게 업로드할 수 없습니다. 해당 텍스트를 수정한 뒤 다시 시도하세요.",
    unsupportedMultiline: "한 타임스탬프 줄 안에 여러 줄이 있어 LRCLIB 동기화 형식으로 안전하게 표현할 수 없습니다. 줄을 나누어 다시 시도하세요.",
    changed: "확인 이후 가사나 오디오 길이가 변경되었습니다. 최신 미리보기를 확인하고 다시 확인하세요.",
    hint: "현재 곡 정보·동기화 가사를 LRCLIB에 공개 기여합니다. 정확한 제목·아티스트·길이를 확인하세요.",
    warning: "LRCLIB는 누구나 볼 수 있는 공개 데이터베이스입니다. 부정확하거나 테스트용 가사를 올리면 다른 사용자에게 영향을 주며 되돌리기 어렵습니다. 또한 가사는 저작권의 대상일 수 있으니 본인이 권리를 갖거나 허용된 경우에만 기여하세요. 제목·아티스트·가사가 정확한지 다시 확인하셨나요?",
    confirm: "확인했으며 업로드",
    publish: "업로드",
    publishing: "업로드 중… (작업 증명 계산, 수 초 소요)",
    cancelNotice: "취소하면 대기를 중단합니다. 이미 전송된 요청은 서버에서 처리될 수 있으므로 재시도 전에 확인하세요.",
    success: "업로드 완료! 기여해 주셔서 감사합니다.",
    failed: "업로드 실패",
    close: "닫기",
    cancel: "취소",
  },
  helpAiSteps: [
    { title: "Python 환경 설치", desc: "설정(⚙) → AI 모델 탭에서 내장 Python을 다운로드하고 패키지를 설치합니다." },
    { title: "모델 다운로드", desc: "설정 → AI 모델 탭에서 필수 모델 ctc-mms-300m(1.2 GB)을 다운로드합니다." },
    { title: "AI 자동 싱크 실행", desc: "가사를 입력한 후 LRC 에디터 상단의 'AI 자동 싱크' 버튼을 클릭합니다. 가사 언어를 자동으로 감지해 타임스탬프를 생성합니다." },
    { title: "결과 확인 및 보정", desc: "낮은 상대 점수 배지는 같은 정렬 결과 안에서 점수가 낮다는 뜻이며 확률은 아닙니다. 해당 줄을 확인하고 수동으로 보정하세요. Space 키로 재생 중 실시간 스탬핑도 가능합니다." },
  ],
  helpSpotifySteps: [
    { title: "Client ID 준비", desc: "Spotify Developer Dashboard(developer.spotify.com)에서 앱을 만들고 Redirect URI에 http://127.0.0.1:8888/callback 을 추가합니다." },
    { title: "Client ID 입력", desc: "설정(⚙) → Spotify 탭에서 발급받은 Client ID를 입력하고 저장합니다." },
    { title: "연결 및 곡 선택", desc: "헤더의 모드 메뉴에서 Spotify를 선택해 연결합니다. 현재 재생 중인 곡을 불러오거나 검색으로 곡을 선택하면 Spotify 모드로 전환됩니다." },
    { title: "제한 사항", desc: "Spotify 모드에서는 파형 시각화, 배속 조절, AI Sync를 사용할 수 없습니다. Spotify Premium 계정이 필요합니다." },
  ],
  helpYoutubeSteps: [
    { title: "yt-dlp 설치", desc: "설정(⚙) → YouTube 탭에서 yt-dlp를 다운로드합니다. Python 없이 독립 실행됩니다." },
    { title: "YouTube 모드 활성화", desc: "설정 → YouTube 탭의 모드 토글을 켜거나, 상단 모드 선택 버튼에서 YouTube를 선택합니다." },
    { title: "URL 입력 및 오디오 로드", desc: "파형 영역 하단의 'YouTube 링크' 버튼을 클릭해 URL을 입력합니다. 다운로드 완료 후 파형이 자동 표시됩니다." },
    { title: "타임스탬프 작업", desc: "파일 모드와 동일하게 파형 시각화, 배속 조절, AI 자동 싱크를 모두 사용할 수 있습니다." },
  ],
  helpViewGuide: "자세한 가이드 보기 →",
  helpTabYouTube: "YouTube",
  settingsViewGuide: "설치 가이드 →",
  openAudio: "오디오 열기",
  zoom: "줌",
  zoomIn: "확대",
  zoomOut: "축소",
  volume: "볼륨",
  noAudioShort: "열린 오디오 파일 없음",
  audioPlaybackFailureHint: "재생할 오디오를 준비하지 못했습니다. 다른 파일을 열어 다시 시도하세요. AI 싱크는 별도로 분석하므로 결과가 다를 수 있습니다.",
  tooltipSkipBack5: "[1] −5초",
  tooltipSkipBack1: "[2] −1초",
  tooltipPlayPause: "[3] 재생/일시정지",
  tooltipSkipFwd1: "[4] +1초",
  tooltipSkipFwd5: "[5] +5초",
  tooltipStop: "[6] 처음으로",
  tooltipLoop: "반복재생",
  tooltipMarkers: "가사 마커 표시",
  playerMore: "더보기 (반복·마커)",
  playerSpeed: "배속",
  tooltipSpeedDown: "배속 감소",
  tooltipSpeedUp: "배속 증가",
  tooltipViewWaveform: "파형",
  tooltipViewSeekBar: "재생바",
  lyricsEditor: "가사 편집",
  addLine: "+ 줄 추가",
  findReplace: "찾기/바꾸기",
  editorTools: "도구",
  findPrevious: "이전 일치",
  findNext: "다음 일치",
  findPlaceholder: "찾기...",
  replacePlaceholder: "바꾸기...",
  replaceBtn: "바꾸기",
  replaceAll: "모두 바꾸기",
  caseSensitive: "대소문자 구분",
  noMatches: "결과 없음",
  timeShift: "구간 오프셋",
  tsScale: "타임스탬프 스케일",
  tsScaleFactor: "배율",
  tsScaleHint: "전체 타임스탬프 ×배율 (예: 1.05 = 5% 느리게)",
  translationToggle: "번역 줄 표시",
  settingsTranslationDesc: "각 가사 아래에 번역 입력창을 표시합니다. LRC 번역은 앱 전용 확장 형식이며, 자막에서는 여러 줄로 출력합니다.",
  translationWarningTitle: "번역 줄은 표준 LRC 형식이 아닙니다",
  translationWarningMessage: "번역이 있는 LRC 파일은 번역용 확장 형식으로 저장되어 다른 플레이어와 호환되지 않을 수 있습니다. SRT/VTT/ASS에서는 원문과 번역을 여러 줄로 출력하며, 다시 불러온 SRT는 전체 자막 텍스트로 유지됩니다. 일반 LRC의 /로 시작하는 줄은 원문 그대로 불러옵니다. 번역 입력을 켜시겠습니까?",
  translationWarningOk: "이해했습니다, 켜기",
  translationWarningCancel: "취소",
  translationPlaceholder: "번역 (선택)",
  bpmTitle: "BPM 감지 + 비트 그리드 스냅",
  bpmHint: "오디오에서 박자(BPM)를 추정합니다. 실제 음악 전체에 대한 자동 감지는 배박/절반박 오류가 흔하니, 값을 확인하거나 아래 탭 템포로 직접 보정한 뒤 적용하세요.",
  bpmDetecting: "박자 감지 중...",
  bpmDetectFailed: "박자를 감지하지 못했습니다. 탭 템포로 직접 입력해주세요.",
  bpmDecodeError: "오디오 디코드에 실패했습니다.",
  bpmLabel: "BPM",
  bpmOffset: "첫 비트 시각",
  bpmTapTempo: "탭 템포 (박자에 맞춰 클릭)",
  bpmScopeAll: "전체 줄에 적용",
  bpmScopeSelected: "선택한 줄에 적용",
  bpmConfidence: "신뢰도",
  bpmAppliedAll: "전체 줄에 적용했습니다",
  bpmAppliedCount: "줄에 적용했습니다",
  batchOutputFolder: "출력 폴더",
  batchOutputFolderEmpty: "출력 폴더를 선택하세요",
  batchStatusCancelled: "취소됨",
  batchSummaryCancelled: "취소 {count}개",
  batchStopping: "현재 파일 저장 후 중단합니다…",
  bpmManualHint: "오디오 없이 BPM을 입력하거나 탭 템포를 사용하세요.",
  batchTitle: "일괄 처리",
  batchHint: "선택한 파일에 오프셋·형식 변환·태그를 적용하여 출력 폴더에 새 파일로 저장합니다. 원본이나 기존 출력 파일은 덮어쓰지 않습니다.",
  batchSelectFiles: "파일 선택...",
  batchNoFiles: "선택된 파일이 없습니다",
  batchNoAudioMatch: "매칭된 오디오 없음",
  batchStatusPending: "대기",
  batchStatusProcessing: "처리 중",
  batchStatusDone: "완료",
  batchStatusError: "오류",
  batchOpOffset: "오프셋 적용",
  batchOpConvert: "포맷 변환",
  batchOpTag: "태그 채우기",
  batchOffsetLabel: "이동할 시간",
  batchTagHint: "입력한 필드만 덮어씁니다. LRC 파일에만 적용되며(SRT는 태그 개념이 없어 제외), 오디오 파일 자체의 태그는 변경하지 않습니다.",
  batchRun: "실행",
  batchRunning: "처리 중...",
  batchStop: "중지",
  batchSummaryDone: "개 완료",
  batchSummaryError: "개 실패",
  batchErrorAssUnrepresentable: "ASS는 이 텍스트를 그대로 유지할 수 없습니다.",
  batchErrorVttUnrepresentable: "VTT는 빈 단락 행을 큐에 유지할 수 없습니다.",
  batchErrorVttInvalidSyllable: "VTT는 이 음절 타임스탬프를 큐 내에서 표현할 수 없습니다.",
  batchErrorDuplicateOutput: "중복된 출력 파일명: {name}",
  timeShiftTooltip: "선택한 줄 범위의 타임스탬프를 일괄로 앞뒤로 이동합니다",
  timeShiftFrom: "시작",
  timeShiftTo: "끝",
  timeShiftDelta: "이동량",
  timeShiftApply: "적용",
  timeShiftSec: "초",
  warnOutOfOrder: "이전 줄보다 타임스탬프가 빠릅니다 (순서 역전)",
  warnDuplicate: "다른 줄과 타임스탬프가 중복됩니다",
  validationSummary: "타임스탬프 문제",
  validationTitle: "검증 / 통계",
  validationStatComplete: "완성도",
  validationStatStamped: "찍힘",
  validationStatLines: "줄",
  validationUnstamped: "타임스탬프 미입력",
  validationNoIssues: "모든 줄이 올바르게 입력되었습니다",
  noLines: "「+ 줄 추가」 버튼으로 가사를 입력하세요",
  stampTooltip: "클릭하여 현재 시간을 타임스탬프로 설정",
  linePlaceholder: "가사를 입력하세요...",
  deleteLine: "줄 삭제",
  duplicateLine: "줄 복제",
  mergeLineUp: "위 줄과 병합",
  loopLine: "이 줄 반복재생",
  reorderLine: "드래그하여 순서 변경",
  bulkSelected: "줄 선택됨",
  bulkShift: "이동",
  bulkClearTs: "타임스탬프 지우기",
  bulkDelete: "삭제",
  bulkDeselect: "선택 해제",
  currentTimeLabel: "현재: ",
  songInfo: "곡 정보",
  metaTitle: { label: "제목 (ti)", placeholder: "노래 제목" },
  metaArtist: { label: "아티스트 (ar)", placeholder: "아티스트 이름" },
  metaAlbum: { label: "앨범 (al)", placeholder: "앨범 이름" },
  metaBy: { label: "작성자 (by)", placeholder: "LRC 작성자" },
  metaOffset: "오프셋 ms (offset)",
  metaSaveOptions: "저장 옵션",
  metaSaveOptionsLegend: "LRC 메타데이터 저장 옵션",
  metaWarnOmission: "제목 또는 아티스트를 저장하지 않을 때 경고",
  metaOmissionTitle: "LRC 메타데이터가 저장되지 않습니다",
  metaOmissionMessage: "다음 곡 정보가 저장되지 않습니다: {fields}.",
  metaOffsetShort: "오프셋",
  applyOffset: "적용",
  applyOffsetTooltip: "모든 타임스탬프에 오프셋을 더한 후 오프셋을 0으로 초기화합니다",
  viewAll: "전체보기",
  importSrt: "SRT 가져오기",
  rawEditorTitle: "LRC 전체 편집",
  rawEditorApply: "적용",
  rawEditorCancel: "취소",
  rawEditorStale: "문서가 변경되어 적용할 수 없습니다. 초안은 이 창에 남아 있으니 복사하거나 취소하세요.",
  rawEditorReservedTagConflict: "예약된 LRC 태그 값이 지원되지 않습니다. 해당 태그를 제거하거나 수정한 뒤 다시 적용하세요.",
  previewBtn: "미리보기",
  previewClose: "닫기",
  previewUntitled: "제목 없음",
  previewNoLyrics: "가사가 없습니다",
  previewNoTimestamps: "타임스탬프가 설정된 줄이 없습니다",
  confirmNewTitle: "새 파일 만들기",
  confirmNewMessage: "저장되지 않은 변경 사항이 있습니다. 계속하면 현재 내용이 삭제됩니다.",
  confirmNewOk: "새로 만들기",
  confirmNewCancel: "취소",
  closeUnsavedTitle: "저장되지 않은 변경 사항",
  closeUnsavedMessage: "닫기 전에 변경 사항을 저장하시겠습니까?",
  closeWithoutSaving: "저장하지 않고 닫기",
  srtOnlyDataLossTitle: "SRT 전용 정보 손실",
  srtOnlyDataLossMessage: "LRC 형식은 SRT 자막의 종료 시각, 위치 설정 또는 인라인 서식을 저장할 수 없습니다. 계속하면 보존할 수 없는 SRT 정보가 제거됩니다. 변환 후 실행 취소로 복원할 수 있습니다.",
  srtOnlyDataLossConfirm: "SRT 전용 정보를 제거하고 저장",
  updater: {
    title: "업데이트 알림",
    readyTitle: "업데이트 준비 완료",
    errorTitle: "업데이트 실패",
    newVersion: "새 버전이 있습니다:",
    downloading: "다운로드 중...",
    readyMessage: "설치가 완료되었습니다. 재시작하면 적용됩니다.",
    later: "나중에",
    update: "업데이트",
    restart: "재시작",
    close: "닫기",
    busyHint: "AI 정렬·다운로드 작업이 진행 중이라 지금은 업데이트할 수 없습니다.",
  },
  settingsTitle: "설정",
  settingsTabGeneral: "일반",
  settingsTabShortcuts: "단축키",
  settingsTabPreview: "미리보기",
  settingsTabModels: "AI 모델",
  previewFontScaleLabel: "가사 글꼴 크기",
  previewActiveColorLabel: "활성 줄 색상",
  previewAccentColorLabel: "강조 색상",
  previewGlowLabel: "글로우 효과",
  previewStyleSettingsTooltip: "미리보기 스타일 설정",
  settingsAutoUpdate: "자동 업데이트 확인",
  settingsTimestampNudge: "타임스탬프 조정 단위 (ms)",
  timestampEarlier: "이전으로 이동",
  timestampLater: "이후로 이동",
  settingsAutoUpdateDesc: "앱 시작 시 최신 버전을 자동으로 확인합니다.",
  settingsAutoSave: "자동 저장",
  settingsAutoSaveDesc: "저장 위치가 지정된 파일은 변경 후 잠시 멈추면 자동으로 저장합니다.",
  settingsElrcNotice: "Enhanced LRC 저장 알림",
  settingsElrcNoticeDesc: "글자/단어 동기화가 있어 Enhanced LRC로 저장될 때 알림 팝업을 표시합니다. 끄면 묻지 않고 저장합니다.",
  settingsLyricsFontSize: "가사 글꼴 크기",
  settingsGlyphMarkers: "글자 시간 마커 표시",
  settingsGlyphMarkersDesc: "글자 동기화 파형에 시간 마커를 표시합니다. 가사 아래 완료 점은 항상 표시됩니다.",
  settingsSpellCheck: "맞춤법 검사",
  settingsSpellCheckDesc: "가사 입력창에 브라우저 기본 맞춤법 검사를 사용합니다. 전용 교정기가 아니라 일반 사전 기반 검사이며, 음역/비표준 가사에서는 오탐이 많을 수 있습니다.",
  elrcNotice: {
    title: "Enhanced LRC로 저장",
    message: "글자/단어 동기화가 포함되어 있어 이 파일은 Enhanced LRC(.lrc)로 저장됩니다. 일부 플레이어는 글자 단위 타이밍 태그를 지원하지 않을 수 있습니다.",
    confirm: "확인",
    dontShowAgain: "다시 보지 않기",
  },
  recovery: {
    title: "미저장 작업 복구",
    message: "이전에 저장하지 않은 작업이 남아 있습니다. 복구하시겠습니까?",
    restore: "복구",
    discard: "버리기",
    discardFailed: "복구 사본을 삭제할 수 없습니다. 작업은 복구를 위해 유지되었습니다.",
    lines: "줄",
  },
  toast: {
    saved: "저장되었습니다",
    saveFailed: "저장에 실패했습니다. 저장 위치와 권한을 확인하거나 다른 위치에 다시 저장하세요.",
    saveDurabilityUnconfirmed: "파일 내용은 저장됐지만 디스크 반영 여부를 확인하지 못했습니다. 중요한 작업은 파일을 다시 열어 확인하세요.",
    settingsSaveFailed: "설정을 저장하지 못했습니다. 앱을 다시 시작하면 이전 설정으로 되돌아갈 수 있습니다.",
    conflictPreserved: "저장 중 외부 변경이 감지되었습니다. 앱의 내용은 저장되었으며 기존 파일은 다음 경로에 보존되었습니다:",
    fileChanged: "이 가사 파일이 앱 밖에서 변경되었거나 원본 상태를 확인할 수 없습니다. 변경 내용을 보존하려면 다른 파일로 저장하세요.",
    srtBlankRowsUnsupported: "SRT는 빈 문단이나 문단 끝 줄바꿈을 보존할 수 없습니다. 빈 줄 또는 끝 줄바꿈을 제거하거나 다른 형식으로 저장하세요.",
    vttBlankRowsUnsupported: "VTT는 빈 문단을 보존할 수 없습니다. 빈 줄을 제거하거나 다른 형식으로 저장하세요.",
    vttInvalidSyllableTime: "VTT에서 cue 내부 타이밍을 표현할 수 없습니다. 음절 시각을 cue 시작 뒤, 종료 전의 증가 순서로 조정하세요.",
    srtLossyDocument: "SRT로는 LRC 메타데이터, 미입력 줄, 번역 및 글자별 타이밍을 보존할 수 없습니다. LRC로 내보내거나 SRT 내보내기를 사용하세요.",
    assUnrepresentableContent: "ASS는 중괄호와 \\N, \\n, \\h 문자를 그대로 보존하지 못합니다. 해당 문자를 제거하거나 다른 형식으로 저장하세요.",
    assCueEndUnsupported: "ASS 센티초 정밀도로는 이 자막 cue의 짧은 종료 시각을 보존할 수 없습니다. VTT 또는 SRT로 저장하세요.",
    subtitleTimestampUnsupported: "이 자막 시각은 출력 형식의 정밀도로 안전하게 표현할 수 없습니다. 시각을 줄이거나 다른 형식으로 저장하세요.",
    lrcInlineEscapeNotice: "문자열을 보존하기 위해 앱 전용 LRC 확장이 사용되었습니다. 일부 외부 플레이어는 이스케이프 문자를 표시할 수 있습니다.",
    lrcInlineEscapeConflict: "리터럴 타임스탬프 보존에 필요한 LRC 확장 태그가 기존 태그와 충돌합니다. 해당 태그 이름을 바꾼 뒤 저장하세요.",
    lrcMetadataLineBreak: "LRC 메타데이터에는 줄바꿈을 저장할 수 없습니다. 해당 메타데이터를 수정한 뒤 다시 저장하세요.",
    lrcReservedTagConflict: "알 수 없는 값을 가진 예약 LRC 태그를 안전하게 교체할 수 없습니다. 태그 값을 확인한 뒤 다시 저장하세요.",
    invalidTimestamp: "시간 값이 너무 크거나 유효하지 않아 변경을 적용하지 않았습니다.",
    runtimeFailed: "오류가 발생했습니다. 현재 작업을 저장한 뒤 다시 시도해 주세요.",
    recoveryFailed: "복구 사본을 저장할 수 없습니다. 작업을 파일로 저장해 주세요.",
    openFailed: "파일을 열지 못했습니다",
    recentFilesClearFailed: "최근 파일 접근 권한을 지우지 못했습니다. 최근 파일 목록은 유지했습니다.",
    lyricResourceLimit: "가사 파일이 너무 커서 안전하게 열 수 없습니다. 더 작은 UTF-8 파일을 사용하세요.",
    audioLoadFailed: "오디오를 불러오지 못했습니다",
    audioResourceLimit: "오디오가 앱의 안전한 처리 한도를 넘습니다 (파일 최대 1 GiB, 길이 최대 4시간, 추정 디코드 PCM 최대 1 GiB). 파일을 자르거나 채널·샘플레이트를 낮춰 다시 불러오세요.",
    aiSyncDone: "AI 정렬이 완료되었습니다",
    aiSyncFailed: "AI 정렬에 실패했습니다",
    modelDownloaded: "{name} 다운로드 완료",
    modelDownloadFailed: "{name} 다운로드 실패",
    deviceUnavailable: "기기 감지를 사용할 수 없습니다",
    deviceControlFailed: "미디어 기기를 제어하지 못했습니다. 재생 상태를 갱신합니다.",
    spotifyActionFailed: "Spotify 요청에 실패했습니다. 연결 상태를 확인하고 다시 시도하세요.",
    spotifyCallbackListenerUnavailable: "앱이 Spotify 로그인 콜백을 받을 준비가 되지 않았습니다. 앱을 다시 시작한 뒤 시도하세요.",
    spotifySessionRestoreFailed: "저장된 Spotify 로그인을 확인하지 못했습니다. 시스템 자격 증명 접근 권한을 확인하고 다시 시도하세요.",
    spotifyTokenCleanupFailed: "Spotify 로그아웃 중 저장된 인증 정보를 모두 삭제하지 못했습니다. 앱을 다시 시작하면 로그인이 복구될 수 있습니다.",
  },
  keys: {
    title: "단축키",
    capturing: "원하는 키를 누르세요… (Esc로 취소)",
    reset: "기본값 복원",
    conflict: "이미 「{action}」에 할당된 키입니다",
    reserved: "사용할 수 없는 키입니다",
    fixedShortcutConflict: "← / → 키는 고정 탐색 단축키로 사용 중이므로 지정할 수 없습니다.",
    hint: "변경할 항목을 클릭한 뒤 원하는 키를 누르세요. 같은 키를 두 곳에 줄 수 없습니다. (Ctrl/⌘ 조합·Esc는 예약)",
    skipBack5: "−5초",
    skipBack1: "−1초",
    playPause: "재생 / 일시정지",
    skipFwd1: "+1초",
    skipFwd5: "+5초",
    stop: "정지 및 처음으로",
    stamp: "타임스탬프 찍기 / 다음",
    prevLine: "이전 줄 / 글자",
  },
  settingsCheckNow: "지금 확인",
  settingsChecking: "확인 중...",
  settingsUpToDate: "최신 버전입니다.",
  settingsUiScale: "UI 크기",
  settingsUiScaleReset: "초기화",
  modelCategoryDemucs: "음성 분리",
  modelCategoryCTC: "강제 정렬 (CTC)",
  modelCategoryWav2vec2: "타임스탬프 정렬",
  modelInstall: "설치",
  modelInstalling: "설치 중...",
  modelInstalled: "설치됨",
  modelDelete: "삭제",
  modelCancel: "취소",
  modelStoragePath: "저장 위치",
  modelMb: "MB",
  notificationRegion: "알림",
  dismissNotification: "알림 닫기",
  estimatedSize: "예상 크기",
  setupErrorGeneric: "작업을 완료하지 못했습니다. 네트워크 연결과 저장 위치 권한 및 여유 공간을 확인한 뒤 다시 시도하세요.",
  setupErrorBusy: "AI 환경이 사용 중입니다. 진행 중인 작업이 끝난 뒤 다시 시도하세요.",
  setupErrorRestore: "이전 AI 환경을 자동으로 복구하지 못했습니다. 저장된 환경을 삭제하지 말고 지원을 요청하세요.",
  setupErrorRetained: "AI 패키지 확인에 실패했으며 이전 설치는 유지되었습니다. 다시 시도하세요.",
  modelErrorPrefix: "오류",
  modelDownloadSizeLimit: "모델 다운로드가 설정된 파일 크기 제한을 초과합니다.",
  modelInUse: "AI 작업에서 사용 중인 모델입니다. 작업이 끝난 뒤 다시 삭제하세요.",
  modelRequired: "필수",
  modelOptional: "선택",
  modelRequiredHint: "AI 기능 동작에 필수",
  modelOptionalHint: "설치 시 품질 향상",
  aiUsageTitle: "정렬에 사용",
  aiLanguageLabel: "정렬 언어",
  aiLanguageAuto: "UI 언어 사용",
  aiLanguageEnglish: "영어",
  aiLanguageKorean: "한국어",
  aiLanguageJapanese: "일본어",
  aiUsageSeparation: "보컬 분리 (Demucs)",
  aiUsageSeparationDesc: "정렬 전 보컬을 분리해 정확도를 높입니다 (느려짐)",
  aiUsageVad: "보컬 활동 감지 (VAD)",
  aiUsageVadDesc: "빈 줄을 보컬 재개 지점에 배치하고 무보컬 구간 오정렬을 표시",
  aiUsageNeedModel: "Demucs 모델 미설치 — 설치 후 사용 가능",
  aiUsageNeedSeparation: "보컬 분리를 켜야 사용할 수 있습니다",
  modelChangeDir: "위치 변경",
  modelResetDir: "기본으로",
  modelCopyPath: "복사",
  modelInstalledVariants: "설치됨",
  modelNoneInstalled: "없음",
  aiAutoSync: "AI 자동 싱크",
  aiAutoSyncDescription: "가사 줄을 오디오에 맞춰 자동 정렬합니다. 가사 문자로 언어를 추정하므로 혼합 언어에서는 결과가 달라질 수 있습니다.",
  aiSyncRunning: "분석 중...",
  aiSyncCancel: "취소",
  aiSyncClear: "초안 지우기",
  aiSyncNoModel: "다음 필수 항목이 설치되지 않았습니다:",
  aiSyncModelInventoryError: "AI 모델 상태를 확인하지 못했습니다. 모델 폴더 권한을 확인한 뒤 다시 확인해 주세요.",
  aiSyncRetryModelCheck: "다시 확인",
  aiSyncCheckingModel: "확인 중…",
  aiSyncGlyphWarnTitle: "글자 동기화가 삭제됩니다",
  aiSyncGlyphWarnMsg: "AI 정렬은 줄 단위로 다시 정렬하므로 기존 글자/단어 동기화가 모두 삭제됩니다. 계속할까요?",
  aiSyncGlyphWarnOk: "계속",
  aiSyncNoAudio: "오디오 파일을 먼저 열어주세요",
  aiSyncModeUnsupported: "AI 자동 동기화는 파일 또는 YouTube 모드에서만 사용할 수 있습니다",
  aiSyncDone: "AI 싱크 완료",
  aiSyncError: "AI 싱크 오류",
  aiSyncErrorGeneral: "AI 자동 싱크에 실패했습니다. 다시 시도하거나 AI 모델을 다시 설치해 주세요.",
  aiSyncErrorPackages: "AI 패키지를 불러오지 못했습니다. 설정 > AI 모델에서 다시 설치해 주세요.",
  aiSyncErrorModel: "정렬 모델을 불러오지 못했습니다. 설정 > AI 모델에서 다시 다운로드해 주세요.",
  aiSyncErrorAudio: "선택한 오디오를 처리하지 못했습니다.",
  aiSyncErrorAudioTooShort: "오디오가 너무 짧아 가사를 정렬할 수 없습니다.",
  aiSyncErrorUnsupported: "정렬 모델이 일부 가사 문자를 지원하지 않습니다.",
  aiSyncUnsupportedLine: "줄",
  aiSyncEmptyToken: "정렬할 수 없는 항목",
  aiSyncDetailsTruncated: "추가 항목이 생략되었습니다.",
  aiSyncSkippedRows: "정렬되지 않은 가사 줄",
  aiSyncRemovedSymbols: "정렬에서 음악 기호가 제외된 줄",
  aiSyncWarning: "AI 정렬에서 경고가 발생했습니다. 해당 가사 줄을 확인해 주세요.",
  aiSyncStatusLoadingModel: "모델 로딩 중...",
  aiSyncStatusLoadingAudio: "오디오 로딩 중...",
  aiSyncStatusAnalyzing: "오디오 분석 중...",
  aiSyncStatusAligning: "가사 정렬 중...",
  aiSyncStatusDone: "정렬 완료",
  aiSyncConfidenceHigh: "높음",
  aiSyncConfidenceLow: "낮음",
  aiSyncConfidenceLabel: "신뢰도",
  aiConfidenceRelativeScore: "AI 정렬 상대 점수입니다. 같은 결과 안의 비교값이며 확률이 아닙니다.",
  aiSyncStatusPostprocessing: "결과 처리 중...",
  aiSyncBlankOffset: "빈 줄 오프셋 (초)",
  aiSyncBlankOffsetDesc: "빈 줄의 타임스탬프를 앞 가사 끝 시점에서 얼마나 뒤로 설정할지 지정합니다.",
  settingsVenvTitle: "AI Python 환경",
  settingsVenvReady: "준비됨",
  settingsVenvNoPackages: "패키지 미설치",
  settingsVenvNotCreated: "Python 미설치",
  settingsVenvCreate: "AI 환경 설치 / 업데이트",
  settingsVenvCreating: "다운로드 중...",
  settingsVenvInstallTitle: "패키지 설치 명령 (터미널에서 실행)",
  settingsVenvRefresh: "새로고침",
  settingsVenvChecking: "확인 중...",
  settingsVenvCheckFailed: "Python 환경을 확인하지 못했습니다. 새로고침 후 다시 시도하세요.",
  settingsVenvProgressUnavailable: "진행 상황을 표시할 수 없지만 작업은 계속됩니다.",
  settingsVenvDownloadProgress: "Python 다운로드 진행률 (전체 설치 진행률 아님)",
  settingsVenvInstallBtn: "패키지 자동 설치",
  settingsVenvInstalling: "설치 중...",
  settingsVenvCmdWarning: "설치에 수 분이 소요될 수 있으며 진행 중에는 취소할 수 없습니다. 완료될 때까지 앱을 종료하지 마세요.",
  settingsTabSpotify: "Spotify",
  spotifyClientId: "Client ID",
  spotifyModeToggle: "Spotify 모드",
  spotifyModeActive: "Spotify 플레이어 사용 중",
  spotifyModeLocal: "일반 오디오 파일 모드",
  spotifyConnectFirst: "먼저 Spotify에 연결하세요",
  spotifySetupCreateApp: "Spotify Developer 대시보드에서 앱을 만드세요.",
  spotifySetupRedirect: "앱의 Redirect URI에 http://127.0.0.1:8888/callback 을 추가하세요.",
  spotifySetupSaveId: "Client ID를 아래에 입력하고 저장한 후 Spotify에 연결하세요.",
  spotifyConnectError: "Spotify에 연결하지 못했습니다. Client ID와 Redirect URI를 확인하고 다시 시도하세요.",
  spotifyClientIdNeedsSave: "표시된 Client ID를 사용하려면 먼저 저장하세요.",
  spotifyClientIdPlaceholder: "Spotify Client ID를 입력하세요",
  spotifyClientIdSave: "저장",
  spotifyClientIdSaved: "저장됨",
  spotifyConnect: "Spotify 연결",
  spotifyConnecting: "연결 중...",
  spotifyConnected: "연결됨",
  spotifyOpenInSpotify: "Spotify에서 열기",
  spotifyLogout: "로그아웃",
  spotifyNoClientId: "Client ID가 입력되지 않았습니다",
  spotifyNoClientIdDesc: "Spotify Client ID를 입력한 후 연결하세요.",
  spotifyPremiumRequired: "Spotify Premium 계정이 필요합니다",
  spotifyCurrentlyPlaying: "현재 재생 중인 곡",
  spotifyLoadThisTrack: "이 곡으로 작업하시겠습니까?",
  spotifyLoadYes: "불러오기",
  spotifyLoadNo: "다른 곡 선택",
  spotifySearchTitle: "Spotify에서 곡 선택",
  spotifySearchPlaceholder: "곡, 아티스트 검색...",
  spotifyMyPlaylists: "내 플레이리스트",
  spotifyLoadMore: "더 불러오기",
  spotifySearchFailed: "Spotify 검색에 실패했습니다. 연결을 확인하고 다시 시도하세요.",
  spotifyNoResults: "검색 결과가 없습니다",
  spotifyLoading: "불러오는 중...",
  spotifyPlaylistTrackCount: "트랙 {count}개",
  spotifyServiceModeInfo: "Spotify 모드에서는 파형 시각화, 배속 조절, AI Sync를 사용할 수 없습니다.",
  spotifyBackToFileMode: "파일 모드로 돌아가기",
  spotifyNoTrackTitle: "재생 중인 곡 없음",
  spotifyNoTrackMessage: "Spotify에서 곡을 검색하거나 파일 모드로 돌아가세요.",
  spotifySearchTrack: "곡 검색",
  modeSelect: "모드",
  modeFile: "파일",
  modeYouTube: "YouTube",
  modeComingSoon: "(미설치)",
  modeDevice: "기기 감지",
  deviceSourceApp: "출처",
  deviceWaiting: "재생 중인 항목을 기다리는 중…",
  spotifyLoadCurrent: "재생 중인 곡",
  spotifyNoTrackAlertTitle: "재생 중인 곡 없음",
  spotifyNoTrackAlertMessage: "현재 Spotify에서 재생 중인 곡이 없습니다.\nSpotify 앱에서 곡을 재생한 후 다시 시도하거나, 직접 검색하세요.",
  spotifyNoTrackAlertOk: "확인",
  spotifyPlaylistLoadFailed: "플레이리스트 로드 실패 ({status})",
  spotifyNoPlayableDevices: "재생 가능한 Spotify 기기가 없습니다. Spotify 앱(폰 또는 PC)을 먼저 열어주세요.",
  spotifyPlaybackFailed: "재생 실패: {error}",
  settingsTabYouTube: "YouTube",
  ytdlpTitle: "yt-dlp",
  ytdlpCancel: "취소",
  ytdlpInstalled: "설치됨",
  ytdlpNotInstalled: "미설치",
  ytdlpVersion: "버전",
  ytdlpDownload: "yt-dlp 다운로드",
  ytdlpUpdate: "업데이트",
  ytdlpDownloading: "다운로드 중...",
  ytdlpChecking: "확인 중…",
  ytdlpRefresh: "새로고침",
  ytdlpAudioQuality: "오디오 품질",
  ytdlpQualityBest: "최고 품질 (bestaudio)",
  ytdlpQuality192: "192 kbps",
  ytdlpQuality128: "128 kbps",
  ytdlpCookiesFile: "쿠키 파일 (선택)",
  ytdlpCookiesFileDesc: "로그인이 필요한 영상(연령 제한 등)에 사용할 브라우저 쿠키 파일",
  ytdlpCookiesSelect: "파일 선택",
  ytdlpCookiesClear: "지우기",
  ytdlpCookieFileReselectRequired: "앱을 다시 시작한 뒤에는 쿠키 파일을 다시 선택해야 합니다.",
  ytdlpProxy: "프록시 (선택)",
  ytdlpProxyPlaceholder: "http://host:port",
  ytdlpProxySave: "저장",
  ytdlpProxyAuthUnsupported: "인증 정보가 포함된 프록시는 지원하지 않습니다. 인증 정보를 제거한 주소를 입력하세요.",
  ytdlpInvalidUrl: "올바른 YouTube URL을 입력하세요.",
  timestampInputInvalid: "타임스탬프 형식이 올바르지 않습니다. H:MM:SS.mmm 형식으로 입력하세요.",
  ytdlpInfoText: "YouTube 영상의 오디오를 임시 파일로 불러와 파형 시각화 및 타임스탬프 작업에 사용합니다.",
  youtubeUrlPlaceholder: "YouTube URL 입력...",
  youtubeDisclaimer: "저작권이 있는 콘텐츠의 다운로드는 거주 국가의 법률과 YouTube 약관의 적용을 받습니다. 본인이 권리를 갖거나 허용된 범위(예: 개인적·비상업적 이용) 내에서만 사용하세요. 사용에 대한 책임은 전적으로 사용자에게 있습니다.",
  youtubeLoad: "불러오기",
  youtubeAgree: "동의하고 계속",
  youtubeLoading: "불러오는 중...",
  youtubeCancel: "취소",
  youtubeNotInstalled: "yt-dlp 설치 필요 (설정 → YouTube)",
  youtubeOpenLink: "YouTube 링크",
  youtubeModalTitle: "YouTube 오디오 불러오기",
  youtubeModeLabel: "YouTube 모드",
  youtubeModeRequiresYtdlp: "YouTube 모드를 사용하려면 먼저 yt-dlp를 설치하세요.",
  youtubeModeOn: "YouTube 플레이어 사용 중",
  youtubeModeOff: "일반 오디오 파일 모드",
};

const en: Translations = {
  close: "Close",
  cancelLabel: "Cancel",
  applyLabel: "Apply",
  translationSplitTitle: "Split translation",
  translationSplitHint: "Adjust the translation split to match the lyric split.",
  translationFirstPart: "First line translation",
  translationSecondPart: "Second line translation",
  translationSplitAction: "Split line",
  translationPasteTitle: "Translate pasted lines",
  translationPasteHint: "Enter a translation for each lyric line. Leave a field empty to apply that line without a translation.",
  translationPasteLine: "Line",
  translationPasteApply: "Apply paste",
  audioRequired: "Open an audio file first",
  newFileTitle: "New LRC File",
  newFileBtn: "New",
  openLrc: "Open Lyrics",
  recentFiles: "Recent Files",
  languagePicker: "Choose language",
  clearRecentFiles: "Clear recent files",
  save: "Save",
  saveAs: "Save As",
  saveFormatTitle: "Choose Save Format",
  saveFormatLrcDesc: "Synced lyrics file",
  saveFormatSrtDesc: "Video subtitle file",
  saveFormatVttDesc: "Web video captions (HTML5)",
  saveFormatAssDesc: "Karaoke video subtitle (per-glyph \\k)",
  unsavedChanges: "You have unsaved changes",
  undo: "Undo",
  redo: "Redo",
  historyPanelTitle: "Edit history",
  historyCurrent: "Current",
  historyStart: "Start",
  historyLabels: {
      commitSyllables: "Sync glyphs",
      clearSyllables: "Clear glyph sync",
      stampLine: "Stamp timestamp",
      setLines: "Bulk edit lines",
      addLine: "Add line",
      insertLines: "Insert lines",
      deleteLine: "Delete line",
      duplicateLine: "Duplicate line",
      mergeLine: "Merge line",
      splitLine: "Split line",
      moveLine: "Reorder line",
      scaleTimestamps: "Scale timestamps",
      deleteLines: "Delete lines",
      shiftLines: "Shift timestamps",
      clearTimestamps: "Clear timestamps",
      loadDoc: "Load lyrics",
      applyOffset: "Apply offset",
      shiftTimeRange: "Shift time range",
      replaceAll: "Find & replace ({count})",
      aiSync: "AI auto sync",
      snapBeatGrid: "BPM grid snap",
      editText: "Edit lyrics",
      editMetadata: "Edit metadata",
      convertFormat: "Convert file format",
  },
  helpTitle: "Help",
  helpTabShortcuts: "Shortcuts",
  helpTabAi: "AI Guide",
  helpTabSpotify: "Spotify",
  shortcutsTitle: "Keyboard Shortcuts",
  shortcutNote: "* Shortcuts are disabled while an input is focused.",
  helpGroupPlayback: "Playback",
  helpGroupEdit: "Editing",
  helpGroupMouse: "Mouse",
  helpGroupCharSync: "Character Sync Mode",
  shortcutDescs: {
    s1: "Skip back 5s",
    s2: "Skip back 1s",
    s3: "Play / Pause",
    s4: "Skip forward 1s",
    s5: "Skip forward 5s",
    s6: "Stop & reset to start",
    space: "Stamp current line + move to next",
    backspace: "Move to previous line",
    enter: "Insert a new line below while editing lyrics",
    splitLine: "Split the line in two at the cursor",
    undo: "Undo",
    redo: "Redo",
    find: "Open Find / Replace",
    tsEditKey: "L-Click",
    tsEditDesc: "Edit the timestamp directly (type MM:SS.xx, Enter to confirm · Esc to cancel)",
    tsStampKey: "R-Click",
    tsStampDesc: "Set the timestamp to the current playback time",
    lineClickKey: "Line click",
    lineClickDesc: "Seek playback to the line's timestamp",
    markerClickKey: "Marker click",
    markerClickDesc: "Waveform marker → select that lyric line",
    csStamp: "Stamp the current glyph + advance to the next",
    csMove: "Move to previous / next glyph",
    csDragKey: "Drag glyphs (paint)",
    csDragDesc: "While playing, drag across glyphs to stamp each at the live playback time and advance (playhead doesn't move)",
    csClickKey: "Glyph click",
    csClickDesc: "Select the glyph (make it the active/ready one)",
    csClearKey: "Glyph R-Click",
    csClearDesc: "Clear just that glyph's time",
    csNudgeKey: "Shift + ← / →",
    csNudgeDesc: "Nudge the current glyph's time by ±0.05s",
  },
  menu: {
    file: "File", edit: "Edit", playback: "Playback", mode: "Mode", view: "View", help: "Help",
    settings: "Settings…", saveAsLrc: "Save as LRC…", saveAsSrt: "Save as SRT…", quit: "Quit Lyrical Sync",
    playPause: "Play / Pause", skipBack5: "Back 5s", skipBack1: "Back 1s",
    skipFwd1: "Forward 1s", skipFwd5: "Forward 5s", stop: "Stop",
  },
  drop: {
    overlayHint: "Drop files here to open",
    replaceTitle: "Open file",
    replaceAudio: "Audio is currently open. Replace it with the new audio?",
    replaceLyrics: "Lyrics are currently open. Unsaved changes will be lost. Replace them?",
    replaceBoth: "Audio and lyrics are currently open. Unsaved changes will be lost. Replace them?",
    replaceOk: "Replace",
    replaceCancel: "Cancel",
  },
  charSync: {
    glyphMarkerLane: "Timed glyph markers",
    selectedGlyph: "Selected item",
    selectedTime: "Timestamp",
    currentLine: "Current line",
    displaySpan: "{seconds}s view",
    waveformView: "Waveform view",
    glyphMarkers: "Show glyph markers",
    playhead: "Playback position",
    help: "Controls help",
    more: "More actions",
    waveformPreparing: "Preparing waveform…",
    waveformNoAudio: "Open audio to view the waveform",
    prevWindow: "Previous time window",
    nextWindow: "Next time window",
    viewportFixed: "Following playback · centered",
    repeatLine: "Repeat line",
    repeatOn: "On",
    repeatOff: "Off",
    repeatUnavailable: "Requires local audio and a valid line timestamp",
    followPlayback: "Follow playback",
    markerGroupHint: "Click overlapping markers to cycle through their glyphs",
    waveformHeight: "Waveform height",
    waveformStyle: "Waveform style",
    waveformContinuous: "Continuous",
    waveformBars: "Bars",
    waveformUnavailable: "Waveform unavailable for this playback source",
    timeRuler: "Time ruler",
    modeLine: "Line Sync",
    modeChar: "Character Sync",
    unitLabel: "Unit",
    unitChar: "Char",
    unitWord: "Word",
    hint: "Drag glyphs=paint at playback time · Space=stamp · right-click=clear · Shift+←/→=nudge · waveform=seek",
    stampHint: "Typing",
    clearTimingButton: "Clear timings…",
    clearSelectedGlyph: "Clear selected timing",
    clearTimingTitle: "Clear this line’s timings?",
    clearTimingMessage: "Clear {count} glyph/word timings. Lyrics and the line start time are preserved.",
    clearTimingConfirm: "Clear timings",
    clearTimingDone: "Timings cleared.",
    undoClear: "Undo",
    shortcuts: "Shortcuts",
    previousSelection: "Previous line / glyph",
    shortcutSyncHint: "Configured keys are also used in line sync.",
    fixedShortcuts: "Fixed controls",
    glyphSelection: "Select previous/next glyph",
    nudgeShortcut: "Adjust timing (0.05 s)",
    mouseControls: "Mouse controls",
    paintGesture: "Drag",
    paintAction: "Record playback time on crossed glyphs",
    clearGesture: "Right-click",
    clearAction: "Clear that glyph’s timing",
    seekGesture: "Click/drag waveform",
    seekAction: "Seek playback",
    replayLine: "Play line",
    replayLineRequirement: "A line start time and playable audio are required.",
    replayLineOutOfRange: "The line starts outside the audio duration.",
    clearLine: "Reset line",
    current: "Current",
    empty: "No lyric lines. Enter lyrics in Line Sync mode first.",
    retokenizeTitle: "Reset character sync",
    retokenizeMsg: "This line is character-synced. Editing the text will discard all glyph timings. Continue?",
    retokenizeOk: "Edit & reset",
    retokenizeCancel: "Cancel",
    unitChangeMsg: "This line already has glyph timings. Changing the unit will discard them. Continue?",
    badge: "Character-synced",
    endCell: "Next line (paint here or click)",
    glyphProgress: "Glyphs synced in this line",
    prevLine: "Previous line",
    nextLine: "Next line",
  },
  devicePicker: {
    button: "Playback device",
    title: "Select playback device",
    refresh: "Refresh",
    loading: "Loading devices…",
    empty: "No devices available. Make sure the Spotify app is running.",
    error: "Couldn't load devices. Check your connection and try again.",
    transferFailed: "Couldn't switch playback devices. Please try again.",
    active: "Active",
    close: "Close",
    hint: "Pick a device to play on it.",
  },
  lrclib: {
    button: "Fetch from LRCLIB",
    title: "Search lyrics on LRCLIB",
    fieldTitle: "Title",
    fieldArtist: "Artist",
    fieldAlbum: "Album",
    search: "Search",
    searching: "Searching…",
    noResults: "No results found.",
    error: "Search failed.",
    hint: "Search by title, artist, and album. (Title is weighted highest)",
    syncedOnly: "Synced only",
    plainOnly: "Plain only",
    preview: "Preview",
    confirm: "Use",
    instrumental: "Instrumental",
    noLyrics: "No lyrics",
    synced: "Synced",
    plain: "Plain",
    previewTitle: "Lyrics preview",
    close: "Close",
  },
  lrclibPublish: {
    button: "Publish to LRCLIB",
    title: "Contribute lyrics to LRCLIB",
    duration: "Duration",
    syncedLines: "Synced lines",
    missing: "To publish, you need:",
    needTitle: "Title",
    needArtist: "Artist",
    needDuration: "Audio duration (open an audio file)",
    needSync: "Synced lyrics with timestamps",
    invalidTimestamp: "A lyric row has a timestamp that cannot be represented safely. Correct it before publishing.",
    unsupportedTimestampText: "The lyrics contain literal timestamp-shaped text that external parsers may misread. Edit the text before publishing.",
    unsupportedMultiline: "A timestamped lyric row contains multiple lines and cannot be represented safely in LRCLIB synced lyrics. Split the row before publishing.",
    changed: "Lyrics or audio duration changed after confirmation. Review the latest preview and confirm again.",
    hint: "Publicly contribute the current song info and synced lyrics to LRCLIB. Double-check the title, artist, and duration.",
    warning: "LRCLIB is a public database visible to everyone. Uploading inaccurate or test lyrics affects other users and is hard to undo. Lyrics may also be copyrighted — only contribute content you own or are permitted to share. Have you double-checked the title, artist, and lyrics?",
    confirm: "I've checked — upload",
    publish: "Publish",
    publishing: "Publishing… (computing proof-of-work, a few seconds)",
    cancelNotice: "Cancel stops waiting. A request already sent may still be accepted; check before retrying.",
    success: "Published! Thanks for contributing.",
    failed: "Publish failed",
    close: "Close",
    cancel: "Cancel",
  },
  helpAiSteps: [
    { title: "Install Python Environment", desc: "Go to Settings(⚙) → AI Models tab to download the bundled Python and install packages." },
    { title: "Download Model", desc: "Go to Settings → AI Models tab and download the required model ctc-mms-300m (1.2 GB)." },
    { title: "Run AI Auto Sync", desc: "After entering lyrics, click the 'AI Auto Sync' button at the top of the LRC editor. It detects the lyric language and generates timestamps automatically." },
    { title: "Review & Correct", desc: "Low relative-score badges identify lines scored lower within this alignment; they are not probabilities. Review those lines and correct timestamps manually. You can also stamp in real time with the Space key during playback." },
  ],
  helpSpotifySteps: [
    { title: "Get a Client ID", desc: "Create an app on the Spotify Developer Dashboard (developer.spotify.com) and add http://127.0.0.1:8888/callback as a Redirect URI." },
    { title: "Enter Client ID", desc: "Go to Settings(⚙) → Spotify tab, enter your Client ID and save." },
    { title: "Connect & Select a Track", desc: "Choose Spotify from the header's Mode menu to connect. Load the currently playing track or search for one to use Spotify mode." },
    { title: "Limitations", desc: "Waveform, speed control, and AI Sync are unavailable in Spotify mode. Spotify Premium is required." },
  ],
  helpYoutubeSteps: [
    { title: "Install yt-dlp", desc: "Go to Settings(⚙) → YouTube tab and download yt-dlp. No Python required — it runs as a standalone binary." },
    { title: "Enable YouTube Mode", desc: "Turn on the mode toggle in Settings → YouTube tab, or select YouTube from the mode selector button in the header." },
    { title: "Enter URL & Load Audio", desc: "Click the 'YouTube Link' button below the waveform and enter a URL. The waveform will appear automatically after download." },
    { title: "Timestamp Editing", desc: "All features work the same as file mode: waveform, speed control, and AI Auto Sync are all available." },
  ],
  helpViewGuide: "View full guide →",
  helpTabYouTube: "YouTube",
  settingsViewGuide: "Installation Guide →",
  openAudio: "Open Audio",
  zoom: "Zoom",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  volume: "Volume",
  noAudioShort: "No audio file open",
  audioPlaybackFailureHint: "Couldn't prepare audio for playback. Try opening another file. AI sync analyzes audio separately and may have a different result.",
  tooltipSkipBack5: "[1] −5s",
  tooltipSkipBack1: "[2] −1s",
  tooltipPlayPause: "[3] Play/Pause",
  tooltipSkipFwd1: "[4] +1s",
  tooltipSkipFwd5: "[5] +5s",
  tooltipStop: "[6] Reset",
  tooltipLoop: "Loop",
  tooltipMarkers: "Show lyric markers",
  playerMore: "More (loop · markers)",
  playerSpeed: "Speed",
  tooltipSpeedDown: "Slower",
  tooltipSpeedUp: "Faster",
  tooltipViewWaveform: "Waveform",
  tooltipViewSeekBar: "Seek bar",

  lyricsEditor: "Lyrics Editor",
  addLine: "+ Add Line",
  findReplace: "Find/Replace",
  editorTools: "Tools",
  findPrevious: "Previous match",
  findNext: "Next match",
  findPlaceholder: "Find...",
  replacePlaceholder: "Replace...",
  replaceBtn: "Replace",
  replaceAll: "Replace All",
  caseSensitive: "Case Sensitive",
  noMatches: "No matches",
  timeShift: "Range Offset",
  tsScale: "Timestamp scale",
  tsScaleFactor: "Factor",
  tsScaleHint: "All timestamps × factor (e.g. 1.05 = 5% slower)",
  translationToggle: "Show translation lines",
  settingsTranslationDesc: "Show translation inputs beneath lyrics. LRC translations use an app-specific extension; subtitle exports use multiple lines.",
  translationWarningTitle: "Translation lines aren't standard LRC",
  translationWarningMessage: "LRC translations are saved with an explicit translation extension that other players may not support. SRT/VTT/ASS exports place lyrics and translations on multiple lines; reimported SRT retains the complete subtitle text. Slash-prefixed lines in ordinary LRC files remain literal lyrics. Enable translation inputs?",
  translationWarningOk: "Understood, turn it on",
  translationWarningCancel: "Cancel",
  translationPlaceholder: "Translation (optional)",
  bpmTitle: "BPM Detection + Beat Grid Snap",
  bpmHint: "Estimates the track's tempo (BPM). Automatic detection on a full music mix is prone to half/double-tempo errors — check the value or correct it with tap tempo below before applying.",
  bpmDetecting: "Detecting tempo...",
  bpmDetectFailed: "Couldn't detect a tempo. Try tap tempo instead.",
  bpmDecodeError: "Failed to decode audio.",
  bpmLabel: "BPM",
  bpmOffset: "First beat time",
  bpmTapTempo: "Tap Tempo (click along with the beat)",
  bpmScopeAll: "Apply to all lines",
  bpmScopeSelected: "Apply to selected lines",
  bpmConfidence: "Confidence",
  bpmAppliedAll: "Applied to all lines",
  bpmAppliedCount: "line(s) snapped",
  batchOutputFolder: "Output folder",
  batchOutputFolderEmpty: "Select an output folder",
  batchStatusCancelled: "Cancelled",
  batchSummaryCancelled: "{count} cancelled",
  batchStopping: "Stopping after active saves…",
  bpmManualHint: "Without audio, enter a BPM or use Tap Tempo.",
  batchTitle: "Batch Tool",
  batchHint: "Apply offsets, convert formats or fill tags in selected files and save new files to the output folder. Source files and existing outputs are never overwritten.",
  batchSelectFiles: "Select Files...",
  batchNoFiles: "No files selected",
  batchNoAudioMatch: "No matching audio",
  batchStatusPending: "Pending",
  batchStatusProcessing: "Processing",
  batchStatusDone: "Done",
  batchStatusError: "Error",
  batchOpOffset: "Apply Offset",
  batchOpConvert: "Convert Format",
  batchOpTag: "Fill Tags",
  batchOffsetLabel: "Shift by",
  batchTagHint: "Only fields you enter are overwritten. Applies to LRC files only (SRT has no tag concept), and never touches the audio file's own tags.",
  batchRun: "Run",
  batchRunning: "Processing...",
  batchStop: "Stop",
  batchSummaryDone: "done",
  batchSummaryError: "failed",
  batchErrorAssUnrepresentable: "ASS cannot preserve this text literally.",
  batchErrorVttUnrepresentable: "VTT cannot preserve blank paragraph rows in a cue.",
  batchErrorVttInvalidSyllable: "VTT cannot represent these syllable timestamps within the cue.",
  batchErrorDuplicateOutput: "Duplicate output filename: {name}",
  timeShiftTooltip: "Shift timestamps of a selected line range forward or backward",
  timeShiftFrom: "From",
  timeShiftTo: "To",
  timeShiftDelta: "Shift",
  timeShiftApply: "Apply",
  timeShiftSec: "s",
  warnOutOfOrder: "Timestamp is earlier than the previous line (out of order)",
  warnDuplicate: "Timestamp duplicates another line",
  validationSummary: "timestamp issue(s)",
  validationTitle: "Validation / Stats",
  validationStatComplete: "Complete",
  validationStatStamped: "Stamped",
  validationStatLines: "Lines",
  validationUnstamped: "No timestamp",
  validationNoIssues: "All lines look good",
  noLines: "Press \"+ Add Line\" to start entering lyrics",
  stampTooltip: "Click to set current time as timestamp",
  linePlaceholder: "Enter lyrics...",
  deleteLine: "Delete line",
  duplicateLine: "Duplicate line",
  mergeLineUp: "Merge with line above",
  loopLine: "Loop this line",
  reorderLine: "Drag to reorder",
  bulkSelected: "selected",
  bulkShift: "Shift",
  bulkClearTs: "Clear timestamps",
  bulkDelete: "Delete",
  bulkDeselect: "Deselect",
  currentTimeLabel: "Current: ",
  songInfo: "Song Info",
  metaTitle: { label: "Title (ti)", placeholder: "Song title" },
  metaArtist: { label: "Artist (ar)", placeholder: "Artist name" },
  metaAlbum: { label: "Album (al)", placeholder: "Album name" },
  metaBy: { label: "Author (by)", placeholder: "LRC author" },
  metaOffset: "Offset ms (offset)",
  metaSaveOptions: "Save Options",
  metaSaveOptionsLegend: "LRC metadata save options",
  metaWarnOmission: "Warn before omitting title or artist",
  metaOmissionTitle: "LRC metadata will be omitted",
  metaOmissionMessage: "The following song information will not be written: {fields}.",
  metaOffsetShort: "Offset",
  applyOffset: "Apply",
  applyOffsetTooltip: "Add offset to all timestamps, then reset offset to 0",
  viewAll: "View All",
  importSrt: "Import SRT",
  rawEditorTitle: "Edit Full LRC",
  rawEditorApply: "Apply Changes",
  rawEditorCancel: "Discard",
  rawEditorStale: "The document changed, so this draft cannot be applied. Your draft remains here to copy or discard.",
  rawEditorReservedTagConflict: "A reserved LRC tag has an unsupported value. Remove or correct the tag, then try applying again.",
  previewBtn: "Preview",
  previewClose: "Close",
  previewUntitled: "Untitled",
  previewNoLyrics: "No lyrics added",
  previewNoTimestamps: "No timestamps have been set",
  confirmNewTitle: "New File",
  confirmNewMessage: "You have unsaved changes. Continuing will discard the current content.",
  confirmNewOk: "New File",
  confirmNewCancel: "Cancel",
  closeUnsavedTitle: "Unsaved changes",
  closeUnsavedMessage: "Would you like to save your changes before closing?",
  closeWithoutSaving: "Close without saving",
  srtOnlyDataLossTitle: "SRT-only data will be lost",
  srtOnlyDataLossMessage: "LRC cannot store SRT cue end times, positioning settings, or inline styles. Continuing removes this SRT-only data from the working document. You can restore it with Undo after conversion.",
  srtOnlyDataLossConfirm: "Remove SRT-only data and save",
  updater: {
    title: "Update Available",
    readyTitle: "Update Ready",
    errorTitle: "Update Failed",
    newVersion: "A new version is available:",
    downloading: "Downloading...",
    readyMessage: "Installed. Restart to apply the update.",
    later: "Later",
    update: "Update",
    restart: "Restart",
    close: "Close",
    busyHint: "Update is unavailable while AI alignment or a download is in progress.",
  },
  settingsTitle: "Settings",
  settingsTabGeneral: "General",
  settingsTabShortcuts: "Shortcuts",
  settingsTabPreview: "Preview",
  settingsTabModels: "AI Models",
  previewFontScaleLabel: "Lyrics font size",
  previewActiveColorLabel: "Active line color",
  previewAccentColorLabel: "Accent color",
  previewGlowLabel: "Glow effect",
  previewStyleSettingsTooltip: "Preview style settings",
  settingsAutoUpdate: "Auto-check for updates",
  settingsTimestampNudge: "Timestamp adjustment step (ms)",
  timestampEarlier: "Move earlier",
  timestampLater: "Move later",
  settingsAutoUpdateDesc: "Automatically check for new versions on startup.",
  settingsAutoSave: "Auto-save",
  settingsAutoSaveDesc: "Files with a save location are saved automatically a moment after you stop editing.",
  settingsElrcNotice: "Enhanced LRC save notice",
  settingsElrcNoticeDesc: "Show a notice when word/character sync causes the file to be saved as Enhanced LRC. Turn off to save without asking.",
  settingsLyricsFontSize: "Lyrics font size",
  settingsGlyphMarkers: "Show glyph time markers",
  settingsGlyphMarkersDesc: "Show timing markers on the character sync waveform. Completion dots below lyrics remain visible.",
  settingsSpellCheck: "Spell check",
  settingsSpellCheckDesc: "Use the browser's built-in spell checker on the lyric text field. This is a generic dictionary checker, not a lyrics-aware proofreader, and may flag many false positives on phonetic or non-standard lyrics.",
  elrcNotice: {
    title: "Save as Enhanced LRC",
    message: "This file contains word/character sync, so it will be saved as Enhanced LRC (.lrc). Some players may not support per-glyph timing tags.",
    confirm: "OK",
    dontShowAgain: "Don't show again",
  },
  recovery: {
    title: "Recover unsaved work",
    message: "Unsaved work from a previous session was found. Restore it?",
    restore: "Restore",
    discard: "Discard",
    discardFailed: "Could not remove the recovery copy. It has been kept so you can restore it later.",
    lines: " lines",
  },
  toast: {
    saved: "Saved",
    saveFailed: "Could not save. Check the destination and permissions, or save to another location.",
    saveDurabilityUnconfirmed: "The file contents were saved, but disk durability could not be confirmed. Reopen the file to verify important work.",
    settingsSaveFailed: "Settings could not be saved. They may revert when the app restarts.",
    conflictPreserved: "An external change was detected during saving. The app content was saved, and the previous file was preserved at:",
    fileChanged: "This lyric file changed outside Lyrical Sync, or its original revision is unavailable. Save to a different file to preserve your edits.",
    srtBlankRowsUnsupported: "SRT cannot preserve blank paragraph rows or a terminal line break. Remove them or save in another format.",
    vttBlankRowsUnsupported: "VTT cannot preserve blank paragraph rows. Remove the blank rows or save in another format.",
    vttInvalidSyllableTime: "VTT cannot represent the syllable times within this cue. Adjust them to increase after the cue start and before its end.",
    srtLossyDocument: "SRT cannot preserve LRC metadata, untimed rows, translations, or timed syllables. Export as LRC or use SRT export.",
    assUnrepresentableContent: "ASS cannot preserve braces or \\N, \\n, \\h text literally. Remove those characters or save in another format.",
    assCueEndUnsupported: "ASS centisecond precision cannot preserve this short cue end. Save as VTT or SRT instead.",
    subtitleTimestampUnsupported: "This subtitle timestamp cannot be represented safely at the output format precision. Reduce the timestamp or save in another format.",
    lrcInlineEscapeNotice: "An app-specific LRC extension preserved literal timestamp text. Some external players may display its escape sequences.",
    lrcInlineEscapeConflict: "An existing LRC tag conflicts with the extension needed to preserve literal timestamps. Rename that tag before saving.",
    lrcMetadataLineBreak: "LRC metadata cannot contain line breaks. Edit the metadata value before saving.",
    lrcReservedTagConflict: "A reserved LRC tag has an unknown value and cannot be replaced safely. Review the tag before saving.",
    invalidTimestamp: "The time value is invalid or too large. No changes were applied.",
    runtimeFailed: "An error occurred. Save your current work before trying again.",
    recoveryFailed: "Cannot save a recovery copy. Please save your work to a file.",
    openFailed: "Couldn't open file",
    recentFilesClearFailed: "Could not clear recent file access grants. Recent Files were kept.",
    lyricResourceLimit: "This lyric file is too large to open safely. Use a smaller UTF-8 file.",
    audioLoadFailed: "Couldn't load audio",
    audioResourceLimit: "This audio exceeds the app's safe processing limits (file up to 1 GiB, duration up to 4 hours, estimated decoded PCM up to 1 GiB). Trim it or reduce its channel count or sample rate, then try again.",
    aiSyncDone: "AI alignment complete",
    aiSyncFailed: "AI alignment failed",
    modelDownloaded: "{name} downloaded",
    modelDownloadFailed: "{name} download failed",
    deviceUnavailable: "Device detection is unavailable",
    deviceControlFailed: "Could not control the media device. Playback state will be refreshed.",
    spotifyActionFailed: "The Spotify request failed. Check your connection and try again.",
    spotifyCallbackListenerUnavailable: "Spotify sign-in is unavailable because the app could not register its callback handler. Restart the app and try again.",
    spotifySessionRestoreFailed: "Couldn't check your saved Spotify login. Check system credential access and try again.",
    spotifyTokenCleanupFailed: "Spotify sign-out could not remove all saved credentials. The session may return after restarting the app.",
  },
  keys: {
    title: "Keyboard shortcuts",
    capturing: "Press a key… (Esc to cancel)",
    reset: "Reset to defaults",
    conflict: "Already assigned to “{action}”",
    reserved: "That key can't be used",
    fixedShortcutConflict: "← / → are fixed navigation shortcuts and cannot be assigned.",
    hint: "Click an action, then press a key. The same key can't be used twice. (Ctrl/⌘ combos and Esc are reserved.)",
    skipBack5: "Skip back 5s",
    skipBack1: "Skip back 1s",
    playPause: "Play / Pause",
    skipFwd1: "Skip forward 1s",
    skipFwd5: "Skip forward 5s",
    stop: "Stop & reset",
    stamp: "Stamp / next",
    prevLine: "Previous line / glyph",
  },
  settingsCheckNow: "Check Now",
  settingsChecking: "Checking...",
  settingsUpToDate: "You're up to date.",
  settingsUiScale: "UI Scale",
  settingsUiScaleReset: "Reset",
  modelCategoryDemucs: "Source Separation",
  modelCategoryCTC: "Forced Alignment (CTC)",
  modelCategoryWav2vec2: "Timestamp Alignment",
  modelInstall: "Install",
  modelInstalling: "Installing...",
  modelInstalled: "Installed",
  modelDelete: "Delete",
  modelCancel: "Cancel",
  modelStoragePath: "Storage path",
  modelMb: "MB",
  notificationRegion: "Notifications",
  dismissNotification: "Dismiss notification",
  estimatedSize: "Estimated size",
  setupErrorGeneric: "Could not complete the operation. Check your network connection, storage permissions and available space, then retry.",
  setupErrorBusy: "The AI environment is busy. Retry after the current operation finishes.",
  setupErrorRestore: "The previous AI environment could not be restored automatically. Keep the saved environment and contact support.",
  setupErrorRetained: "AI package validation failed; the previous installation was retained. Try again.",
  modelErrorPrefix: "Error",
  modelDownloadSizeLimit: "The model download exceeds the configured file-size limit.",
  modelInUse: "This model is in use by an AI task. Try deleting it again after the task finishes.",
  modelRequired: "Required",
  modelOptional: "Optional",
  modelRequiredHint: "Required for AI features to work",
  modelOptionalHint: "Improves quality when installed",
  aiUsageTitle: "Use for alignment",
  aiUsageSeparation: "Vocal separation (Demucs)",
  aiUsageSeparationDesc: "Isolate vocals before alignment for better accuracy (slower)",
  aiUsageVad: "Vocal activity detection (VAD)",
  aiUsageVadDesc: "Place blank lines at vocal resume and flag misaligned silent regions",
  aiUsageNeedModel: "Demucs model not installed — install to enable",
  aiUsageNeedSeparation: "Requires vocal separation to be enabled",
  modelChangeDir: "Change location",
  modelResetDir: "Reset to default",
  modelCopyPath: "Copy",
  modelInstalledVariants: "Installed",
  modelNoneInstalled: "None",
  aiAutoSync: "AI Auto Sync",
  aiAutoSyncDescription: "Aligns lyric lines with audio. Language is inferred from the lyrics and mixed-language results may vary.",
  aiLanguageLabel: "Alignment language",
  aiLanguageAuto: "Use UI language",
  aiLanguageEnglish: "English",
  aiLanguageKorean: "Korean",
  aiLanguageJapanese: "Japanese",
  aiSyncRunning: "Analyzing...",
  aiSyncCancel: "Cancel",
  aiSyncClear: "Clear Draft",
  aiSyncNoModel: "Required items not installed:",
  aiSyncModelInventoryError: "Could not verify AI model files. Check the model folder permissions, then retry the check.",
  aiSyncRetryModelCheck: "Retry check",
  aiSyncCheckingModel: "Checking…",
  aiSyncGlyphWarnTitle: "Character sync will be cleared",
  aiSyncGlyphWarnMsg: "AI alignment re-aligns line by line, so all existing character/word sync will be removed. Continue?",
  aiSyncGlyphWarnOk: "Continue",
  aiSyncNoAudio: "Please open an audio file first",
  aiSyncModeUnsupported: "AI auto sync is available only in File and YouTube modes",
  aiSyncDone: "AI Sync complete",
  aiSyncError: "AI Sync error",
  aiSyncErrorGeneral: "AI alignment failed. Try again or reinstall the AI models.",
  aiSyncErrorPackages: "AI packages could not be loaded. Reinstall them in Settings > AI Models.",
  aiSyncErrorModel: "The alignment model could not be loaded. Re-download it in Settings > AI Models.",
  aiSyncErrorAudio: "The selected audio could not be processed.",
  aiSyncErrorAudioTooShort: "The audio is too short to align these lyrics.",
  aiSyncErrorUnsupported: "The alignment model does not support some lyric characters.",
  aiSyncUnsupportedLine: "Line",
  aiSyncEmptyToken: "unalignable text",
  aiSyncDetailsTruncated: "Additional items were omitted.",
  aiSyncSkippedRows: "Lyric lines not aligned",
  aiSyncRemovedSymbols: "Lines with musical symbols omitted from alignment",
  aiSyncWarning: "AI alignment reported a warning. Review the affected lyric rows.",
  aiSyncStatusLoadingModel: "Loading model...",
  aiSyncStatusLoadingAudio: "Loading audio...",
  aiSyncStatusAnalyzing: "Analyzing audio...",
  aiSyncStatusAligning: "Aligning lyrics...",
  aiSyncStatusDone: "Alignment complete",
  aiSyncConfidenceHigh: "High",
  aiSyncConfidenceLow: "Low",
  aiSyncConfidenceLabel: "confidence",
  aiConfidenceRelativeScore: "Relative AI alignment score within this result; not a probability.",
  aiSyncStatusPostprocessing: "Processing results...",
  aiSyncBlankOffset: "Blank line offset (s)",
  aiSyncBlankOffsetDesc: "How many seconds after the previous lyric's end to set blank line timestamps.",
  settingsVenvTitle: "AI Python Environment",
  settingsVenvReady: "Ready",
  settingsVenvNoPackages: "Packages missing",
  settingsVenvNotCreated: "Python not downloaded",
  settingsVenvCreate: "Install / update AI environment",
  settingsVenvCreating: "Downloading...",
  settingsVenvInstallTitle: "Install packages (run in terminal)",
  settingsVenvRefresh: "Refresh",
  settingsVenvChecking: "Checking...",
  settingsVenvCheckFailed: "Could not check the Python environment. Refresh and try again.",
  settingsVenvProgressUnavailable: "Progress details are unavailable, but the operation continues.",
  settingsVenvDownloadProgress: "Python download progress (not overall installation progress)",
  settingsVenvInstallBtn: "Auto-install packages",
  settingsVenvInstalling: "Installing...",
  settingsVenvCmdWarning: "Installation may take several minutes and cannot be cancelled while running. Keep the app open until it finishes.",
  settingsTabSpotify: "Spotify",
  spotifyClientId: "Client ID",
  spotifyModeToggle: "Spotify mode",
  spotifyModeActive: "Spotify player is active",
  spotifyModeLocal: "Local audio file mode",
  spotifyConnectFirst: "Connect to Spotify first",
  spotifySetupCreateApp: "Create an app in the Spotify Developer Dashboard.",
  spotifySetupRedirect: "Add http://127.0.0.1:8888/callback to the app’s Redirect URIs.",
  spotifySetupSaveId: "Enter and save the Client ID below, then connect to Spotify.",
  spotifyConnectError: "Could not connect to Spotify. Check your Client ID and Redirect URI, then try again.",
  spotifyClientIdNeedsSave: "Save the displayed Client ID before connecting.",
  spotifyClientIdPlaceholder: "Enter your Spotify Client ID",
  spotifyClientIdSave: "Save",
  spotifyClientIdSaved: "Saved",
  spotifyConnect: "Connect Spotify",
  spotifyConnecting: "Connecting...",
  spotifyConnected: "Connected",
  spotifyOpenInSpotify: "Open in Spotify",
  spotifyLogout: "Log out",
  spotifyNoClientId: "No Client ID entered",
  spotifyNoClientIdDesc: "Enter your Spotify Client ID to connect.",
  spotifyPremiumRequired: "Spotify Premium account required",
  spotifyCurrentlyPlaying: "Currently playing",
  spotifyLoadThisTrack: "Work on this track?",
  spotifyLoadYes: "Load",
  spotifyLoadNo: "Choose another",
  spotifySearchTitle: "Select a track from Spotify",
  spotifySearchPlaceholder: "Search tracks, artists...",
  spotifyMyPlaylists: "My Playlists",
  spotifyLoadMore: "Load more",
  spotifySearchFailed: "Spotify search failed. Check your connection and try again.",
  spotifyNoResults: "No results found",
  spotifyLoading: "Loading...",
  spotifyPlaylistTrackCount: "Tracks: {count}",
  spotifyServiceModeInfo: "Waveform, speed control, and AI Sync are not available in Spotify mode.",
  spotifyBackToFileMode: "Back to File Mode",
  spotifyNoTrackTitle: "No track playing",
  spotifyNoTrackMessage: "Search for a track on Spotify or go back to file mode.",
  spotifySearchTrack: "Search tracks",
  modeSelect: "Mode",
  modeFile: "File",
  modeYouTube: "YouTube",
  modeComingSoon: "(Not installed)",
  modeDevice: "Device Detection",
  deviceSourceApp: "Source",
  deviceWaiting: "Waiting for playback…",
  spotifyLoadCurrent: "Current track",
  spotifyNoTrackAlertTitle: "No track playing",
  spotifyNoTrackAlertMessage: "No track is currently playing on Spotify.\nPlay a track in the Spotify app and try again, or search directly.",
  spotifyNoTrackAlertOk: "OK",
  spotifyPlaylistLoadFailed: "Failed to load playlists ({status})",
  spotifyNoPlayableDevices: "No playable Spotify device is available. Open Spotify on your phone or computer first.",
  spotifyPlaybackFailed: "Playback failed: {error}",
  settingsTabYouTube: "YouTube",
  ytdlpTitle: "yt-dlp",
  ytdlpCancel: "Cancel",
  ytdlpInstalled: "Installed",
  ytdlpNotInstalled: "Not installed",
  ytdlpVersion: "Version",
  ytdlpDownload: "Download yt-dlp",
  ytdlpUpdate: "Update",
  ytdlpDownloading: "Downloading...",
  ytdlpChecking: "Checking…",
  ytdlpRefresh: "Refresh",
  ytdlpAudioQuality: "Audio quality",
  ytdlpQualityBest: "Best quality (bestaudio)",
  ytdlpQuality192: "192 kbps",
  ytdlpQuality128: "128 kbps",
  ytdlpCookiesFile: "Cookies file (Optional)",
  ytdlpCookiesFileDesc: "Cookies file for age-restricted or login-required content",
  ytdlpCookiesSelect: "Select file",
  ytdlpCookiesClear: "Clear",
  ytdlpCookieFileReselectRequired: "Select the cookies file again. File access permission does not persist after restarting the app.",
  ytdlpProxy: "Proxy (Optional)",
  ytdlpProxyPlaceholder: "http://host:port",
  ytdlpProxySave: "Save",
  ytdlpProxyAuthUnsupported: "Proxies with credentials are not supported. Remove the credentials from the proxy URL.",
  ytdlpInvalidUrl: "Enter a valid YouTube URL.",
  timestampInputInvalid: "Invalid timestamp. Enter it as H:MM:SS.mmm.",
  ytdlpInfoText: "Downloads audio from YouTube videos to a temporary file for waveform visualization and timestamp editing.",
  youtubeUrlPlaceholder: "Enter YouTube URL...",
  youtubeDisclaimer: "Downloading copyrighted content is subject to the laws of your country and YouTube's Terms of Service. Use only content you own or are otherwise permitted to use (e.g. personal, non-commercial use). You are solely responsible for your use.",
  youtubeLoad: "Load",
  youtubeAgree: "Agree & continue",
  youtubeLoading: "Loading...",
  youtubeCancel: "Cancel",
  youtubeNotInstalled: "yt-dlp required (Settings → YouTube)",
  youtubeOpenLink: "YouTube Link",
  youtubeModalTitle: "Load YouTube Audio",
  youtubeModeLabel: "YouTube Mode",
  youtubeModeRequiresYtdlp: "Install yt-dlp first to use YouTube mode.",
  youtubeModeOn: "YouTube player active",
  youtubeModeOff: "Normal audio file mode",
};

const ja: Translations = {
  close: "閉じる",
  cancelLabel: "キャンセル",
  applyLabel: "適用",
  translationSplitTitle: "翻訳を分割",
  translationSplitHint: "歌詞の分割位置に合わせて翻訳も分けてください。",
  translationFirstPart: "前の行の翻訳",
  translationSecondPart: "次の行の翻訳",
  translationSplitAction: "行を分割",
  translationPasteTitle: "貼り付けた行の翻訳",
  translationPasteHint: "各歌詞行の翻訳を入力してください。空欄の場合は翻訳なしで適用します。",
  translationPasteLine: "行",
  translationPasteApply: "貼り付けを適用",
  audioRequired: "先に音声ファイルを開いてください",
  newFileTitle: "新規LRCファイル",
  newFileBtn: "新規作成",
  openLrc: "歌詞を開く",
  recentFiles: "最近使ったファイル",
  languagePicker: "言語を選択",
  clearRecentFiles: "最近使ったファイルをクリア",
  save: "保存",
  saveAs: "名前を付けて保存",
  saveFormatTitle: "保存形式を選択",
  saveFormatLrcDesc: "歌詞同期ファイル",
  saveFormatSrtDesc: "動画字幕ファイル",
  saveFormatVttDesc: "Web動画字幕 (HTML5)",
  saveFormatAssDesc: "カラオケ動画字幕 (文字同期 \\k)",
  unsavedChanges: "未保存の変更があります",
  undo: "元に戻す",
  redo: "やり直す",
  historyPanelTitle: "編集履歴",
  historyCurrent: "現在",
  historyStart: "開始",
  historyLabels: {
      commitSyllables: "文字同期入力",
      clearSyllables: "文字同期解除",
      stampLine: "タイムスタンプ記録",
      setLines: "歌詞行を一括変更",
      addLine: "行を追加",
      insertLines: "行を挿入",
      deleteLine: "行を削除",
      duplicateLine: "行を複製",
      mergeLine: "行を結合",
      splitLine: "行を分割",
      moveLine: "行の並び替え",
      scaleTimestamps: "タイムスタンプのスケール",
      deleteLines: "行を一括削除",
      shiftLines: "タイムスタンプ移動",
      clearTimestamps: "タイムスタンプ削除",
      loadDoc: "歌詞を読み込み",
      applyOffset: "オフセット適用",
      shiftTimeRange: "区間の時間移動",
      replaceAll: "検索と置換 ({count}件)",
      aiSync: "AI自動同期",
      snapBeatGrid: "BPMグリッドスナップ",
      editText: "歌詞編集",
      editMetadata: "メタデータ編集",
      convertFormat: "ファイル形式を変換",
  },
  helpTitle: "ヘルプ",
  helpTabShortcuts: "ショートカット",
  helpTabAi: "AI使い方",
  helpTabSpotify: "Spotify",
  shortcutsTitle: "キーボードショートカット",
  shortcutNote: "* 入力欄にフォーカス中はショートカットが無効になります。",
  helpGroupPlayback: "再生・移動",
  helpGroupEdit: "編集",
  helpGroupMouse: "マウス",
  helpGroupCharSync: "文字同期モード",
  shortcutDescs: {
    s1: "5秒戻る",
    s2: "1秒戻る",
    s3: "再生 / 一時停止",
    s4: "1秒進む",
    s5: "5秒進む",
    s6: "停止して最初へ",
    space: "現在行にタイムスタンプ + 次の行へ移動",
    backspace: "前の行へ移動",
    enter: "歌詞編集中に現在行の下へ新しい行を挿入",
    splitLine: "カーソル位置で行を2つに分割",
    undo: "元に戻す",
    redo: "やり直し",
    find: "検索 / 置換を開く",
    tsEditKey: "左クリック",
    tsEditDesc: "タイムスタンプを直接編集（MM:SS.xx を入力、Enter で確定・Esc で取消）",
    tsStampKey: "右クリック",
    tsStampDesc: "タイムスタンプを現在の再生位置に設定",
    lineClickKey: "行クリック",
    lineClickDesc: "その行のタイムスタンプへ再生位置を移動",
    markerClickKey: "マーカー",
    markerClickDesc: "波形マーカー → その歌詞行を選択",
    csStamp: "現在の文字にタイムスタンプ + 次の文字へ",
    csMove: "前 / 次の文字へ移動",
    csDragKey: "文字ドラッグ（塗り）",
    csDragDesc: "再生中に文字の上をドラッグすると、通過した文字が現在の再生時間で打刻され次の文字が準備される（再生位置は動かない）",
    csClickKey: "文字クリック",
    csClickDesc: "文字を選択（アクティブ/準備状態に）",
    csClearKey: "文字 右クリック",
    csClearDesc: "その文字の時刻のみ消去",
    csNudgeKey: "Shift + ← / →",
    csNudgeDesc: "現在の文字の時刻を ±0.05秒 微調整",
  },
  menu: {
    file: "ファイル", edit: "編集", playback: "再生", mode: "モード", view: "表示", help: "ヘルプ",
    settings: "設定…", saveAsLrc: "LRCで保存…", saveAsSrt: "SRTで保存…", quit: "Lyrical Syncを終了",
    playPause: "再生 / 一時停止", skipBack5: "5秒戻る", skipBack1: "1秒戻る",
    skipFwd1: "1秒進む", skipFwd5: "5秒進む", stop: "停止",
  },
  drop: {
    overlayHint: "ここにファイルをドロップして開く",
    replaceTitle: "ファイルを開く",
    replaceAudio: "編集中のオーディオがあります。新しいオーディオに置き換えますか？",
    replaceLyrics: "編集中の歌詞があります。保存していない変更は失われます。置き換えますか？",
    replaceBoth: "編集中のオーディオ・歌詞があります。保存していない変更は失われます。置き換えますか？",
    replaceOk: "置き換え",
    replaceCancel: "キャンセル",
  },
  charSync: {
    glyphMarkerLane: "時間軸の文字マーカー",
    selectedGlyph: "選択項目",
    selectedTime: "タイムスタンプ",
    currentLine: "現在の行",
    displaySpan: "{seconds}秒の範囲",
    waveformView: "波形表示",
    glyphMarkers: "文字マーカーを表示",
    playhead: "再生位置",
    help: "操作ガイド",
    more: "その他の操作",
    waveformPreparing: "波形を準備中…",
    waveformNoAudio: "オーディオを開くと波形を表示します",
    prevWindow: "前の時間範囲",
    nextWindow: "次の時間範囲",
    viewportFixed: "再生位置を追従 · 中央基準",
    repeatLine: "行リピート",
    repeatOn: "オン",
    repeatOff: "オフ",
    repeatUnavailable: "ローカルオーディオと有効な行開始時刻が必要です",
    followPlayback: "再生位置に追従",
    markerGroupHint: "重なったマーカーをクリックすると次の文字を選択します",
    waveformHeight: "波形の高さ",
    waveformStyle: "波形スタイル",
    waveformContinuous: "連続波形",
    waveformBars: "棒波形",
    waveformUnavailable: "この再生モードでは波形を表示できません",
    timeRuler: "時間目盛り",
    modeLine: "行同期",
    modeChar: "文字同期",
    unitLabel: "単位",
    unitChar: "文字",
    unitWord: "単語",
    hint: "文字ドラッグ=再生時間で塗り打刻 · Space=打刻 · 右クリック=消去 · Shift+←/→=微調整 · 波形=シーク",
    stampHint: "タイピング",
    clearTimingButton: "タイミングを消去…",
    clearSelectedGlyph: "選択したタイミングを消去",
    clearTimingTitle: "現在の行のタイミングを消去しますか？",
    clearTimingMessage: "{count}個の文字・単語タイミングを消去します。歌詞と行の開始時刻は保持されます。",
    clearTimingConfirm: "タイミングを消去",
    clearTimingDone: "タイミングを消去しました。",
    undoClear: "元に戻す",
    shortcuts: "ショートカット",
    previousSelection: "前の行・文字",
    shortcutSyncHint: "設定したキーは行同期でも使用します。",
    fixedShortcuts: "固定操作",
    glyphSelection: "前後の文字を選択",
    nudgeShortcut: "タイミング微調整（0.05秒）",
    mouseControls: "マウス操作",
    paintGesture: "ドラッグ",
    paintAction: "通過した文字に再生時刻を記録",
    clearGesture: "右クリック",
    clearAction: "その文字のタイミングを消去",
    seekGesture: "波形をクリック・ドラッグ",
    seekAction: "再生位置を移動",
    replayLine: "この行を再生",
    replayLineRequirement: "再生には行の開始時刻と再生可能な音声が必要です。",
    replayLineOutOfRange: "行の開始時刻が音声の長さを超えています。",
    clearLine: "この行をリセット",
    current: "現在",
    empty: "歌詞行がありません。先に行同期モードで歌詞を入力してください。",
    retokenizeTitle: "文字同期のリセット",
    retokenizeMsg: "この行は文字単位で同期されています。テキストを編集すると文字タイミングはすべて失われます。続行しますか？",
    retokenizeOk: "編集してリセット",
    retokenizeCancel: "キャンセル",
    unitChangeMsg: "この行には既に文字タイミングがあります。単位を変更するとタイミングは失われます。続行しますか？",
    badge: "文字同期済み",
    endCell: "次の行へ（ここまで塗るかクリック）",
    glyphProgress: "この行の文字同期の進捗",
    prevLine: "前の行",
    nextLine: "次の行",
  },
  devicePicker: {
    button: "再生デバイス",
    title: "再生デバイスを選択",
    refresh: "更新",
    loading: "デバイスを読み込み中…",
    empty: "利用可能なデバイスがありません。Spotifyアプリが起動しているか確認してください。",
    error: "デバイスを読み込めませんでした。接続を確認して再試行してください。",
    transferFailed: "再生デバイスを切り替えられませんでした。再試行してください。",
    active: "再生中",
    close: "閉じる",
    hint: "デバイスを選ぶとそのデバイスで再生します。",
  },
  lrclib: {
    button: "LRCLIBから取得",
    title: "LRCLIBで歌詞を検索",
    fieldTitle: "タイトル",
    fieldArtist: "アーティスト",
    fieldAlbum: "アルバム",
    search: "検索",
    searching: "検索中…",
    noResults: "検索結果がありません。",
    error: "検索に失敗しました。",
    hint: "タイトル・アーティスト・アルバムで検索（タイトル優先）",
    syncedOnly: "同期歌詞のみ",
    plainOnly: "通常歌詞のみ",
    preview: "プレビュー",
    confirm: "確定",
    instrumental: "インスト",
    noLyrics: "歌詞なし",
    synced: "同期",
    plain: "歌詞",
    previewTitle: "歌詞プレビュー",
    close: "閉じる",
  },
  lrclibPublish: {
    button: "LRCLIBに公開",
    title: "LRCLIBに歌詞を貢献",
    duration: "長さ",
    syncedLines: "同期行",
    missing: "公開するには以下が必要です：",
    needTitle: "タイトル",
    needArtist: "アーティスト",
    needDuration: "音声の長さ（音声を開いてください）",
    needSync: "タイムスタンプ付きの同期歌詞",
    invalidTimestamp: "安全に表現できないタイムスタンプがあります。修正してから公開してください。",
    unsupportedTimestampText: "歌詞に外部パーサーが誤読する可能性のあるタイムスタンプ形式の文字があります。テキストを修正してから公開してください。",
    unsupportedMultiline: "1つのタイムスタンプ行に複数行があり、LRCLIBの同期形式で安全に表現できません。行を分割してから公開してください。",
    changed: "確認後に歌詞または音声の長さが変更されました。最新のプレビューを確認して、もう一度確認してください。",
    hint: "現在の曲情報・同期歌詞をLRCLIBに公開貢献します。タイトル・アーティスト・長さを確認してください。",
    warning: "LRCLIBは誰でも閲覧できる公開データベースです。不正確またはテスト用の歌詞を投稿すると他のユーザーに影響し、取り消しが困難です。また歌詞は著作権の対象となる場合があるため、ご自身が権利を有するか許可された場合のみ投稿してください。タイトル・アーティスト・歌詞を再確認しましたか？",
    confirm: "確認のうえ公開",
    publish: "公開",
    publishing: "公開中…（証明計算、数秒かかります）",
    cancelNotice: "キャンセルすると待機を中止します。送信済みのリクエストは処理される場合があるため、再試行前に確認してください。",
    success: "公開しました！ご貢献ありがとうございます。",
    failed: "公開に失敗しました",
    close: "閉じる",
    cancel: "キャンセル",
  },
  helpAiSteps: [
    { title: "Python環境のインストール", desc: "設定(⚙) → AIモデルタブで内蔵Pythonをダウンロードし、パッケージをインストールします。" },
    { title: "モデルのダウンロード", desc: "設定 → AIモデルタブで必須モデル ctc-mms-300m（1.2 GB）をダウンロードします。" },
    { title: "AI自動シンク実行", desc: "歌詞を入力後、LRCエディタ上部の「AI自動シンク」ボタンをクリックします。歌詞の言語を自動判定してタイムスタンプを生成します。" },
    { title: "結果の確認と修正", desc: "低い相対スコアのバッジは、この整列結果の中で相対的に低い行を示し、確率ではありません。該当行を確認して手動で修正してください。再生中にSpaceキーでリアルタイムスタンプも可能です。" },
  ],
  helpSpotifySteps: [
    { title: "Client IDの準備", desc: "Spotify Developer Dashboard（developer.spotify.com）でアプリを作成し、Redirect URIに http://127.0.0.1:8888/callback を追加します。" },
    { title: "Client IDの入力", desc: "設定(⚙) → SpotifyタブでClient IDを入力して保存します。" },
    { title: "接続と曲の選択", desc: "ヘッダーのモードメニューからSpotifyを選んで接続します。再生中の曲を読み込むか検索で選択するとSpotifyモードで利用できます。" },
    { title: "制限事項", desc: "Spotifyモードでは波形表示・速度調整・AI Syncは利用できません。Spotify Premiumが必要です。" },
  ],
  helpYoutubeSteps: [
    { title: "yt-dlp のインストール", desc: "設定(⚙) → YouTubeタブで yt-dlp をダウンロードします。Python 不要のスタンドアロンバイナリです。" },
    { title: "YouTubeモードの有効化", desc: "設定 → YouTubeタブのモードトグルをオンにするか、ヘッダーのモード選択ボタンから YouTube を選択します。" },
    { title: "URLの入力と読み込み", desc: "波形エリア下部の「YouTubeリンク」ボタンをクリックしてURLを入力します。ダウンロード完了後、波形が自動表示されます。" },
    { title: "タイムスタンプ編集", desc: "ファイルモードと同様に、波形表示・速度調整・AI自動シンクがすべて利用できます。" },
  ],
  helpViewGuide: "詳細ガイドを見る →",
  helpTabYouTube: "YouTube",
  settingsViewGuide: "インストールガイド →",
  openAudio: "音声を開く",
  zoom: "ズーム",
  zoomIn: "拡大",
  zoomOut: "縮小",
  volume: "音量",
  noAudioShort: "開いている音声ファイルなし",
  audioPlaybackFailureHint: "再生用の音声を準備できませんでした。別のファイルを開いてください。AI同期は別途解析するため、結果が異なる場合があります。",
  tooltipSkipBack5: "[1] −5秒",
  tooltipSkipBack1: "[2] −1秒",
  tooltipPlayPause: "[3] 再生/一時停止",
  tooltipSkipFwd1: "[4] +1秒",
  tooltipSkipFwd5: "[5] +5秒",
  tooltipStop: "[6] 最初へ",
  tooltipLoop: "リピート",
  tooltipMarkers: "歌詞マーカー表示",
  playerMore: "その他（リピート・マーカー）",
  playerSpeed: "再生速度",
  tooltipSpeedDown: "遅くする",
  tooltipSpeedUp: "速くする",
  tooltipViewWaveform: "波形",
  tooltipViewSeekBar: "シーク",
  lyricsEditor: "歌詞編集",
  addLine: "+ 行を追加",
  findReplace: "検索/置換",
  editorTools: "ツール",
  findPrevious: "前の一致",
  findNext: "次の一致",
  findPlaceholder: "検索...",
  replacePlaceholder: "置換...",
  replaceBtn: "置換",
  replaceAll: "すべて置換",
  caseSensitive: "大文字・小文字を区別",
  noMatches: "一致なし",
  timeShift: "区間オフセット",
  tsScale: "タイムスタンプ倍率",
  tsScaleFactor: "倍率",
  tsScaleHint: "全タイムスタンプ × 倍率（例: 1.05 = 5%遅く）",
  translationToggle: "翻訳行を表示",
  settingsTranslationDesc: "歌詞の下に翻訳入力欄を表示します。LRC翻訳はアプリ独自の拡張形式、字幕では複数行で出力します。",
  translationWarningTitle: "翻訳行は標準LRC形式ではありません",
  translationWarningMessage: "翻訳を含むLRCは翻訳用拡張形式で保存されるため、他のプレイヤーで非対応の場合があります。SRT/VTT/ASSでは原文と翻訳を複数行で出力し、再読込したSRTは字幕全体のテキストを保持します。通常のLRCで/から始まる行は原文のまま読み込みます。翻訳入力を有効にしますか？",
  translationWarningOk: "理解しました、オンにする",
  translationWarningCancel: "キャンセル",
  translationPlaceholder: "翻訳（任意）",
  bpmTitle: "BPM検出 + ビートグリッドスナップ",
  bpmHint: "音源からテンポ(BPM)を推定します。楽曲全体への自動検出は倍テンポ・半テンポの誤りが起きやすいので、値を確認するか下のタップテンポで補正してから適用してください。",
  bpmDetecting: "テンポを検出中...",
  bpmDetectFailed: "テンポを検出できませんでした。タップテンポで入力してください。",
  bpmDecodeError: "音声のデコードに失敗しました。",
  bpmLabel: "BPM",
  bpmOffset: "最初のビート時刻",
  bpmTapTempo: "タップテンポ（拍に合わせてクリック）",
  bpmScopeAll: "全ての行に適用",
  bpmScopeSelected: "選択した行に適用",
  bpmConfidence: "信頼度",
  bpmAppliedAll: "全ての行に適用しました",
  bpmAppliedCount: "行に適用しました",
  batchOutputFolder: "出力フォルダー",
  batchOutputFolderEmpty: "出力フォルダーを選択してください",
  batchStatusCancelled: "キャンセル済み",
  batchSummaryCancelled: "{count}件キャンセル",
  batchStopping: "保存中のファイルの完了後に停止します…",
  bpmManualHint: "音声なしではBPMを入力するかタップテンポを使用してください。",
  batchTitle: "一括処理",
  batchHint: "選択したファイルにオフセット・形式変換・タグを適用し、出力フォルダーに新規保存します。原本や既存の出力ファイルは上書きしません。",
  batchSelectFiles: "ファイルを選択...",
  batchNoFiles: "選択されたファイルはありません",
  batchNoAudioMatch: "一致する音声なし",
  batchStatusPending: "待機中",
  batchStatusProcessing: "処理中",
  batchStatusDone: "完了",
  batchStatusError: "エラー",
  batchOpOffset: "オフセット適用",
  batchOpConvert: "フォーマット変換",
  batchOpTag: "タグ入力",
  batchOffsetLabel: "移動する時間",
  batchTagHint: "入力した項目のみ上書きします。LRCファイルのみ対象(SRTにはタグの概念がないため対象外)で、音声ファイル自体のタグは変更しません。",
  batchRun: "実行",
  batchRunning: "処理中...",
  batchStop: "停止",
  batchSummaryDone: "件完了",
  batchSummaryError: "件失敗",
  batchErrorAssUnrepresentable: "ASSではこのテキストをそのまま保持できません。",
  batchErrorVttUnrepresentable: "VTTでは空の段落行をキューに保持できません。",
  batchErrorVttInvalidSyllable: "VTTではこれらの音節タイムスタンプをキュー内で表現できません。",
  batchErrorDuplicateOutput: "重複した出力ファイル名: {name}",
  timeShiftTooltip: "選択した行範囲のタイムスタンプを前後に一括移動します",
  timeShiftFrom: "開始",
  timeShiftTo: "終了",
  timeShiftDelta: "移動量",
  timeShiftApply: "適用",
  timeShiftSec: "秒",
  warnOutOfOrder: "前の行よりタイムスタンプが早いです（順序逆転）",
  warnDuplicate: "他の行とタイムスタンプが重複しています",
  validationSummary: "タイムスタンプの問題",
  validationTitle: "検証 / 統計",
  validationStatComplete: "完成度",
  validationStatStamped: "記録済み",
  validationStatLines: "行",
  validationUnstamped: "タイムスタンプ未入力",
  validationNoIssues: "すべての行が正しく入力されています",
  noLines: "「+ 行を追加」ボタンで歌詞を入力してください",
  stampTooltip: "クリックして現在時刻をタイムスタンプに設定",
  linePlaceholder: "歌詞を入力してください...",
  deleteLine: "行を削除",
  duplicateLine: "行を複製",
  mergeLineUp: "上の行と結合",
  loopLine: "この行をリピート",
  reorderLine: "ドラッグで並べ替え",
  bulkSelected: "行を選択中",
  bulkShift: "移動",
  bulkClearTs: "タイムスタンプ消去",
  bulkDelete: "削除",
  bulkDeselect: "選択解除",
  currentTimeLabel: "現在: ",
  songInfo: "曲情報",
  metaTitle: { label: "タイトル (ti)", placeholder: "曲のタイトル" },
  metaArtist: { label: "アーティスト (ar)", placeholder: "アーティスト名" },
  metaAlbum: { label: "アルバム (al)", placeholder: "アルバム名" },
  metaBy: { label: "作成者 (by)", placeholder: "LRC作成者" },
  metaOffset: "オフセット ms (offset)",
  metaSaveOptions: "保存オプション",
  metaSaveOptionsLegend: "LRCメタデータの保存オプション",
  metaWarnOmission: "タイトルまたはアーティストを保存しない場合に警告",
  metaOmissionTitle: "LRCメタデータが保存されません",
  metaOmissionMessage: "次の曲情報は保存されません: {fields}。",
  metaOffsetShort: "オフセット",
  applyOffset: "適用",
  applyOffsetTooltip: "全タイムスタンプにオフセットを加算し、オフセットを0にリセットします",
  viewAll: "全体表示",
  importSrt: "SRT読み込み",
  rawEditorTitle: "LRC全体を編集",
  rawEditorApply: "適用",
  rawEditorCancel: "キャンセル",
  rawEditorStale: "編集中にドキュメントが変更されたため、この下書きは適用できません。下書きはここに残っているので、コピーするか破棄してください。",
  rawEditorReservedTagConflict: "予約済みLRCタグに未対応の値があります。タグを削除または修正してから、もう一度適用してください。",
  previewBtn: "プレビュー",
  previewClose: "閉じる",
  previewUntitled: "タイトルなし",
  previewNoLyrics: "歌詞がありません",
  previewNoTimestamps: "タイムスタンプが設定されていません",
  confirmNewTitle: "新規ファイル",
  confirmNewMessage: "保存されていない変更があります。続行すると現在の内容が削除されます。",
  confirmNewOk: "新規作成",
  confirmNewCancel: "キャンセル",
  closeUnsavedTitle: "未保存の変更",
  closeUnsavedMessage: "閉じる前に変更を保存しますか？",
  closeWithoutSaving: "保存せずに閉じる",
  srtOnlyDataLossTitle: "SRT固有情報が失われます",
  srtOnlyDataLossMessage: "LRC形式ではSRT字幕の終了時刻、位置設定、インライン書式を保存できません。続行すると作業中の文書から保存できないSRT情報が削除されます。変換後に取り消して復元できます。",
  srtOnlyDataLossConfirm: "SRT固有情報を削除して保存",
  updater: {
    title: "アップデート通知",
    readyTitle: "アップデート準備完了",
    errorTitle: "アップデート失敗",
    newVersion: "新しいバージョンがあります:",
    downloading: "ダウンロード中...",
    readyMessage: "インストールが完了しました。再起動すると適用されます。",
    later: "あとで",
    update: "アップデート",
    restart: "再起動",
    close: "閉じる",
    busyHint: "AI整列またはダウンロードの実行中はアップデートできません。",
  },
  settingsTitle: "設定",
  settingsTabGeneral: "一般",
  settingsTabShortcuts: "ショートカット",
  settingsTabPreview: "プレビュー",
  settingsTabModels: "AIモデル",
  previewFontScaleLabel: "歌詞フォントサイズ",
  previewActiveColorLabel: "アクティブ行の色",
  previewAccentColorLabel: "アクセントカラー",
  previewGlowLabel: "グロー効果",
  previewStyleSettingsTooltip: "プレビュースタイル設定",
  settingsAutoUpdate: "自動更新確認",
  settingsTimestampNudge: "タイムスタンプの調整単位 (ms)",
  timestampEarlier: "前に移動",
  timestampLater: "後に移動",
  settingsAutoUpdateDesc: "アプリ起動時に最新バージョンを自動で確認します。",
  settingsAutoSave: "自動保存",
  settingsAutoSaveDesc: "保存先が指定されたファイルは、編集を止めると少し後に自動保存されます。",
  settingsElrcNotice: "Enhanced LRC 保存通知",
  settingsElrcNoticeDesc: "文字/単語同期があり Enhanced LRC として保存される際に通知ポップアップを表示します。オフにすると確認せず保存します。",
  settingsLyricsFontSize: "歌詞のフォントサイズ",
  settingsGlyphMarkers: "文字タイムマーカーを表示",
  settingsGlyphMarkersDesc: "文字同期の波形にタイミングマーカーを表示します。歌詞の下の完了点は常に表示されます。",
  settingsSpellCheck: "スペルチェック",
  settingsSpellCheckDesc: "歌詞入力欄でブラウザ標準のスペルチェックを使用します。専用の校正機能ではなく一般的な辞書ベースのチェックのため、音訳や非標準的な歌詞では誤検出が多くなることがあります。",
  elrcNotice: {
    title: "Enhanced LRC で保存",
    message: "文字/単語同期が含まれているため、このファイルは Enhanced LRC（.lrc）として保存されます。一部のプレーヤーは文字単位のタイミングタグに対応していない場合があります。",
    confirm: "OK",
    dontShowAgain: "今後表示しない",
  },
  recovery: {
    title: "未保存の作業を復元",
    message: "前回保存されていない作業が残っています。復元しますか？",
    restore: "復元",
    discard: "破棄",
    discardFailed: "復元データを削除できませんでした。後で復元できるよう保持しています。",
    lines: "行",
  },
  toast: {
    saved: "保存しました",
    saveFailed: "保存できませんでした。保存先とアクセス権を確認するか、別の場所に保存してください。",
    saveDurabilityUnconfirmed: "ファイル内容は保存されましたが、ディスクへの反映を確認できませんでした。重要な作業はファイルを開き直して確認してください。",
    settingsSaveFailed: "設定を保存できませんでした。アプリを再起動すると以前の設定に戻る場合があります。",
    conflictPreserved: "保存中に外部の変更を検出しました。アプリの内容は保存され、以前のファイルは次の場所に保存されました：",
    fileChanged: "この歌詞ファイルはアプリ外で変更されたか、元の状態を確認できません。編集内容を保護するには別のファイルに保存してください。",
    srtBlankRowsUnsupported: "SRTでは空の段落や段落末尾の改行を保持できません。空行または末尾の改行を削除するか、別の形式で保存してください。",
    vttBlankRowsUnsupported: "VTTでは空の段落を保持できません。空行を削除するか、別の形式で保存してください。",
    vttInvalidSyllableTime: "VTTではcue内の音節時刻を表現できません。cue開始後から終了前までの昇順に調整してください。",
    srtLossyDocument: "SRTではLRCのメタデータ、未タイム行、翻訳、文字ごとのタイミングを保持できません。LRCとして書き出すか、SRT書き出しを使用してください。",
    assUnrepresentableContent: "ASSでは中括弧や\\N、\\n、\\hを文字どおりに保持できません。該当文字を削除するか、別の形式で保存してください。",
    assCueEndUnsupported: "ASSのセンチ秒精度ではこの短いcue終了時刻を保持できません。VTTまたはSRTで保存してください。",
    subtitleTimestampUnsupported: "この字幕時刻は出力形式の精度では安全に表現できません。時刻を小さくするか、別の形式で保存してください。",
    lrcInlineEscapeNotice: "文字列を保持するためにアプリ固有のLRC拡張を使用しました。一部の外部プレーヤーではエスケープ文字が表示される場合があります。",
    lrcInlineEscapeConflict: "リテラルのタイムスタンプを保持する拡張と既存のLRCタグが衝突しています。タグ名を変更してから保存してください。",
    lrcMetadataLineBreak: "LRCメタデータには改行を保存できません。メタデータを修正してから保存してください。",
    lrcReservedTagConflict: "値が不明な予約済みLRCタグを安全に置き換えられません。タグを確認してから保存してください。",
    invalidTimestamp: "時刻が無効か大きすぎるため、変更を適用しませんでした。",
    runtimeFailed: "エラーが発生しました。作業を保存してから再試行してください。",
    recoveryFailed: "復元用コピーを保存できません。作業をファイルに保存してください。",
    openFailed: "ファイルを開けませんでした",
    recentFilesClearFailed: "最近使ったファイルのアクセス権を削除できませんでした。履歴は保持されています。",
    lyricResourceLimit: "この歌詞ファイルは安全に開くには大きすぎます。より小さいUTF-8ファイルを使用してください。",
    audioLoadFailed: "オーディオを読み込めませんでした",
    audioResourceLimit: "このオーディオはアプリの安全な処理上限（ファイル最大1 GiB、長さ最大4時間、推定デコードPCM最大1 GiB）を超えています。短くするかチャンネル数・サンプルレートを下げて再試行してください。",
    aiSyncDone: "AI 整列が完了しました",
    aiSyncFailed: "AI 整列に失敗しました",
    modelDownloaded: "{name} のダウンロード完了",
    modelDownloadFailed: "{name} のダウンロード失敗",
    deviceUnavailable: "デバイス検出を利用できません",
    deviceControlFailed: "メディアデバイスを操作できませんでした。再生状態を再確認します。",
    spotifyActionFailed: "Spotify リクエストに失敗しました。接続を確認して再試行してください。",
    spotifyCallbackListenerUnavailable: "アプリが Spotify ログインのコールバックを受け取れる状態ではありません。アプリを再起動してから再試行してください。",
    spotifySessionRestoreFailed: "保存済みの Spotify ログインを確認できませんでした。システムの認証情報へのアクセスを確認して再試行してください。",
    spotifyTokenCleanupFailed: "Spotify からのログアウト時に保存済みの認証情報をすべて削除できませんでした。アプリの再起動後にログイン状態が戻る場合があります。",
  },
  keys: {
    title: "ショートカット",
    capturing: "キーを押してください…（Escで取消）",
    reset: "デフォルトに戻す",
    conflict: "すでに「{action}」に割り当て済みです",
    reserved: "使用できないキーです",
    fixedShortcutConflict: "← / → は固定の移動ショートカットのため割り当てできません。",
    hint: "項目をクリックしてキーを押します。同じキーを2か所には設定できません。（Ctrl/⌘ 組合せ・Escは予約）",
    skipBack5: "5秒戻る",
    skipBack1: "1秒戻る",
    playPause: "再生 / 一時停止",
    skipFwd1: "1秒進む",
    skipFwd5: "5秒進む",
    stop: "停止して最初へ",
    stamp: "タイムスタンプ / 次へ",
    prevLine: "前の行 / 文字",
  },
  settingsCheckNow: "今すぐ確認",
  settingsChecking: "確認中...",
  settingsUpToDate: "最新バージョンです。",
  settingsUiScale: "UIサイズ",
  settingsUiScaleReset: "リセット",
  modelCategoryDemucs: "音源分離",
  modelCategoryCTC: "強制アライメント (CTC)",
  modelCategoryWav2vec2: "タイムスタンプ整列",
  modelInstall: "インストール",
  modelInstalling: "インストール中...",
  modelInstalled: "インストール済み",
  modelDelete: "削除",
  modelCancel: "キャンセル",
  modelStoragePath: "保存場所",
  modelMb: "MB",
  notificationRegion: "通知",
  dismissNotification: "通知を閉じる",
  estimatedSize: "推定サイズ",
  setupErrorGeneric: "操作を完了できませんでした。ネットワーク接続、保存先の権限と空き容量を確認して再試行してください。",
  setupErrorBusy: "AI環境は使用中です。処理が終わってから再試行してください。",
  setupErrorRestore: "以前のAI環境を自動復元できませんでした。保存された環境を削除せず、サポートにお問い合わせください。",
  setupErrorRetained: "AIパッケージの検証に失敗しました。以前のインストールは保持されています。再試行してください。",
  modelErrorPrefix: "エラー",
  modelDownloadSizeLimit: "モデルのダウンロードが設定されたファイルサイズ上限を超えています。",
  modelInUse: "AI処理で使用中のモデルです。処理が終わってから再度削除してください。",
  modelRequired: "必須",
  modelOptional: "任意",
  modelRequiredHint: "AI機能の動作に必要",
  modelOptionalHint: "インストールすると品質が向上",
  aiUsageTitle: "整列に使用",
  aiUsageSeparation: "ボーカル分離 (Demucs)",
  aiUsageSeparationDesc: "整列前にボーカルを分離して精度を向上（遅くなります）",
  aiUsageVad: "ボーカル活動検出 (VAD)",
  aiUsageVadDesc: "空行をボーカル再開地点に配置し、無ボーカル区間の誤整列を表示",
  aiUsageNeedModel: "Demucs モデル未インストール — インストールで有効化",
  aiUsageNeedSeparation: "ボーカル分離を有効にする必要があります",
  modelChangeDir: "場所を変更",
  modelResetDir: "デフォルトに戻す",
  modelCopyPath: "コピー",
  modelInstalledVariants: "インストール済み",
  modelNoneInstalled: "なし",
  aiAutoSync: "AI自動シンク",
  aiAutoSyncDescription: "歌詞の行を音声に合わせて自動整列します。文字から言語を推定するため、複数言語では結果が異なる場合があります。",
  aiLanguageLabel: "アライメント言語",
  aiLanguageAuto: "UI言語を使う",
  aiLanguageEnglish: "英語",
  aiLanguageKorean: "韓国語",
  aiLanguageJapanese: "日本語",
  aiSyncRunning: "解析中...",
  aiSyncCancel: "キャンセル",
  aiSyncClear: "下書きを消去",
  aiSyncNoModel: "以下の必須項目がインストールされていません:",
  aiSyncModelInventoryError: "AI モデルを確認できませんでした。モデルフォルダーのアクセス権を確認してから、もう一度確認してください。",
  aiSyncRetryModelCheck: "再確認",
  aiSyncCheckingModel: "確認中…",
  aiSyncGlyphWarnTitle: "文字同期が削除されます",
  aiSyncGlyphWarnMsg: "AI 整列は行単位で再整列するため、既存の文字/単語同期がすべて削除されます。続行しますか？",
  aiSyncGlyphWarnOk: "続行",
  aiSyncNoAudio: "先に音声ファイルを開いてください",
  aiSyncModeUnsupported: "AI自動同期はファイルモードまたはYouTubeモードでのみ使用できます",
  aiSyncDone: "AI同期完了",
  aiSyncError: "AI同期エラー",
  aiSyncErrorGeneral: "AI同期に失敗しました。再試行するか、AIモデルを再インストールしてください。",
  aiSyncErrorPackages: "AIパッケージを読み込めませんでした。設定 > AIモデルから再インストールしてください。",
  aiSyncErrorModel: "アライメントモデルを読み込めませんでした。設定 > AIモデルから再ダウンロードしてください。",
  aiSyncErrorAudio: "選択した音声を処理できませんでした。",
  aiSyncErrorAudioTooShort: "音声が短すぎるため歌詞を整列できません。",
  aiSyncErrorUnsupported: "アライメントモデルが一部の歌詞文字に対応していません。",
  aiSyncUnsupportedLine: "行",
  aiSyncEmptyToken: "整列できない項目",
  aiSyncDetailsTruncated: "他の項目は省略されました。",
  aiSyncSkippedRows: "整列されなかった歌詞行",
  aiSyncRemovedSymbols: "音楽記号を除いて整列した行",
  aiSyncWarning: "AI同期で警告が発生しました。該当する歌詞行を確認してください。",
  aiSyncStatusLoadingModel: "モデル読み込み中...",
  aiSyncStatusLoadingAudio: "音声読み込み中...",
  aiSyncStatusAnalyzing: "音声解析中...",
  aiSyncStatusAligning: "歌詞アライメント中...",
  aiSyncStatusDone: "アライメント完了",
  aiSyncConfidenceHigh: "高",
  aiSyncConfidenceLow: "低",
  aiSyncConfidenceLabel: "信頼度",
  aiConfidenceRelativeScore: "AI整列の相対スコアです。同じ結果内の比較値であり、確率ではありません。",
  aiSyncStatusPostprocessing: "結果処理中...",
  aiSyncBlankOffset: "空白行オフセット（秒）",
  aiSyncBlankOffsetDesc: "空白行のタイムスタンプを前の歌詞の終了時点から何秒後に設定するかを指定します。",
  settingsVenvTitle: "AI Python環境",
  settingsVenvReady: "準備完了",
  settingsVenvNoPackages: "パッケージ未インストール",
  settingsVenvNotCreated: "Python未ダウンロード",
  settingsVenvCreate: "AI環境をインストール / 更新",
  settingsVenvCreating: "ダウンロード中...",
  settingsVenvInstallTitle: "パッケージインストールコマンド（ターミナルで実行）",
  settingsVenvRefresh: "更新",
  settingsVenvChecking: "確認中...",
  settingsVenvCheckFailed: "Python環境を確認できませんでした。更新して再試行してください。",
  settingsVenvProgressUnavailable: "進行状況を表示できませんが、処理は続行されます。",
  settingsVenvDownloadProgress: "Pythonのダウンロード進捗（インストール全体の進捗ではありません）",
  settingsVenvInstallBtn: "パッケージ自動インストール",
  settingsVenvInstalling: "インストール中...",
  settingsVenvCmdWarning: "インストールには数分かかる場合があり、実行中はキャンセルできません。完了するまでアプリを終了しないでください。",
  settingsTabSpotify: "Spotify",
  spotifyClientId: "クライアントID",
  spotifyModeToggle: "Spotifyモード",
  spotifyModeActive: "Spotifyプレーヤーを使用中",
  spotifyModeLocal: "ローカル音声ファイルモード",
  spotifyConnectFirst: "先にSpotifyに接続してください",
  spotifySetupCreateApp: "Spotify Developerダッシュボードでアプリを作成します。",
  spotifySetupRedirect: "アプリのRedirect URIに http://127.0.0.1:8888/callback を追加します。",
  spotifySetupSaveId: "以下にClient IDを入力して保存し、Spotifyに接続します。",
  spotifyConnectError: "Spotifyに接続できませんでした。Client IDとRedirect URIを確認して再試行してください。",
  spotifyClientIdNeedsSave: "接続する前に、表示されているClient IDを保存してください。",
  spotifyClientIdPlaceholder: "Spotify クライアントIDを入力",
  spotifyClientIdSave: "保存",
  spotifyClientIdSaved: "保存済み",
  spotifyConnect: "Spotify に接続",
  spotifyConnecting: "接続中...",
  spotifyConnected: "接続済み",
  spotifyOpenInSpotify: "Spotifyで開く",
  spotifyLogout: "ログアウト",
  spotifyNoClientId: "クライアントIDが未入力です",
  spotifyNoClientIdDesc: "SpotifyクライアントIDを入力して接続してください。",
  spotifyPremiumRequired: "Spotify Premiumアカウントが必要です",
  spotifyCurrentlyPlaying: "再生中の曲",
  spotifyLoadThisTrack: "この曲で作業しますか？",
  spotifyLoadYes: "読み込む",
  spotifyLoadNo: "別の曲を選択",
  spotifySearchTitle: "Spotifyから曲を選択",
  spotifySearchPlaceholder: "曲名、アーティストを検索...",
  spotifyMyPlaylists: "マイプレイリスト",
  spotifyLoadMore: "さらに読み込む",
  spotifySearchFailed: "Spotify の検索に失敗しました。接続を確認して再試行してください。",
  spotifyNoResults: "検索結果がありません",
  spotifyLoading: "読み込み中...",
  spotifyPlaylistTrackCount: "トラック数: {count}",
  spotifyServiceModeInfo: "Spotifyモードでは波形表示・速度調整・AI Syncは利用できません。",
  spotifyBackToFileMode: "ファイルモードに戻る",
  spotifyNoTrackTitle: "再生中の曲なし",
  spotifyNoTrackMessage: "Spotifyで曲を検索するか、ファイルモードに戻ってください。",
  spotifySearchTrack: "曲を検索",
  modeSelect: "モード",
  modeFile: "ファイル",
  modeYouTube: "YouTube",
  modeComingSoon: "(未インストール)",
  modeDevice: "デバイス検出",
  deviceSourceApp: "出典",
  deviceWaiting: "再生中の項目を待っています…",
  spotifyLoadCurrent: "再生中の曲",
  spotifyNoTrackAlertTitle: "再生中の曲なし",
  spotifyNoTrackAlertMessage: "現在Spotifyで再生中の曲がありません。\nSpotifyアプリで曲を再生してから再試行するか、直接検索してください。",
  spotifyNoTrackAlertOk: "OK",
  spotifyPlaylistLoadFailed: "プレイリストの読み込みに失敗しました（{status}）",
  spotifyNoPlayableDevices: "再生可能なSpotifyデバイスがありません。先にスマートフォンまたはPCでSpotifyを開いてください。",
  spotifyPlaybackFailed: "再生に失敗しました: {error}",
  settingsTabYouTube: "YouTube",
  ytdlpTitle: "yt-dlp",
  ytdlpCancel: "キャンセル",
  ytdlpInstalled: "インストール済み",
  ytdlpNotInstalled: "未インストール",
  ytdlpVersion: "バージョン",
  ytdlpDownload: "yt-dlpをダウンロード",
  ytdlpUpdate: "アップデート",
  ytdlpDownloading: "ダウンロード中...",
  ytdlpChecking: "確認中…",
  ytdlpRefresh: "更新",
  ytdlpAudioQuality: "音声品質",
  ytdlpQualityBest: "最高品質 (bestaudio)",
  ytdlpQuality192: "192 kbps",
  ytdlpQuality128: "128 kbps",
  ytdlpCookiesFile: "クッキーファイル (オプション)",
  ytdlpCookiesFileDesc: "年齢制限やログインが必要な動画に使用するブラウザのクッキーファイル",
  ytdlpCookiesSelect: "ファイルを選択",
  ytdlpCookiesClear: "クリア",
  ytdlpCookieFileReselectRequired: "アプリの再起動後は、クッキーファイルをもう一度選択してください。ファイルへのアクセス許可は再起動後に引き継がれません。",
  ytdlpProxy: "プロキシ (オプション)",
  ytdlpProxyPlaceholder: "http://host:port",
  ytdlpProxySave: "保存",
  ytdlpProxyAuthUnsupported: "認証情報を含むプロキシには対応していません。URLから認証情報を削除してください。",
  ytdlpInvalidUrl: "有効なYouTube URLを入力してください。",
  timestampInputInvalid: "タイムスタンプ形式が正しくありません。H:MM:SS.mmm形式で入力してください。",
  ytdlpInfoText: "YouTube動画の音声を一時ファイルとして読み込み、波形表示とタイムスタンプ編集に使用します。",
  youtubeUrlPlaceholder: "YouTube URLを入力...",
  youtubeDisclaimer: "著作権で保護されたコンテンツのダウンロードは、お住まいの国の法律および YouTube の利用規約の対象となります。ご自身が権利を有するか、許可された範囲（個人的・非商用利用など）でのみ使用してください。使用に関する責任はすべて利用者にあります。",
  youtubeLoad: "読み込む",
  youtubeAgree: "同意して続行",
  youtubeLoading: "読み込み中...",
  youtubeCancel: "キャンセル",
  youtubeNotInstalled: "yt-dlpが必要です（設定 → YouTube）",
  youtubeOpenLink: "YouTubeリンク",
  youtubeModalTitle: "YouTubeオーディオを読み込む",
  youtubeModeLabel: "YouTubeモード",
  youtubeModeRequiresYtdlp: "YouTubeモードを使うには、先にyt-dlpをインストールしてください。",
  youtubeModeOn: "YouTubeプレイヤー使用中",
  youtubeModeOff: "通常のオーディオファイルモード",
};

export const translations: Record<Lang, Translations> = { ko, en, ja };
