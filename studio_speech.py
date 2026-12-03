"""Render a locally installed Mandarin Windows voice on the episode timeline."""
import base64
import json
import math
import os
import subprocess
import tempfile
import threading
import wave
from pathlib import Path

from studio_store import Problem


SAMPLE_RATE = 22050
SPEECH_LOCK = threading.Lock()
# The command is constant. Dialogue travels in a UTF-8 JSON file and is never
# interpolated into PowerShell or SSML.
SYNTH = r"""
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
    $zh = $voice.GetInstalledVoices() | Where-Object {
        $_.Enabled -and $_.VoiceInfo.Culture.TwoLetterISOLanguageName -eq 'zh'
    } | Select-Object -First 1
    if (-not $zh) { exit 12 }
    $voice.SelectVoice($zh.VoiceInfo.Name)
    $voice.Rate = 1
    $format = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(22050, 'Sixteen', 'Mono')
    $folder = $env:YINGGE_SPEECH_WORK
    $lines = [System.IO.File]::ReadAllText([System.IO.Path]::Combine($folder,'lines.json')) | ConvertFrom-Json
    foreach ($row in $lines) {
        if ($row.text) {
            $out = [System.IO.Path]::Combine($folder, ([string]$row.index + '.wav'))
            $voice.SetOutputToWaveFile($out, $format)
            $voice.Speak([string]$row.text)
            $voice.SetOutputToNull()
        }
    }
} finally { $voice.Dispose() }
"""


def synthesize(store, payload):
    if os.name != "nt":
        raise Problem(422, "本机配音需要 Windows 中文语音。也可以导入自己的录音。")
    shots = payload.get("shots") if isinstance(payload, dict) else None
    if not isinstance(shots, list) or not 1 <= len(shots) <= 400:
        raise Problem(400, "请选择一个包含 1 至 400 个镜头的剧集。")
    lines, frames = [], []
    for i, shot in enumerate(shots):
        text = shot.get("dialogue", "") if isinstance(shot, dict) else None
        sec = shot.get("duration") if isinstance(shot, dict) else None
        if not isinstance(text, str) or len(text) > 2000:
            raise Problem(400, f"请缩短第 {i + 1} 镜的台词。")
        if isinstance(sec, bool) or not isinstance(sec, (float, int)) or not math.isfinite(sec) or not 0.5 <= sec <= 120:
            raise Problem(400, f"请为第 {i + 1} 镜设定 0.5 到 120 秒的时长。")
        lines.append({"index": i, "text": text.strip()})
        frames.append(round(sec * SAMPLE_RATE))
    if not any(line["text"] for line in lines):
        raise Problem(400, "先在分镜中至少填写一句台词。")
    if sum(frames) > SAMPLE_RATE * 1200 or sum(len(l["text"]) for l in lines) > 16000:
        raise Problem(400, "请将配音分为 20 分钟以内的短集。")
    if not SPEECH_LOCK.acquire(blocking=False):
        raise Problem(409, "本机正在合成另一段配音，请稍后再试。")
    try:
        host = Path(os.environ["SystemRoot"]) / "System32/WindowsPowerShell/v1.0/powershell.exe"
        with tempfile.TemporaryDirectory(prefix="yingge-voice-") as folder:
            root = Path(folder)
            (root / "lines.json").write_text(json.dumps(lines, ensure_ascii=False), encoding="utf-8")
            command = base64.b64encode(SYNTH.encode("utf-16le")).decode("ascii")
            try:
                run = subprocess.run([str(host), "-NoProfile", "-NonInteractive", "-EncodedCommand", command],
                                     env={**os.environ, "YINGGE_SPEECH_WORK": folder}, timeout=150,
                                     capture_output=True, creationflags=subprocess.CREATE_NO_WINDOW)
            except (OSError, subprocess.TimeoutExpired):
                raise Problem(422, "系统语音未能完成合成。可缩短本集或导入录音。") from None
            if run.returncode == 12:
                raise Problem(422, "这台电脑缺少中文桌面语音。请安装 Windows 中文语音包或导入录音。")
            if run.returncode != 0:
                raise Problem(422, "Windows 桌面语音不可用。可以导入录音作为本集音轨。")
            result = root / "episode.wav"
            with wave.open(str(result), "wb") as track:
                track.setparams((1, 2, SAMPLE_RATE, 0, "NONE", "not compressed"))
                for line, length in zip(lines, frames):
                    data = b""
                    if line["text"]:
                        with wave.open(str(root / f"{line['index']}.wav"), "rb") as part:
                            data = part.readframes(part.getnframes())
                        if len(data) > 2 * length:
                            needed = math.ceil(len(data) / (2 * SAMPLE_RATE))
                            raise Problem(422, f"第 {line['index'] + 1} 镜的台词至少需要 {needed} 秒。请延长镜头或缩短台词。")
                    track.writeframesraw(data)
                    track.writeframesraw(bytes(length * 2 - len(data)))
            with result.open("rb") as stream:
                return store.upload(stream, "audio/wav")
    finally:
        SPEECH_LOCK.release()
