# Lyrical Sync

`.lrc`(LRC) 가사 파일을 만들고, 동기화하고, 편집하는 데스크톱 앱

[English](README.md) | [日本語](README.ja.md)

![Lyrical Sync 한국어 인터페이스](img/main_ko.png)

![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows-blue)
![버전](https://img.shields.io/badge/version-0.7.2-green)
![Tauri](https://img.shields.io/badge/Tauri-v2-24C8D8)
![React](https://img.shields.io/badge/React-19-61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6)

---

## 기능

### 편집 & 동기화
- **파형 & 탐색 바** — 오디오 파형의 가사 마커를 클릭해 줄을 선택하거나 드래그해 시간을 조정합니다. 파형과 탐색 바를 전환할 수 있습니다.
- **줄별 시간 조정** — 시간 표시 양옆의 `−` / `+`로 해당 줄을 조정합니다. 조정 단위는 설정에서 1~1,000ms로 지정하며 기본값은 10ms입니다.
- **실시간 타임스탬프** — `Space`로 활성 줄에 현재 재생 위치를 찍고 다음 줄로 자동 이동합니다. 재생·스탬프 키는 **모두 재설정 가능**합니다.
- **글자/단어 단위 동기화(Enhanced LRC)** — 글자마다 시간을 입력하는 전용 모드: 글자 위를 드래그하면 **현재 재생 위치**로 "칠하듯" 찍히며, 줌 가능한 파형 스크럽 레인·글자별 시간 마커·키보드 미세조정·미리보기 가라오케 채움을 지원합니다. A2 `<mm:ss.xx>` 태그 또는 일반 LRC로 저장됩니다.
- **줄 도구** — 줄 복제, 위 줄과 병합, 분할(`Shift+Enter`, 커서 위치), **드래그로 순서 변경** — 모두 실행취소 가능.
- **다중선택 & 일괄작업** — `Shift`/`Ctrl`+클릭으로 범위·개별 선택 후 일괄 삭제·시프트·타임스탬프 제거.
- **타임스탬프 도구** — 일괄 **오프셋**, **구간 시프트**, **스케일**(템포/버전 불일치를 위해 전체 타임스탬프를 배율로 늘이기·줄이기).
- **검증 & 통계** — 완성도 표시 + 이슈 목록(미입력·중복·순서 오류 타임스탬프); 이슈를 클릭하면 해당 줄로 점프.
- **미리보기** — 전체화면 가라오케 미리보기. 자동 스크롤 하이라이트, 줄 클릭 탐색, 인라인 타임스탬프 편집, 글자별 가라오케 채움.
- **곡 메타데이터** — 제목·아티스트·앨범·작성자·오프셋 및 알 수 없는 LRC 태그 편집(보존). 오디오를 열면 파일 태그(ID3 / Vorbis / MP4)에서 **빈 필드를 자동으로 채웁니다**.
- **곡 정보 저장 옵션** — 곡 정보 패널에서 제목·아티스트·앨범·작성자의 LRC 저장 여부를 개별 선택합니다. 제목이나 아티스트가 입력됐지만 저장 대상에서 빠진 경우 수동 저장 시 경고하며, 경고를 다시 표시하지 않도록 설정할 수 있습니다.
- **자동 복구** — 작업 중인 내용을 스냅샷으로 보관해, 예기치 않게 종료돼도(저장 경로가 없어도) 재시작 시 복구를 제안합니다.

### AI 자동 동기화
- **자동 정렬** — [ctc-forced-aligner](https://github.com/MahmoudAshraf97/ctc-forced-aligner)와 MMS-300M 모델로 가사 줄을 오디오에 정렬합니다(**1130개 언어**, 한국어·영어·일본어 포함).
- **보컬 분리** — 정렬 전 [Demucs](https://github.com/facebookresearch/demucs)로 보컬을 분리해 정확도를 높일 수 있습니다(선택).
- **보컬 활동 감지(VAD)** — 간주 뒤 보컬이 다시 시작하는 지점에 문단 구분선 타임스탬프를 정밀 배치하고, 무보컬 구간에 잘못 찍힌 줄의 신뢰도를 낮춰 오정렬을 쉽게 찾게 합니다.
- **신뢰도 표시** — 정렬된 각 줄을 신뢰도에 따라 색으로 구분해 불확실한 결과를 한눈에 확인.
- **사용 항목 선택** — 보컬 분리·VAD 사용 여부를 정렬마다 토글.
- **내장 Python 런타임** — 앱이 자체 Python 환경을 다운로드·관리하므로 시스템 Python이 필요 없습니다.

### Spotify & YouTube
- **Spotify 모드** — 계정을 연결(PKCE OAuth)해 재생을 제어하고 현재 재생 중인 곡에 맞춰 가사를 동기화합니다. 재생 기기 선택과 "Spotify에서 열기" 링크 제공. 리프레시 토큰은 OS 키체인에 저장됩니다.
- **YouTube 모드** — yt-dlp(앱이 다운로드·관리)로 YouTube URL에서 오디오를 바로 불러옵니다.

### 가져오기 / 내보내기
- **열기** — LRC, SRT 파일(드래그앤드롭 지원).
- **내보내기** — LRC(일반 또는 Enhanced LRC), SRT, **WebVTT**, **ASS**(가라오케).
- **LRCLIB** — 공개 데이터베이스 [LRCLIB](https://lrclib.net/)에서 가사를 가져오고, 동기화 가사를 기여할 수 있습니다.

### 일반
- **다국어 UI** — 한국어, 영어, 일본어.
- **단축키 커스터마이즈** — 재생·스탬프 키를 충돌 감지와 함께 재설정(설정 → 단축키).
- **토스트 알림** — 저장·오류·AI 완료·다운로드 등을 명확히 피드백.
- **표시 옵션** — UI 스케일(70%~130%)과 가사 글꼴 크기 조절.
- **자동 저장 & 업데이트 확인** — 지정된 경로의 변경을 자동 저장하고, 새 릴리즈가 있으면 알립니다.
- **지원 오디오 포맷** — MP3, FLAC, WAV, OGG, Opus, M4A/AAC, AIFF/AIF.
  - macOS(WKWebView): 모든 포맷 기본 지원.
  - Windows(WebView2): AIFF/AIF는 Rust 백엔드가 자동으로 WAV로 트랜스코딩.

오디오 입력은 원본 파일 최대 1 GiB, 최대 4시간이며, 디코딩된 PCM에도 1 GiB 제한이 적용됩니다. 샘플레이트와 채널 수에 따라 원본 파일이 1 GiB보다 작아도 제한에 걸릴 수 있습니다.

사용 가이드: [AI 설치](etc/AI_Installation_guide.ko.md) · [Spotify 연결](etc/Spotify_Connection_guide.ko.md) · [YouTube 사용](etc/YouTube_guide.ko.md)

---

## 설치

### macOS

Lyrical Sync는 **Apple Silicon Mac만 지원**하며 Intel Mac은 지원하지 않습니다. AI 정렬과 보컬 분리에는 **macOS 14 이상**이 필요합니다. 가사 편집기와 AI 기능은 시스템 요구 사항이 다르므로, AI 기능이 지원되지 않는 환경에서도 편집기 요구 사항을 별도로 확인하세요.

[Releases](../../releases) 페이지에서 최신 `.dmg` 설치 파일을 받아 Lyrical Sync를 응용 프로그램 폴더로 드래그합니다. 공식 릴리스는 서명 및 공증을 거치는 것을 목표로 합니다. macOS가 공식 다운로드를 거부하면 시스템 보안 설정을 변경하기 전에 릴리스 안내를 확인하고 표시된 정확한 경고를 보고해 주세요.

### Windows

[Releases](../../releases)에서 아키텍처에 맞는 설치 파일을 선택합니다. **x64**는 `.msi` 또는 `_x64-setup.exe`, **ARM64**는 `_arm64-setup.exe`(NSIS)를 사용합니다. ARM64 AI 도구는 CPU에서 네이티브로 실행됩니다.

업데이트는 설치된 앱의 아키텍처를 유지합니다. Windows ARM에서 실행하는 x64 앱도 x64 업데이트를 받습니다. 아키텍처를 전환하려면 해당 설치 파일로 명시적으로 재설치합니다. ARM64 Python과 yt-dlp 캐시는 기존 x64 캐시와 분리됩니다.

> **SmartScreen 경고**
>
> Windows Defender SmartScreen이 "알 수 없는 게시자" 경고를 표시하면 **추가 정보** → **실행**을 클릭하세요.

### 릴리스 출처 확인

**Immutable**로 표시된 릴리스는 GitHub CLI로 릴리스와 다운로드한 설치 파일을 확인할 수 있습니다. 태그와 파일 경로는 해당 릴리스에 맞게 바꾸세요.

```bash
gh release verify <release-tag> --repo AHRI2nd/Lyrical-Sync
gh release verify-asset <release-tag> <다운로드한-파일> --repo AHRI2nd/Lyrical-Sync
```

이 검증은 파일이 발행된 릴리스와 일치하는지 확인합니다. 이전 릴리스에는 릴리스 증명이 없을 수 있습니다.

GitHub 빌드 출처 증명이 제공되는 릴리스는 GitHub CLI를 설치하고 설치 파일을 내려받은 뒤, 릴리스 커밋과 워크플로를 지정해 확인할 수 있습니다.

```bash
gh attestation verify <다운로드한-파일> \
  --repo AHRI2nd/Lyrical-Sync \
  --signer-workflow AHRI2nd/Lyrical-Sync/.github/workflows/release.yml \
  --source-digest <릴리스-커밋의-전체-SHA>
```

기대하는 커밋은 릴리스 태그에서 확인한 다음, GitHub에서 해당 커밋의 소스 코드를 검토하세요. 출처 증명은 파일과 저장소·커밋·워크플로의 연결을 보여주며, 그 자체로 소스 코드나 의존성의 안전성을 보증하지 않습니다.

---

## 단축키

기본 바인딩 — 모두 **설정 → 단축키**에서 재설정할 수 있습니다.

| 키 | 동작 |
|----|------|
| `1` | -5초 스킵 |
| `2` | -1초 스킵 |
| `3` | 재생 / 일시정지 |
| `4` | +1초 스킵 |
| `5` | +5초 스킵 |
| `6` | 정지 후 0:00으로 |
| `Space` | 현재 줄 찍기 + 다음 줄로 |
| `Backspace` | 이전 줄로 |
| `Enter` | 아래에 새 줄 삽입(편집 중) |
| `Shift+Enter` | 커서 위치에서 줄 분할 |
| `Ctrl/⌘ + Z` / `Shift+Z` | 실행취소 / 다시실행 |
| `Ctrl/⌘ + F` | 찾기 & 바꾸기 |

> 입력창에 포커스가 있는 동안에는 단축키가 비활성화됩니다.

## 0.6.3 이하에서 업데이트할 때 유의 사항

특히 0.6.3 이하에서 업데이트한다면 열려 있는 가사 작업을 먼저 저장하고 평소처럼 백업도 유지하세요. 이전 버전 앱의 업데이터에는 새 미저장 작업 보호 기능이 소급 적용되지 않습니다.

내장 AI 런타임은 지원 플랫폼 모두에서 Python 3.13.17을 사용합니다. 기존 AI 환경은 **설정 → AI 모델**에서 업데이트해야 할 수 있습니다. 새 환경은 검증을 마친 뒤 기존 환경을 교체하며, 설치에 실패하면 기존 파일을 유지합니다. AI 모델 다운로드는 런타임 업데이트와 별도로 진행됩니다.

Windows에서는 업데이트할 때 설치된 앱의 아키텍처를 유지하세요. x64와 ARM64를 전환하려면 해당 아키텍처 설치 파일로 다시 설치해야 하며, 두 아키텍처의 Python 및 yt-dlp 캐시는 서로 분리되어 있습니다.

## 기술 스택

| 역할 | 기술 | 버전 |
|------|------|------|
| 데스크톱 프레임워크 | Tauri | 2.12.2 (CLI 2.11.4) |
| 프론트엔드 | React + TypeScript | 19.2.7, 5.8.3 |
| 스타일링 | Tailwind CSS + @tailwindcss/vite | 4.3.2 |
| 상태 관리 | Zustand | 5.0.14 |
| 파형 | Wavesurfer.js | 7.12.10 |
| AI 런타임 | 내장 Python | CPython 3.13.17 (빌드 20261021) |
| AI 정렬 | ctc-forced-aligner + MMS-300M | `1.0.2`; ONNX revision `77d85f9` + SHA-256 |
| 보컬 분리 | Demucs + htdemucs 체크포인트 | Demucs `4.0.1`; 체크포인트 SHA-256 `8726e21a993978c7ba086d3872e7608d7d5bfca646ca4aca459ffda844faa8b4` |
| 오디오 태그 / 트랜스코딩 | lofty + Symphonia (Rust) | 0.22.4, 0.5.5 |
| 파일 I/O / 다이얼로그 | Tauri fs / dialog 플러그인 | 2.5.1, 2.7.1 |
| YouTube 다운로더 | yt-dlp | 실행 시점 GitHub 최신 릴리즈 |
| macOS 미디어 어댑터 | mediaremote-adapter | 벤더링 커밋 `3ac3d4bdf862c7b5399b4fba4df5689f5c38609a` |

배지는 이 브랜치의 앱 버전을 표시합니다. JavaScript/Rust 버전은 각 잠금 파일 기준입니다. AI 직접 의존성은 `src-tauri/requirements-ai.txt`, 플랫폼별 해시 고정 패키지 목록은 `src-tauri/requirements-lock/`, Python·정렬기·ONNX 모델의 URL과 SHA-256은 `src-tauri/ai-manifest.json`에 기록합니다. 설치는 보안 검사 후 임시 환경에서 진행하고 검증을 통과하면 교체합니다. yt-dlp는 최신 릴리스의 공개 체크섬을 검증합니다.

---

## 시작하기 (개발)

### 사전 요구사항

- [Node.js](https://nodejs.org/) 22.22.2+, 24.15.0+ 또는 26+ (고정된 개발·테스트 의존성 요구사항)
- [Rust](https://www.rust-lang.org/tools/install) (stable)
- Tauri CLI 의존성 — [Tauri 사전 요구사항](https://v2.tauri.app/start/prerequisites/) 참고

```bash
npm install
npm run tauri dev   # 개발
npm run tauri build # 배포 빌드
npx tsc --noEmit    # 타입 체크
npm test            # 프론트엔드 단위 테스트
```

빌드 결과물은 `src-tauri/target/release/bundle/`에 생성됩니다.


### Windows 아키텍처별 빌드

```sh
npm ci
npm run build:windows-arm64
npm run build:windows-x64
```

먼저 해당 Rust 타깃과 MSVC C++ 빌드 도구를 설치합니다. ARM64 빌드에는 암호화 의존성용 LLVM/clang도 PATH에 필요합니다. ARM64는 NSIS를, x64는 NSIS와 MSI를 사용합니다. 결과물은 `src-tauri/target/` 아래 타깃별 경로에 생성됩니다. ARM64 AI wheel의 출처와 재빌드 방법은 `src-tauri/resources/windows-arm64-ai/README.md`에, ARM 전용 패키지 버전은 `src-tauri/requirements-ai-windows-arm64.txt`에 있습니다.
