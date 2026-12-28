#!/usr/bin/env python3
"""Forced-alignment sidecar for Lyrical Sync.
Stdin/argv: --models-dir DIR --audio PATH --lines JSON [--language ISO639-3]
Stderr:     JSON progress lines  {"status":…,"message":…,"percent":…}
Stdin:      JSON lyric array when --lines-stdin is used
Stdout:     JSON result          [{"index":int,"start":float,"end":float,"confidence":float},…]
"""
import sys
import json
import argparse
import math
import os
import hashlib
import tempfile
import unicodedata


def progress(status: str, message: str = "", percent: float = 0.0, code: str | None = None, unsupported=None, truncated=False):
    payload = {"status": status, "percent": percent}
    if status == "error":
        payload["code"] = code or "general"
        if code == "unsupported_lyrics" and unsupported:
            payload["unsupported"] = unsupported
            payload["version"] = 1
            payload["truncated"] = truncated
    elif message:
        payload["message"] = message
    print(json.dumps(payload), file=sys.stderr, flush=True)


def _array_trace_info(value):
    """Return allocation metadata only; never inspect or serialize audio samples."""
    if value is None:
        return None
    shape = getattr(value, "shape", None)
    dtype = getattr(value, "dtype", None)
    nbytes = getattr(value, "nbytes", None)
    if nbytes is None:
        try:
            nbytes = int(value.numel()) * int(value.element_size())
        except (AttributeError, TypeError, ValueError):
            nbytes = None
    owner = value
    depth = 0
    seen = set()
    while id(owner) not in seen:
        seen.add(id(owner))
        base = getattr(owner, "base", None)
        if base is None:
            break
        owner = base
        depth += 1
    owner_nbytes = getattr(owner, "nbytes", None)
    if owner_nbytes is None:
        try:
            owner_nbytes = len(owner)
        except (TypeError, AttributeError):
            owner_nbytes = None
    flags = getattr(value, "flags", None)
    owns_data = getattr(flags, "owndata", None) if flags is not None else None
    return {
        "dtype": str(dtype) if dtype is not None else None,
        "shape": [int(item) for item in shape] if shape is not None else None,
        "nbytes": int(nbytes) if nbytes is not None else None,
        "owns_data": bool(owns_data) if owns_data is not None else None,
        "backing_type": type(owner).__name__,
        "backing_nbytes": int(owner_nbytes) if owner_nbytes is not None else None,
        "base_depth": depth,
    }


def _audio_buffer_trace_enabled():
    return os.environ.get("LYRICAL_SYNC_AUDIO_BUFFER_TRACE") == "1"


def _trace_audio_buffer(stage, **details):
    """Opt-in byte/lifetime trace for QA; emits metadata without sample content."""
    if not _audio_buffer_trace_enabled():
        return
    payload = {"trace": "audio_buffer", "stage": stage, **details}
    line = json.dumps(payload, separators=(",", ":"))
    path = os.environ.get("LYRICAL_SYNC_AUDIO_BUFFER_TRACE_FILE")
    if path:
        try:
            with open(path, "a", encoding="utf-8") as trace_file:
                trace_file.write(line + "\n")
        except OSError:
            # Diagnostics must not turn an otherwise valid alignment into a failure.
            return
    else:
        print("AI_BUFFER_TRACE " + line, file=sys.stderr, flush=True)


def detect_vocal_segments(waveform, sr=16000, hop=0.01, win=0.025,
                          rel_thresh=0.06, merge_gap=0.25, min_dur=0.15):
    """Energy-based voice activity on an (ideally isolated) vocal waveform.
    Returns [[start_sec, end_sec], …] of vocal-active regions. Best-effort:
    any failure yields [] so the caller falls back to its offset heuristic.
    The MMS aligner feeds audio at 16 kHz mono, hence the default sr."""
    try:
        import numpy as np
        x = np.asarray(waveform, dtype=np.float32).reshape(-1)
        if x.size == 0:
            return []
        hop_n = max(1, int(sr * hop))
        win_n = max(hop_n, int(sr * win))
        n_frames = 1 + max(0, (x.size - win_n) // hop_n)
        if n_frames <= 0:
            return []
        rms = np.empty(n_frames, dtype=np.float32)
        for i in range(n_frames):
            s = i * hop_n
            frame = x[s:s + win_n]
            rms[i] = np.sqrt(np.mean(frame * frame))
        peak = float(rms.max())
        if peak <= 0:
            return []
        active = rms > peak * rel_thresh

        segs = []
        start = None
        for i, a in enumerate(active):
            t = i * hop_n / sr
            if a and start is None:
                start = t
            elif not a and start is not None:
                segs.append([start, t])
                start = None
        if start is not None:
            segs.append([start, n_frames * hop_n / sr])

        merged = []
        for s, e in segs:
            if merged and s - merged[-1][1] <= merge_gap:
                merged[-1][1] = e
            else:
                merged.append([s, e])
        return [[round(s, 3), round(e, 3)] for s, e in merged if (e - s) >= min_dur]
    except Exception:
        return []


def verify_model_file(path, expected_sha256):
    """Inference never installs a model or trusts an interrupted download."""
    digest = hashlib.sha256()
    with open(path, "rb") as model:
        for chunk in iter(lambda: model.read(1024 * 1024), b""):
            digest.update(chunk)
    if digest.hexdigest() != expected_sha256:
        raise ValueError("Model checksum mismatch. Download it again in Settings > AI Models.")


class VerifiedOnnxSession:
    """Keep verified model staging alive until the runtime releases its session."""

    def __init__(self, session, staging_dir):
        self.session = session
        self._staging_dir = staging_dir

    def close(self):
        staging_dir, self._staging_dir = self._staging_dir, None
        session, self.session = self.session, None
        try:
            close_session = getattr(session, "close", None)
            if callable(close_session):
                close_session()
        finally:
            del session
            if staging_dir is not None:
                staging_dir.cleanup()

    def __getattr__(self, name):
        session = self.session
        if session is None:
            raise AttributeError(name)
        return getattr(session, name)

    def __del__(self):
        try:
            self.close()
        except Exception:
            pass


def load_verified_onnx_model(path, expected_sha256, loader):
    """Load exact verified model bytes and retain staging for the session lifetime."""
    digest = hashlib.sha256()
    staging_dir = tempfile.TemporaryDirectory(prefix="lyrical-sync-onnx-")
    try:
        verified_path = os.path.join(staging_dir.name, "ctc-forced-aligner.onnx")
        with open(path, "rb") as source, open(verified_path, "xb") as verified:
            for chunk in iter(lambda: source.read(1024 * 1024), b""):
                digest.update(chunk)
                verified.write(chunk)
        if digest.hexdigest() != expected_sha256:
            raise ValueError("Model checksum mismatch. Download it again in Settings > AI Models.")
        return VerifiedOnnxSession(loader(verified_path), staging_dir)
    except BaseException:
        staging_dir.cleanup()
        raise


def read_lines_input(lines_json, from_stdin):
    """Read line JSON from stdin to avoid platform command-line length limits."""
    return json.load(sys.stdin) if from_stdin else json.loads(lines_json)


def read_framed_lines_input(reader, max_bytes=16 * 1024 * 1024):
    """Read a bounded little-endian length-prefixed lyric header before PCM stdin."""
    prefix = reader.read(4)
    if len(prefix) != 4:
        raise ValueError("Missing audio stream header")
    length = int.from_bytes(prefix, "little")
    if length == 0 or length > max_bytes:
        raise ValueError("Invalid audio stream header length")
    payload = reader.read(length)
    if len(payload) != length:
        raise ValueError("Truncated audio stream header")
    return json.loads(payload)


def read_pcm_stream(reader, channels, max_bytes=1024 * 1024 * 1024):
    """Read one bounded interleaved little-endian float32 stream to a frame matrix."""
    import numpy as np
    if not isinstance(channels, int) or channels < 1 or channels > 8:
        raise ValueError("Invalid audio channel count")
    payload = bytearray()
    while len(payload) <= max_bytes:
        chunk = reader.read(min(1024 * 1024, max_bytes + 1 - len(payload)))
        if not chunk:
            break
        payload.extend(chunk)
    if len(payload) > max_bytes or len(payload) % (4 * channels) != 0:
        raise ValueError("Invalid or oversized audio PCM stream")
    samples = np.frombuffer(payload, dtype="<f4")
    if samples.size == 0:
        raise ValueError("Invalid audio PCM samples")
    for offset in range(0, samples.size, 1_048_576):
        if not np.isfinite(samples[offset:offset + 1_048_576]).all():
            raise ValueError("Invalid audio PCM samples")
    frames = samples.reshape(-1, channels)
    if _audio_buffer_trace_enabled():
        _trace_audio_buffer(
            "native_pcm_received",
            pcm_bytes=len(payload),
            sample_array=_array_trace_info(samples),
            frames=_array_trace_info(frames),
        )
    return frames


CTC_NATIVE_FRAME_SLACK = 6


def validate_ctc_native_boundary(emissions, tokens):
    """Fail closed around the pinned native aligner's observed near-boundary OOB range."""
    try:
        shape = getattr(emissions, "shape", None)
        frames = int(shape[-2]) if shape is not None and len(shape) >= 2 else len(emissions)
        token_count = 0
        repeated_labels = 0
        previous_token = None
        for token in tokens:
            token_count += 1
            if token_count > 1 and token == previous_token:
                repeated_labels += 1
            previous_token = token
    except (TypeError, ValueError, IndexError):
        return False, "CTC emission/token dimensions are unavailable"
    required = token_count + repeated_labels + CTC_NATIVE_FRAME_SLACK
    if frames < required:
        return False, (
            f"오디오가 CTC 정렬에 너무 짧습니다 (프레임 {frames}, 토큰 {token_count}). "
            f"안전한 정렬을 위해 최소 {required} 프레임이 필요합니다."
        )
    return True, ""


def native_ctc_target_ids(tokens, tokenizer):
    """Mirror the pinned aligner's token-to-ID expansion before checking CTC bounds."""
    vocabulary = tokenizer.get_vocab()
    if not isinstance(vocabulary, dict):
        raise ValueError("정렬 모델 문자 사전 형식이 올바르지 않습니다")
    dictionary = {str(character).lower(): token_id for character, token_id in vocabulary.items()}
    dictionary["<star>"] = len(dictionary)
    for token in tokens:
        for character in token.split(" "):
            if character in dictionary:
                yield dictionary[character]


def unsupported_alignment_characters(tokens, tokenizer):
    """Return characters the CTC implementation would omit from its target IDs."""
    get_vocab = getattr(tokenizer, "get_vocab", None)
    if not callable(get_vocab):
        raise ValueError("정렬 모델의 문자 사전을 확인할 수 없습니다")
    vocabulary = get_vocab()
    if not isinstance(vocabulary, dict):
        raise ValueError("정렬 모델의 문자 사전 형식이 올바르지 않습니다")
    supported = {str(character).casefold() for character in vocabulary}
    unsupported = set()
    for token in tokens:
        # <star> is injected by the aligner itself as a valid separator.
        if token == "<star>":
            continue
        for character in token.split():
            if character.casefold() not in supported:
                unsupported.add(character)
    return unsupported


def filter_character_separators(text):
    """Exclude only whitespace and punctuation from character-level alignment."""
    return "".join(ch for ch in text if not ch.isspace() and not unicodedata.category(ch).startswith("P"))


def detect_line_mode(text):
    """Select the existing split mode by script, not by inferred language."""
    hangul = sum("HANGUL" in unicodedata.name(ch, "") for ch in text)
    japanese = sum(any(part in unicodedata.name(ch, "") for part in
                       ("HIRAGANA", "KATAKANA", "CJK UNIFIED IDEOGRAPH")) for ch in text)
    if hangul and hangul >= japanese:
        return "kor"
    return "jpn" if japanese else "eng"


def prepare_transliteration(text, transliterate):
    """Convert non-ASCII letters only; preserve CJK scripts, digits and symbols."""
    clusters = []
    for ch in text:
        if clusters and unicodedata.combining(ch):
            clusters[-1] += ch
        else:
            clusters.append(ch)
    result = []
    for cluster in clusters:
        normalized = unicodedata.normalize("NFKC", cluster)
        if all(ord(ch) < 128 for ch in cluster):
            result.append(cluster)
            continue
        if any("HANGUL" in unicodedata.name(ch, "") or
               any(part in unicodedata.name(ch, "") for part in
                   ("HIRAGANA", "KATAKANA", "CJK UNIFIED IDEOGRAPH")) for ch in normalized):
            result.append(cluster)
            continue
        if normalized and unicodedata.category(normalized[0]).startswith("L"):
            converted = transliterate(normalized)
            if converted and all(ch.isascii() and (ch.isalpha() or ch in " '") for ch in converted):
                result.append(converted)
                continue
        result.append(cluster)
    return "".join(result)


def romanization_symbol_issues(lines, alignment_texts):
    """Reject symbols and digits the romanizer could silently erase."""
    issues = []
    truncated = False
    for line, text in zip(lines, alignment_texts):
        symbols = list(dict.fromkeys(ch for ch in text if unicodedata.category(ch).startswith("S") or ch.isnumeric()))
        if not symbols:
            continue
        if len(issues) == 20:
            truncated = True
            break
        if len(symbols) > 20:
            truncated = True
        issues.append({"index": line["index"], "characters": symbols[:20], "reason": "unsupported"})
    return issues, truncated


def collect_lyric_issues(lines, alignment_texts, preprocess, tokenizer, romanize, language):
    """Locate unsupported output against each original row, never across rows."""
    issues = []
    truncated = False
    for line, text in zip(lines, alignment_texts):
        if not text:
            continue
        tokens, _ = preprocess(text, romanize=romanize, language=language, split_size="word")
        unsupported = unsupported_alignment_characters(tokens, tokenizer)
        empty = any(not token.strip() for token in tokens if token != "<star>")
        if not unsupported and not empty:
            continue
        chars = []
        original = line["text"]
        clusters = []
        for ch in original:
            if clusters and unicodedata.combining(ch):
                clusters[-1] += ch
            else:
                clusters.append(ch)
        for cluster in clusters:
            normalized = unicodedata.normalize("NFKC", cluster).lower()
            if any(ch in unsupported for ch in normalized):
                for ch in cluster:
                    if not unicodedata.category(ch).startswith("C") and ch not in chars:
                        chars.append(ch)
        if len(issues) >= 20:
            truncated = True
            break
        if len(chars) > 20:
            truncated = True
        issues.append({"index": line["index"], "characters": chars[:20],
                       "reason": "unsupported" if unsupported else "empty"})
    return issues, truncated


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--models-dir", required=True)
    parser.add_argument("--model-sha256", required=True)
    parser.add_argument("--audio", required=True)
    parser.add_argument("--audio-sample-rate", type=int)
    parser.add_argument("--audio-channels", type=int)
    lines_source = parser.add_mutually_exclusive_group(required=True)
    lines_source.add_argument("--lines")
    lines_source.add_argument("--lines-stdin", action="store_true")
    parser.add_argument("--language", default="eng",
                        help="ISO 639-3 language code (eng/kor/jpn/…)")
    parser.add_argument("--separated", default="false",
                        help="'true' if --audio is an isolated vocal stem (enables VAD)")
    parser.add_argument("--vad", default="true",
                        help="'true' to compute vocal-activity segments (needs --separated)")
    args = parser.parse_args()
    separated = args.separated == "true"
    vad_enabled = args.vad == "true"

    try:
        lines = (read_framed_lines_input(sys.stdin.buffer) if args.audio == "-"
                 else read_lines_input(args.lines, args.lines_stdin))
    except (json.JSONDecodeError, ValueError) as e:
        progress("error", f"Invalid lines JSON: {e}", code="general")
        sys.exit(1)

    if not lines:
        print(json.dumps([]), flush=True)
        sys.exit(0)

    # ── Import dependencies ──────────────────────────────────────────────────

    progress("loading_model", "Loading dependencies...", 0.0)

    try:
        import librosa
        import onnxruntime  # noqa: F401
        from ctc_forced_aligner import (
            generate_emissions,
            preprocess_text,
            get_alignments,
            get_spans,
            postprocess_results,
            Tokenizer,
        )
    except ImportError as e:
        progress("error", f"패키지 임포트 실패: {e}. 설정 > AI 모델에서 패키지를 다시 설치하세요.", code="packages")
        sys.exit(1)

    # ── Load / auto-download ONNX model ─────────────────────────────────────

    os.makedirs(args.models_dir, exist_ok=True)
    onnx_path = os.path.join(args.models_dir, "ctc-forced-aligner.onnx")

    progress("loading_model", "Loading model...", 0.05)
    try:
        import onnxruntime as ort
        session = load_verified_onnx_model(onnx_path, args.model_sha256, ort.InferenceSession)
        tokenizer = Tokenizer()
        
        # Verify model identity by checking input/output names and shapes
        inputs = session.get_inputs()
        outputs = session.get_outputs()
        if not inputs or not outputs:
            raise ValueError("Model has no valid inputs/outputs")
        # The pinned ctc-forced-aligner ONNX graph exposes input_values.
        expected_input = "input_values"
        if inputs[0].name != expected_input:
            progress("warning", f"예상치 못한 모델 입력 이름: {inputs[0].name} (기대: {expected_input})")
    except Exception as e:
        progress("error", f"모델 로드 실패: {e}", code="model")
        sys.exit(1)

    # ── Load audio ───────────────────────────────────────────────────────────

    progress("loading_audio", "Loading audio…", 0.10)
    try:
        # AAC/M4A is decoded by the native, app-bundled Symphonia path and
        # streamed over stdin so a machine-local FFmpeg installation is not needed.
        if args.audio == "-":
            import numpy as np
            if (args.audio_sample_rate is None or not 8_000 <= args.audio_sample_rate <= 192_000
                    or args.audio_channels is None or not 1 <= args.audio_channels <= 8):
                raise ValueError("Invalid native audio stream format")
            frames = read_pcm_stream(sys.stdin.buffer, args.audio_channels)
            mono = frames.mean(axis=1, dtype=np.float32)
            if _audio_buffer_trace_enabled():
                _trace_audio_buffer(
                    "native_pcm_downmixed",
                    frames=_array_trace_info(frames),
                    mono=_array_trace_info(mono),
                    frames_share_mono_memory=bool(np.shares_memory(frames, mono)),
                    sample_rate=args.audio_sample_rate,
                )
            # frames is a view backed by the full interleaved PCM bytearray.
            # Release that potentially large input before resampling/inference.
            del frames
            if _audio_buffer_trace_enabled():
                _trace_audio_buffer("native_pcm_frame_views_released", mono=_array_trace_info(mono))
            if args.audio_sample_rate != 16_000:
                if _audio_buffer_trace_enabled():
                    _trace_audio_buffer(
                        "native_pcm_resample_started",
                        mono=_array_trace_info(mono),
                        source_rate=args.audio_sample_rate,
                        target_rate=16_000,
                    )
            audio_waveform = (mono if args.audio_sample_rate == 16_000 else
                              librosa.resample(mono, orig_sr=args.audio_sample_rate, target_sr=16_000))
            if _audio_buffer_trace_enabled():
                _trace_audio_buffer(
                    "native_pcm_resample_complete",
                    mono=_array_trace_info(mono),
                    waveform=_array_trace_info(audio_waveform),
                    waveform_is_mono=audio_waveform is mono,
                    waveform_shares_mono_memory=bool(np.shares_memory(audio_waveform, mono)),
                )
            # The 16 kHz case is still owned by audio_waveform; otherwise this
            # releases the temporary mono buffer before emission generation.
            del mono
            if _audio_buffer_trace_enabled():
                _trace_audio_buffer("native_pcm_mono_released", waveform=_array_trace_info(audio_waveform))
        else:
            # The pinned aligner wrapper copies librosa's already-float32 array.
            # Call the same decoder settings directly to keep one waveform allocation.
            audio_waveform, _ = librosa.load(args.audio, sr=16000, mono=True)
            if _audio_buffer_trace_enabled():
                _trace_audio_buffer("general_file_loaded", waveform=_array_trace_info(audio_waveform))
    except Exception as e:
        progress("error", f"오디오 로드 실패: {e}", code="audio")
        sys.exit(1)

    # ── Validate CTC boundary conditions before heavy processing ──────────────
    # CTC requires T >= L (emission frames >= target tokens).
    # We can estimate minimum required audio duration from token count.
    MIN_AUDIO_DURATION_PER_TOKEN = 0.01  # 10ms per token
    MIN_AUDIO_DURATION = 0.5  # 500ms absolute minimum

    def validate_ctc_boundary(audio_waveform, sample_rate, token_count):
        """Validate that audio is long enough for CTC alignment.
        Returns (is_valid, error_message)."""
        if token_count == 0:
            return True, ""
        # Estimate frames: 16000 samples/sec / 320 samples per frame = 50 frames/sec
        # Each frame is 20ms at 16kHz with 320-sample windows
        frames = len(audio_waveform) // 320
        required_frames = token_count  # CTC needs T >= L
        if frames < required_frames:
            estimated_duration = len(audio_waveform) / 16000.0
            min_duration = max(0.5, token_count * 0.01)
            return False, (
                f"오디오가 너무 짧습니다 ({len(audio_waveform) / 16000.0:.2f}초). "
                f"최소 {max(0.5, token_count * 0.01):.2f}초 필요 (토큰 {token_count}개). "
                f"필요 프레임: {required_frames}, 현재: {frames}"
            )
        return True, ""

    # Validate CTC boundary
    token_count = sum(len(line["text"].split()) for line in lines)  # rough estimate
    if args.language in {"jpn", "chi", "zho", "cmn"}:
        token_count = sum(len(line["text"]) for line in lines)

    import numpy as np
    sample_rate = 16000  # load_audio uses 16kHz
    is_valid, error_msg = validate_ctc_boundary(audio_waveform, sample_rate, token_count)
    if not is_valid:
        progress("error", error_msg, code="audio_too_short")
        sys.exit(1)

    def sanitize_line_text(text, use_char_split):
        """Remove or replace characters that cause CTC alignment issues.
        Returns (sanitized_text, warnings, rejected_chars)."""
        import re
        warnings = []
        rejected_chars = []

        # Only the alignment copy is normalized; original lyric text stays intact.
        if not use_char_split:
            text = text.replace("-", " ")
        else:
            text = filter_character_separators(text)

        # Characters that CTC tokenizer normalizes away or rejects
        # Punctuation-only or digit-only lines cause issues
        punct_digit_regex = re.compile(r'^[\s\W\d_]+$', re.UNICODE)
        if punct_digit_regex.match(text):
            if text.strip() == "":
                return "", ["빈 줄은 타임스탬프 없이 유지됩니다"], []
            # Reject: return empty to skip this line in alignment
            warnings.append(f"구두점/숫자만 있는 줄은 정렬되지 않습니다: {text[:50]}")
            return "", warnings, list(set(text))

        # Special characters that cause issues in CTC - REJECT them
        problematic_chars = re.findall(r"[♪♫♩♬♭♯]", text)
        if problematic_chars:
            unique_chars = list(set(problematic_chars))
            warnings.append(f"특수 문자(♪ 등)는 정렬에서 제거됩니다: {unique_chars}")
            rejected_chars.extend(unique_chars)
            text = re.sub(r"[♪♫♩♬♭♯]", "", text)

        # Long sequences of punctuation - warn but don't reject
        if re.search(r"[.!?]{3,}", text):
            warnings.append(f"연속된 구두점은 정렬에 영향을 줄 수 있습니다: {text[:50]}")

        # Control characters and other non-printable - REJECT
        control_chars = re.findall(r"[\x00-\x1f\x7f-\x9f]", text)
        if control_chars:
            unique_chars = list(set(control_chars))
            warnings.append(f"제어 문자는 정렬에서 제거됩니다: {[hex(ord(c)) for c in unique_chars]}")
            rejected_chars.extend(unique_chars)
            text = re.sub(r"[\x00-\x1f\x7f-\x9f]", "", text)

        return text, warnings, rejected_chars

    # ── Generate emissions before passing them into native CTC alignment ───────

    progress("analyzing", "Generating emissions…", 0.20)
    if _audio_buffer_trace_enabled():
        _trace_audio_buffer("emissions_started", waveform=_array_trace_info(audio_waveform))
    try:
        emissions, stride = generate_emissions(session, audio_waveform, batch_size=1)
    except Exception as e:
        session.close()
        progress("error", f"emissions 생성 실패: {e}", code="audio")
        sys.exit(1)
    if _audio_buffer_trace_enabled():
        _trace_audio_buffer(
            "emissions_complete",
            waveform=_array_trace_info(audio_waveform),
            emissions=_array_trace_info(emissions),
            stride=float(stride),
        )
    session.close()

    # ── Preprocess text (word-level) ─────────────────────────────────────────
    #
    # split_size="word" so that we can map word timestamps back to lyric lines.
    # split_size="sentence" uses nltk.PunktTokenizer and doesn't split on \n.

    progress("aligning", "Preprocessing text…", 0.50)

    # The pinned aligner uses Unidecode when romanization is requested.
    NON_LATIN = {"jpn", "kor", "chi", "zho", "cmn", "ara", "hin", "ben", "rus",
                 "tha", "heb", "ell", "bul", "ukr", "kat", "kan", "tel", "tam",
                 "mal", "sin", "mya", "khm", "lao", "mon", "tib"}
    # Sanitize unalignable rows before concatenating text. Keeping their original
    # token counts would shift later alignment spans onto the wrong lyric lines.
    alignment_texts = []
    alignment_modes = []
    tokens_per_line = []
    for i, line in enumerate(lines):
        mode = detect_line_mode(line["text"])
        alignment_modes.append(mode)
        alignment_text, warnings, _ = sanitize_line_text(line["text"], mode == "jpn")
        def transliterate(cluster):
            from unidecode import unidecode
            return unidecode(cluster)
        try:
            alignment_text = prepare_transliteration(alignment_text, transliterate)
        except ImportError:
            progress("error", code="packages")
            sys.exit(1)
        alignment_texts.append(alignment_text)
        tokens_per_line.append(len(alignment_text) if mode == "jpn" else len(alignment_text.split()))
        for warning in warnings:
            progress("warning", f"줄 {i+1}: {warning}")

    try:
        symbol_issues, truncated = romanization_symbol_issues(lines, alignment_texts)
        if symbol_issues:
            progress("error", code="unsupported_lyrics", unsupported=symbol_issues, truncated=truncated)
            sys.exit(1)
        if not any(tokens_per_line):
            word_timestamps = []
        else:
            tokens_starred, text_starred = [], []
            for line, text, mode, expected in zip(lines, alignment_texts, alignment_modes, tokens_per_line):
                if not text:
                    continue
                row_tokens, row_text = preprocess_text(text, romanize=mode in NON_LATIN, language=mode, split_size="word")
                if not isinstance(row_tokens, list) or not isinstance(row_text, list):
                    raise ValueError("Invalid alignment token sequence")
                row_alignment = [token for token in row_tokens if token != "<star>"]
                if (len(row_alignment) != expected or len(row_text) != len(row_tokens) or
                        any((token == "<star>") != (display == "<star>")
                            for token, display in zip(row_tokens, row_text))):
                    raise ValueError("Lyric token count does not match its source row")
                if unsupported_alignment_characters(row_tokens, tokenizer) or any(not token.strip() for token in row_alignment):
                    details, truncated = collect_lyric_issues([line], [text], preprocess_text, tokenizer, mode in NON_LATIN, mode)
                    progress("error", code="unsupported_lyrics", unsupported=details, truncated=truncated)
                    sys.exit(1)
                tokens_starred.extend(row_tokens)
                text_starred.extend(row_text)
            try:
                unsupported = unsupported_alignment_characters(tokens_starred, tokenizer)
            except Exception as e:
                progress("error", f"정렬 모델 문자 사전 확인 실패: {e}", code="model")
                sys.exit(1)
            alignment_tokens = [token for token in tokens_starred if token != "<star>"]
            if unsupported or any(not token.strip() for token in alignment_tokens):
                progress("error", code="unsupported_lyrics")
                sys.exit(1)
            if len(alignment_tokens) != sum(tokens_per_line):
                raise ValueError("가사 일부가 정렬 모델에서 정규화되어 원문 줄과 대응하지 않습니다")
            if any(not token.strip() for token in alignment_tokens):
                raise ValueError("가사 정규화 후 빈 정렬 토큰이 있습니다 (empty normalized token)")
            native_target_ids = native_ctc_target_ids(tokens_starred, tokenizer)
            safe_shape, shape_error = validate_ctc_native_boundary(emissions, native_target_ids)
            if not safe_shape:
                progress("error", shape_error, code="audio_too_short")
                sys.exit(1)
            # Wrap C ABI calls with exception handling to catch native crashes
            try:
                segments, scores, blank_token = get_alignments(
                    emissions,
                    tokens_starred,
                    tokenizer,
                )
                spans = get_spans(tokens_starred, segments, blank_token)
                word_timestamps = postprocess_results(text_starred, spans, stride, scores)
                if len(word_timestamps) != sum(tokens_per_line):
                    raise ValueError("Alignment result count does not match source rows")
            except Exception as e:
                # Catch potential C ABI crashes (segfault, abort, etc.)
                error_msg = f"CTC 정렬 중 네이티브 오류 발생: {e}"
                if "segfault" in str(e).lower() or "segmentation" in str(e).lower() or "abort" in str(e).lower():
                    error_msg += " (C ABI 크래시 감지 - 오디오가 너무 짧거나 토큰이 너무 많을 수 있음)"
                progress("error", error_msg, code="general")
                sys.exit(1)
    except Exception as e:
        progress("error", f"정렬 실패: {e}", code="general")
        sys.exit(1)

    # ── Map word/char timestamps → lyric-line timestamps ─────────────────────

    progress("postprocessing", "Processing results…", 0.90)

    # First pass: collect per-line avg log-prob scores
    raw_entries = []
    tok_idx = 0
    for i, line in enumerate(lines):
        n = tokens_per_line[i]
        if n == 0:
            continue
        line_toks = word_timestamps[tok_idx:tok_idx + n]
        tok_idx += n
        if not line_toks:
            continue
        start = line_toks[0]["start"]
        end = line_toks[-1]["end"]
        char_count = max(1, sum(len(w.get("text", "x")) for w in line_toks))
        avg_log_prob = sum(w.get("score", 0) for w in line_toks) / char_count
        raw_entries.append({
            "index": line["index"],
            "start": start,
            "end": end,
            "avg_log_prob": avg_log_prob,
        })

    # Second pass: min-max normalize so scores are relative to this batch
    if raw_entries:
        scores = [e["avg_log_prob"] for e in raw_entries]
        lo, hi = min(scores), max(scores)
        score_range = hi - lo if hi > lo else 1.0
    else:
        lo, score_range = 0.0, 1.0

    results = []
    for e in raw_entries:
        # Equal scores provide no evidence to rank one line above another.
        # Keep them neutral instead of labeling every line "low" at zero.
        confidence = 0.5 if hi == lo else (e["avg_log_prob"] - lo) / score_range
        confidence_normalized = max(0.0, min(1.0, confidence))
        results.append({
            "index": e["index"],
            "start": round(e["start"], 3),
            "end": round(e["end"], 3),
            "confidence": round(confidence_normalized, 4),  # normalized 0-1
            "confidence_percent": round(confidence_normalized * 100, 1),  # percentage 0-100
        })

    # ── Validate returned timestamps: ensure finite, ordered, within audio duration ──────
    def validate_timestamps(results, audio_duration):
        """Validate that returned timestamps are finite, ordered, and within bounds.
        Returns (is_valid, error_message, corrected_results)."""
        import math
        if not results:
            return True, "", results
        corrected = []
        prev_end = 0.0
        for i, e in enumerate(results):
            start = e.get("start", 0.0)
            end = e.get("end", 0.0)
            # Check finite
            if not (isinstance(start, (int, float)) and math.isfinite(start) and
                    isinstance(end, (int, float)) and math.isfinite(end)):
                return False, f"줄 {i+1}: 유효하지 않은 타임스탬프 (start={start}, end={end})", results
            # Check bounds
            if start < 0 or end < 0:
                return False, f"줄 {i+1}: 음수 타임스탬프 (start={start}, end={end})", results
            if end < start:
                return False, f"줄 {i+1}: 종료가 시작보다 빠름 (start={start}, end={end})", results
            if end > audio_duration + 0.001:  # small epsilon for floating point
                return False, f"줄 {i+1}: 종료가 오디오 길이 초과 (end={end:.3f}, duration={audio_duration:.3f})", results
            # Check ordering
            if start < prev_end - 0.001:  # allow small epsilon
                return False, f"줄 {i+1}: 타임스탬프 순서 위배 (prev_end={prev_end:.3f}, start={start:.3f})", results
            prev_end = end
            corrected.append(e)
        return True, "", corrected

    # Get audio duration
    import numpy as np
    audio_duration = len(audio_waveform) / 16000.0
    is_valid, error_msg, corrected_results = validate_timestamps(results, audio_duration)
    if not is_valid:
        progress("error", error_msg, code="general")
        sys.exit(1)
    results = corrected_results

    # ── Vocal activity (only meaningful on an isolated vocal stem) ────────────
    # Used downstream to place blank-line / vocal-resume timestamps precisely.
    vocal_segments = detect_vocal_segments(audio_waveform) if (separated and vad_enabled) else []

    progress("done", "Alignment complete", 1.0)
    print(json.dumps({
        "lines": results,
        "vocal_segments": vocal_segments,
        "separated": separated,
        "confidence_unit": "batch_relative_0_to_1_not_probability",
    }), flush=True)



if __name__ == "__main__":
    main()
