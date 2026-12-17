use std::io::{Read, Seek, SeekFrom, Write};

/// Convert a private FLAC snapshot to a bounded lossless PCM WAV for macOS playback.
pub(crate) fn transcode_flac_to_wav(
    input: &mut std::fs::File,
    output: &mut std::fs::File,
    info: &crate::audio_resource::AudioResourceInfo,
    mut check_cancelled: impl FnMut() -> Result<(), String>,
) -> Result<crate::audio_resource::AudioResourceInfo, String> {
    use symphonia::core::{
        audio::SampleBuffer, codecs::DecoderOptions, formats::FormatOptions, io::MediaSourceStream,
        meta::MetadataOptions, probe::Hint,
    };

    check_cancelled()?;
    let offset =
        crate::audio_resource::find_flac_stream_offset(input)?.ok_or("Invalid FLAC container")?;
    input
        .seek(SeekFrom::Start(offset))
        .map_err(|e| e.to_string())?;
    let source = input.try_clone().map_err(|e| e.to_string())?;
    let mut hint = Hint::new();
    hint.with_extension("flac");
    let probed = symphonia::default::get_probe()
        .format(
            &hint,
            MediaSourceStream::new(Box::new(source), Default::default()),
            &FormatOptions::default(),
            &MetadataOptions::default(),
        )
        .map_err(|e| format!("FLAC probe failed: {e}"))?;
    let mut format = probed.format;
    let track = format
        .default_track()
        .ok_or("FLAC audio track is missing")?;
    let params = track.codec_params.clone();
    let track_id = track.id;
    let channels = params.channels.ok_or("FLAC channels are missing")?;
    let sample_rate = params.sample_rate.ok_or("FLAC sample rate is missing")?;
    if channels.count() != usize::from(info.channels)
        || sample_rate != info.sample_rate
        || channels.bits() & !0x3ffff != 0
    {
        return Err("AUDIO_METADATA_UNAVAILABLE".into());
    }
    let mut decoder = symphonia::default::get_codecs()
        .make(&params, &DecoderOptions::default())
        .map_err(|e| format!("FLAC decoder failed: {e}"))?;
    output.seek(SeekFrom::Start(0)).map_err(|e| e.to_string())?;
    let spec = hound::WavSpec {
        channels: u16::from(info.channels),
        sample_rate,
        bits_per_sample: 32,
        sample_format: hound::SampleFormat::Int,
    };
    let mut buffered = std::io::BufWriter::with_capacity(64 * 1024, &mut *output);
    let mut writer = hound::WavWriter::new(&mut buffered, spec)
        .map_err(|e| format!("WAV snapshot creation failed: {e}"))?;
    let mut frames = 0_u64;
    loop {
        check_cancelled()?;
        let packet = match format.next_packet() {
            Ok(packet) => packet,
            Err(symphonia::core::errors::Error::IoError(e))
                if e.kind() == std::io::ErrorKind::UnexpectedEof =>
            {
                break
            }
            Err(e) => return Err(format!("FLAC packet read failed: {e}")),
        };
        if packet.track_id() != track_id {
            continue;
        }
        let decoded = decoder
            .decode(&packet)
            .map_err(|e| format!("FLAC decode failed: {e}"))?;
        if decoded.spec().channels != channels
            || decoded.spec().rate != sample_rate
            || decoded.frames() as u64 != packet.dur()
        {
            return Err("AUDIO_METADATA_UNAVAILABLE".into());
        }
        crate::audio_resource::validate_pcm_frames(
            sample_rate,
            info.channels,
            decoded.capacity() as u64,
        )?;
        frames = frames
            .checked_add(decoded.frames() as u64)
            .ok_or(crate::audio_resource::AUDIO_RESOURCE_LIMIT_ERROR)?;
        crate::audio_resource::validate_web_audio_pcm_frames(sample_rate, info.channels, frames)?;
        let mut samples = SampleBuffer::<i32>::new(decoded.capacity() as u64, *decoded.spec());
        samples.copy_interleaved_ref(decoded);
        for (index, &sample) in samples.samples().iter().enumerate() {
            if index % 4096 == 0 {
                check_cancelled()?;
            }
            writer
                .write_sample(sample)
                .map_err(|e| format!("WAV snapshot write failed: {e}"))?;
        }
    }
    if frames == 0 || frames / u64::from(sample_rate) != info.duration_seconds {
        return Err("AUDIO_METADATA_UNAVAILABLE".into());
    }
    check_cancelled()?;
    writer
        .finalize()
        .map_err(|e| format!("WAV snapshot finalization failed: {e}"))?;
    buffered.flush().map_err(|e| e.to_string())?;
    drop(buffered);
    output.flush().map_err(|e| e.to_string())?;
    let length = output.seek(SeekFrom::End(0)).map_err(|e| e.to_string())?;
    if length > crate::audio_resource::MAX_AUDIO_PCM_BYTES + 128 {
        return Err(crate::audio_resource::AUDIO_RESOURCE_LIMIT_ERROR.into());
    }
    // hound's default channel mask is incorrect for layouts such as quad.
    output.seek(SeekFrom::Start(0)).map_err(|e| e.to_string())?;
    let mut header = [0_u8; 44];
    output.read_exact(&mut header).map_err(|e| e.to_string())?;
    if &header[0..4] != b"RIFF"
        || &header[8..16] != b"WAVEfmt "
        || u32::from_le_bytes(header[16..20].try_into().unwrap()) != 40
        || u16::from_le_bytes(header[20..22].try_into().unwrap()) != 0xfffe
    {
        return Err("Unexpected WAV snapshot header".into());
    }
    output
        .seek(SeekFrom::Start(40))
        .map_err(|e| e.to_string())?;
    output
        .write_all(&channels.bits().to_le_bytes())
        .map_err(|e| e.to_string())?;
    output.flush().map_err(|e| e.to_string())?;
    output.seek(SeekFrom::Start(0)).map_err(|e| e.to_string())?;
    Ok(crate::audio_resource::AudioResourceInfo {
        file_bytes: length,
        ..info.clone()
    })
}

#[cfg(test)]
mod tests {
    use std::io::{Read, Seek, SeekFrom, Write};

    #[test]
    fn converted_snapshot_is_accepted_by_the_waveform_pipeline() {
        use std::sync::atomic::AtomicBool;
        let mut source = tempfile::Builder::new().suffix(".flac").tempfile().unwrap();
        source
            .write_all(include_bytes!("../test-fixtures/audio-prefix/prefix.flac"))
            .unwrap();
        let info = crate::audio_resource::inspect_audio_file(source.path()).unwrap();
        let mut output = tempfile::NamedTempFile::new().unwrap();
        let converted =
            super::transcode_flac_to_wav(source.as_file_mut(), output.as_file_mut(), &info, || {
                Ok(())
            })
            .unwrap();
        let summary = crate::audio_waveform::decode_audio_file(
            std::fs::File::open(output.path()).unwrap(),
            "wav",
            &AtomicBool::new(false),
        )
        .unwrap();
        assert_eq!(summary.frame_count, 96_000);
        assert_eq!(summary.sample_rate, converted.sample_rate);
        assert_eq!(summary.channels, converted.channels);
        assert_eq!(summary.duration_nanos, 2_000_000_000);
    }

    #[test]
    fn converted_snapshot_is_streamed_with_wav_type_and_exact_duration() {
        use std::sync::atomic::AtomicBool;
        let mut source = tempfile::Builder::new().suffix(".flac").tempfile().unwrap();
        source
            .write_all(include_bytes!("../test-fixtures/audio-prefix/prefix.flac"))
            .unwrap();
        let info = crate::audio_resource::inspect_audio_file(source.path()).unwrap();
        let mut output = tempfile::NamedTempFile::new().unwrap();
        let converted =
            super::transcode_flac_to_wav(source.as_file_mut(), output.as_file_mut(), &info, || {
                Ok(())
            })
            .unwrap();
        let state = crate::audio_stream::AudioStreamState::default();
        let descriptor = state
            .register(output, converted, "audio/wav".into(), "wav".into())
            .unwrap();
        let request = tauri::http::Request::builder()
            .method("GET")
            .uri(&descriptor.stream_url)
            .header("range", "bytes=0-127")
            .body(Vec::new())
            .unwrap();
        let response = state.response("main", &request);
        assert_eq!(response.status(), tauri::http::StatusCode::PARTIAL_CONTENT);
        assert_eq!(response.headers().get("content-type").unwrap(), "audio/wav");
        assert_eq!(&response.body()[..4], b"RIFF");
        state
            .with_snapshot(&descriptor.stream_url, |file, extension, _| {
                let summary = crate::audio_waveform::decode_audio_file(
                    file,
                    extension,
                    &AtomicBool::new(false),
                )?;
                assert_eq!(summary.duration_nanos, 2_000_000_000);
                Ok(())
            })
            .unwrap();
        assert!(state.revoke_url(&descriptor.stream_url));
    }

    #[test]
    fn converted_stereo_samples_match_the_original_pcm_fixture() {
        let mut source = tempfile::Builder::new().suffix(".flac").tempfile().unwrap();
        source
            .write_all(include_bytes!("../test-fixtures/audio-prefix/prefix.flac"))
            .unwrap();
        let info = crate::audio_resource::inspect_audio_file(source.path()).unwrap();
        let mut output = tempfile::NamedTempFile::new().unwrap();
        super::transcode_flac_to_wav(source.as_file_mut(), output.as_file_mut(), &info, || Ok(()))
            .unwrap();
        output.seek(SeekFrom::Start(0)).unwrap();
        let mut converted = hound::WavReader::new(output.as_file_mut()).unwrap();
        let mut original = hound::WavReader::new(std::io::Cursor::new(include_bytes!(
            "../test-fixtures/audio-prefix/prefix.wav"
        )))
        .unwrap();
        let actual: Vec<i32> = converted.samples::<i32>().map(Result::unwrap).collect();
        let expected: Vec<i32> = original
            .samples::<i16>()
            .map(|s| i32::from(s.unwrap()) << 16)
            .collect();
        assert_eq!(actual, expected);
    }

    #[test]
    fn cancellation_keeps_source_unchanged() {
        let bytes = include_bytes!("../test-fixtures/audio-prefix/prefix.flac");
        let mut source = tempfile::Builder::new().suffix(".flac").tempfile().unwrap();
        source.write_all(bytes).unwrap();
        let info = crate::audio_resource::inspect_audio_file(source.path()).unwrap();
        let mut output = tempfile::NamedTempFile::new().unwrap();
        let mut checks = 0;
        let result =
            super::transcode_flac_to_wav(source.as_file_mut(), output.as_file_mut(), &info, || {
                checks += 1;
                if checks >= 8 {
                    Err("cancelled".into())
                } else {
                    Ok(())
                }
            });
        assert_eq!(result.unwrap_err(), "cancelled");
        assert_eq!(std::fs::read(source.path()).unwrap(), bytes);
    }

    #[test]
    fn preserves_frame_count_and_quad_channel_mask() {
        for (bytes, channels, mask, frames) in [
            (
                include_bytes!("../test-fixtures/audio-prefix/prefix.flac").as_slice(),
                2_u16,
                3_u32,
                96_000_u32,
            ),
            (
                include_bytes!("../test-fixtures/audio-prefix/prefix-quad.flac").as_slice(),
                4,
                0x33,
                4_800,
            ),
            (
                include_bytes!("../test-fixtures/audio-prefix/prefix-5_1-24bit.flac").as_slice(),
                6,
                0x3f,
                4_800,
            ),
        ] {
            let mut source = tempfile::Builder::new().suffix(".flac").tempfile().unwrap();
            source.write_all(bytes).unwrap();
            let info = crate::audio_resource::inspect_audio_file(source.path()).unwrap();
            let mut output = tempfile::NamedTempFile::new().unwrap();
            let result = super::transcode_flac_to_wav(
                source.as_file_mut(),
                output.as_file_mut(),
                &info,
                || Ok(()),
            )
            .unwrap();
            output.seek(SeekFrom::Start(40)).unwrap();
            let mut header_mask = [0_u8; 4];
            output.read_exact(&mut header_mask).unwrap();
            assert_eq!(u32::from_le_bytes(header_mask), mask);
            output.seek(SeekFrom::Start(0)).unwrap();
            let reader = hound::WavReader::new(output.as_file_mut()).unwrap();
            assert_eq!(reader.duration(), frames);
            assert_eq!(reader.spec().channels, channels);
            assert_eq!(reader.spec().sample_rate, 48_000);
            assert_eq!(
                result.file_bytes,
                output.as_file().metadata().unwrap().len()
            );
        }
    }
}
