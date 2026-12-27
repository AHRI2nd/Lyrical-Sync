# Lyrical Sync

`.lrc`（LRC）歌詞ファイルを作成・同期・編集するデスクトップアプリ

[English](README.md) | [한국어](README.ko.md)

![Lyrical Sync 日本語インターフェース](img/main_ja.png)

![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows-blue)
![バージョン](https://img.shields.io/badge/version-0.7.2-green)
![Tauri](https://img.shields.io/badge/Tauri-v2-24C8D8)
![React](https://img.shields.io/badge/React-19-61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6)

---

## 機能

### 編集 & 同期
- **波形 & シークバー** — 歌詞マーカーをクリックして行を選択し、ドラッグして時刻を調整できます。波形とシークバーを切り替えられます。
- **行ごとの時刻調整** — 時刻の左右にある `−` / `+` で調整します。設定で1〜1,000msを指定でき、既定値は10msです。
- **リアルタイム記録** — `Space` でアクティブな行に現在の再生位置を記録し、自動的に次の行へ進みます。再生・記録キーは**すべて再設定可能**です。
- **文字/単語単位の同期（Enhanced LRC）** — 文字ごとに時刻を入力する専用モード：文字の上をドラッグすると**現在の再生位置**で「塗る」ように記録され、ズーム可能な波形スクラブレーン・文字ごとのタイムマーカー・キーボード微調整・プレビューのカラオケ塗りに対応します。A2 `<mm:ss.xx>` タグまたは通常 LRC で保存します。
- **行ツール** — 行の複製、上の行と結合、分割（`Shift+Enter`、カーソル位置）、**ドラッグで並べ替え** — すべて取り消し可能。
- **複数選択 & 一括操作** — `Shift`/`Ctrl`+クリックで範囲・個別選択し、一括で削除・シフト・タイムスタンプ消去。
- **タイムスタンプツール** — 一括**オフセット**、**区間シフト**、**倍率**（テンポ/バージョンの不一致に合わせて全タイムスタンプを伸縮）。
- **検証 & 統計** — 完成度の表示＋問題リスト（未入力・重複・順序エラーのタイムスタンプ）。問題をクリックするとその行へジャンプ。
- **プレビュー** — 全画面カラオケプレビュー。自動スクロールのハイライト、行クリックでシーク、インラインのタイムスタンプ編集、文字単位のカラオケ塗り。
- **曲メタデータ** — タイトル・アーティスト・アルバム・作成者・オフセットおよび未知の LRC タグを編集（保持）。音声を開くと、ファイルのタグ（ID3 / Vorbis / MP4）から**空の項目を自動入力**します。
- **曲情報の保存設定** — タイトル・アーティスト・アルバム・作成者をLRCに保存するか個別に選択できます。入力済みのタイトルまたはアーティストを除外して手動保存すると警告が表示され、次回以降は非表示にもできます。
- **自動復元** — 作業中の内容をスナップショットとして保持し、予期せず終了しても（保存先がなくても）再起動時に復元を提案します。

### AI 自動同期
- **自動整列** — [ctc-forced-aligner](https://github.com/MahmoudAshraf97/ctc-forced-aligner) と MMS-300M モデルで歌詞行を音声に整列します（**1130 言語**、日本語・英語・韓国語を含む）。
- **ボーカル分離** — 整列前に [Demucs](https://github.com/facebookresearch/demucs) でボーカルを分離し精度を高められます（任意）。
- **ボーカル活動検出（VAD）** — 間奏のあとボーカルが再開する地点に段落区切りのタイムスタンプを精密配置し、無ボーカル区間に誤って置かれた行の信頼度を下げて誤整列を見つけやすくします。
- **信頼度表示** — 整列した各行を信頼度に応じて色分けし、不確実な結果が一目で分かります。
- **使用項目の選択** — ボーカル分離・VAD の使用可否を整列ごとに切り替え。
- **内蔵 Python ランタイム** — アプリが独自の Python 環境をダウンロード・管理するため、システムの Python は不要です。

### Spotify & YouTube
- **Spotify モード** — アカウントを接続（PKCE OAuth）して再生を制御し、現在再生中の曲に合わせて歌詞を同期します。再生デバイス選択と「Spotify で開く」リンクを提供。リフレッシュトークンは OS のキーチェーンに保存されます。
- **YouTube モード** — yt-dlp（アプリがダウンロード・管理）で YouTube の URL から音声を直接読み込みます。

### 読み込み / 書き出し
- **開く** — LRC、SRT ファイル（ドラッグ＆ドロップ対応）。
- **書き出し** — LRC（通常または Enhanced LRC）、SRT、**WebVTT**、**ASS**（カラオケ）。
- **LRCLIB** — 公開データベース [LRCLIB](https://lrclib.net/) から歌詞を取得し、同期歌詞を投稿できます。

### 一般
- **多言語 UI** — 韓国語、英語、日本語。
- **ショートカットのカスタマイズ** — 再生・記録キーを競合検出付きで再設定（設定 → ショートカット）。
- **トースト通知** — 保存・エラー・AI 完了・ダウンロードなどを明確にフィードバック。
- **表示オプション** — UI スケール（70%〜130%）と歌詞のフォントサイズ調整。
- **自動保存 & 更新確認** — 保存先が決まっている変更を自動保存し、新しいリリースがあれば通知します。
- **対応音声フォーマット** — MP3、FLAC、WAV、OGG、Opus、M4A/AAC、AIFF/AIF。
  - macOS（WKWebView）：すべてのフォーマットをネイティブ対応。
  - Windows（WebView2）：AIFF/AIF は Rust バックエンドが自動的に WAV へトランスコード。

音声入力は元ファイルが最大1 GiB、長さが最大4時間です。デコード後のPCMにも1 GiBの制限があり、サンプルレートとチャンネル数によっては元ファイルが1 GiB未満でも制限に達します。

ガイド: [AIのインストール](etc/AI_Installation_guide.ja.md) · [Spotify接続](etc/Spotify_Connection_guide.ja.md) · [YouTube](etc/YouTube_guide.ja.md)

---

## インストール

### macOS

Lyrical Sync は **Apple Silicon 搭載 Mac のみ対応**し、Intel Mac はサポートしていません。AI 整列とボーカル分離には **macOS 14 以降**が必要です。歌詞エディターと AI 機能ではシステム要件が異なります。AI 非対応環境での編集機能の要件は別途ご確認ください。

[Releases](../../releases) ページから最新の `.dmg` インストーラーをダウンロードし、Lyrical Sync をアプリケーションフォルダにドラッグします。公式リリースは署名・公証を行う予定です。macOS が公式ダウンロードを拒否した場合は、システムのセキュリティ設定を変更する前にリリースノートを確認し、表示された警告をそのまま報告してください。

### Windows

[Releases](../../releases) でアーキテクチャに合うインストーラーを選びます。**x64** は `.msi` または `_x64-setup.exe`、**ARM64** は `_arm64-setup.exe`（NSIS）を使用します。ARM64 の AI ツールは CPU でネイティブ実行されます。

更新はインストール済みアプリのアーキテクチャを維持します。Windows ARM 上の x64 アプリも x64 更新を受け取ります。変更する場合は対応するインストーラーで明示的に再インストールしてください。ARM64 の Python と yt-dlp のキャッシュは既存の x64 キャッシュから分離されます。

> **SmartScreen の警告**
>
> Windows Defender SmartScreen が「不明な発行元」の警告を表示した場合は、**詳細情報** → **実行** をクリックします。

### リリースのビルド元を確認する

**Immutable** と表示されたリリースは、GitHub CLI でリリースとダウンロードしたインストーラーを検証できます。タグとファイルパスは対象に合わせて変更してください。

```bash
gh release verify <release-tag> --repo AHRI2nd/Lyrical-Sync
gh release verify-asset <release-tag> <ダウンロードしたファイル> --repo AHRI2nd/Lyrical-Sync
```

この検証は、ファイルが公開済みリリースと一致することを確認します。古いリリースにはリリース証明がない場合があります。

GitHub のビルド来歴証明があるリリースは、GitHub CLI をインストールしてインストーラーをダウンロードし、リリースのコミットとワークフローを指定して確認できます。

```bash
gh attestation verify <ダウンロードしたファイル> \
  --repo AHRI2nd/Lyrical-Sync \
  --signer-workflow AHRI2nd/Lyrical-Sync/.github/workflows/release.yml \
  --source-digest <リリースコミットの完全なSHA>
```

期待するコミットはリリースタグから確認し、GitHub でそのコミットのソースコードを確認してください。証明はファイルとリポジトリ・コミット・ワークフローの関連を示しますが、ソースコードや依存関係の安全性を保証するものではありません。

---

## ショートカット

既定の割り当て — すべて **設定 → ショートカット** で再設定できます。

| キー | 動作 |
|------|------|
| `1` | -5 秒スキップ |
| `2` | -1 秒スキップ |
| `3` | 再生 / 一時停止 |
| `4` | +1 秒スキップ |
| `5` | +5 秒スキップ |
| `6` | 停止して 0:00 へ |
| `Space` | 現在行を記録 + 次の行へ |
| `Backspace` | 前の行へ |
| `Enter` | 下に新しい行を挿入（編集中） |
| `Shift+Enter` | カーソル位置で行を分割 |
| `Ctrl/⌘ + Z` / `Shift+Z` | 取り消し / やり直し |
| `Ctrl/⌘ + F` | 検索 & 置換 |

> 入力欄にフォーカスがある間はショートカットが無効になります。

## 0.6.3 以前から更新する場合の注意

特に 0.6.3 以前から更新する場合は、開いている歌詞作業を先に保存し、通常のバックアップも維持してください。旧バージョンのアップデーターには、新しい未保存作業の保護機能は遡及適用されません。

内蔵 AI ランタイムは、対応するすべてのプラットフォームで Python 3.13.17 を使用します。既存の AI 環境は **設定 → AI モデル** から更新が必要な場合があります。新しい環境は検証後に既存環境と置き換えられ、インストールに失敗した場合は既存ファイルが保持されます。AI モデルのダウンロードはランタイム更新とは別です。

Windows では、更新時にインストール済みアプリのアーキテクチャを維持してください。x64 と ARM64 を切り替える場合は、対象アーキテクチャのインストーラーで再インストールします。Python と yt-dlp のキャッシュは両アーキテクチャで分離されています。

---

## 技術スタック

| 役割 | 技術 | バージョン |
|------|------|-----------|
| デスクトップフレームワーク | Tauri | 2.12.2（CLI 2.11.4） |
| フロントエンド | React + TypeScript | 19.2.7、5.8.3 |
| スタイリング | Tailwind CSS + @tailwindcss/vite | 4.3.2 |
| 状態管理 | Zustand | 5.0.14 |
| 波形 | Wavesurfer.js | 7.12.10 |
| AI ランタイム | 内蔵 Python | CPython 3.13.17（ビルド 20261021） |
| AI 整列 | ctc-forced-aligner + MMS-300M | `1.0.2`; ONNX revision `77d85f9` + SHA-256 |
| ボーカル分離 | Demucs + htdemucs チェックポイント | Demucs `4.0.1`;チェックポイント SHA-256 `8726e21a993978c7ba086d3872e7608d7d5bfca646ca4aca459ffda844faa8b4` |
| 音声タグ / トランスコード | lofty + Symphonia (Rust) | 0.22.4、0.5.5 |
| ファイル I/O / ダイアログ | Tauri fs / dialog プラグイン | 2.5.1、2.7.1 |
| YouTube ダウンローダー | yt-dlp | 実行時に GitHub 最新リリースを取得 |
| macOS メディアアダプター | mediaremote-adapter | ベンダーコミット `3ac3d4bdf862c7b5399b4fba4df5689f5c38609a` |

バッジはこのブランチのアプリバージョンを示します。JavaScript/Rust は各ロックファイルが基準です。AIの直接依存は `src-tauri/requirements-ai.txt`、プラットフォーム別のハッシュ付きパッケージ一覧は `src-tauri/requirements-lock/`、Python・aligner・ONNXのURLとSHA-256は `src-tauri/ai-manifest.json` に記録しています。セキュリティ検査と一時環境での検証に成功してから環境を切り替えます。yt-dlpは最新リリースの公開チェックサムを検証します。

---

## 開発をはじめる

### 前提条件

- [Node.js](https://nodejs.org/) 22.22.2+、24.15.0+ または 26+（固定された開発・テスト依存関係の要件）
- [Rust](https://www.rust-lang.org/tools/install)（stable）
- Tauri CLI の依存関係 — [Tauri 前提条件](https://v2.tauri.app/start/prerequisites/) を参照

```bash
npm install
npm run tauri dev   # 開発
npm run tauri build # 本番ビルド
npx tsc --noEmit    # 型チェック
npm test            # フロントエンド単体テスト
```

ビルド成果物は `src-tauri/target/release/bundle/` に出力されます。


### Windows アーキテクチャ別ビルド

```sh
npm ci
npm run build:windows-arm64
npm run build:windows-x64
```

先に対応するRustターゲットとMSVC C++ビルドツールをインストールしてください。ARM64ビルドでは暗号化の依存関係に必要なLLVM/clangもPATHに追加します。ARM64はNSIS、x64はNSISとMSIを使用します。成果物は `src-tauri/target/` 以下のターゲット別パスに生成されます。ARM64 AI wheelの出所と再ビルド手順は `src-tauri/resources/windows-arm64-ai/README.md`、ARM専用パッケージの固定バージョンは `src-tauri/requirements-ai-windows-arm64.txt` にあります。
