"""Local, keyframe-aligned stream-copy cuts for the optional FFmpeg engine."""
import math
import json
import os
import re
import shutil
import subprocess
import tempfile
import time
import uuid
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from studio_store import Problem


FORMATS = {"mp4": "mov", "mov": "mov", "mkv": "matroska", "webm": "matroska", "avi": "avi"}
JOB_NAME = re.compile(r"[0-9a-f]{32}\Z")
RESULT_NAME = re.compile(r"clip-[0-9]{5}\.(?:mp4|mov|mkv|webm|avi)\Z")


def ffmpeg_executable():
    configured = os.environ.get("YANZHI_FFMPEG") or os.environ.get("YINGGE_FFMPEG")
    if configured and Path(configured).is_file():
        return configured
    bundled = Path(__file__).resolve().parent / "engines" / "ffmpeg.exe"
    if bundled.is_file():
        return str(bundled)
    on_path = shutil.which("ffmpeg")
    if on_path:
        return on_path
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except (ImportError, RuntimeError, OSError):
        pass
    return None


def silence_boundaries(engine, source, extension, seconds, wait):
    """Find the first usable pause inside each segment's allowed end window."""
    args = [engine, "-hide_banner", "-nostats", "-nostdin", "-progress", "pipe:1",
            "-protocol_whitelist", "file,pipe", "-f", FORMATS[extension], "-i", str(source),
            "-map", "0:a:0", "-vn", "-af", "silencedetect=noise=-35dB:d=0.32",
            "-f", "null", "-"]
    scan = subprocess.run(args, stdin=subprocess.DEVNULL, capture_output=True, timeout=600,
                          creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if scan.returncode:
        return [], 0
    progress = re.findall(rb"(?m)^out_time_(?:ms|us)=(\d+)", scan.stdout)
    timing = re.search(rb"Duration:\s*(\d+):(\d+):([.\d]+)", scan.stderr)
    if timing:
        total = int(timing[1]) * 3600 + int(timing[2]) * 60 + float(timing[3])
    elif progress:
        total = int(progress[-1]) / 1_000_000
    else:
        return [], 0
    spans = [(float(a), float(b)) for a,b in re.findall(
        rb"silence_start:\s*([.\d]+)[^\n]*\n[^\n]*silence_end:\s*([.\d]+)", scan.stderr)]
    if not spans:
        return [], 0
    boundaries, count, index, start = [], 0, 0, 0.0
    while start + seconds < total - 0.1:
        target = start + seconds
        while index < len(spans) and spans[index][1] < target:
            index += 1
        boundary = target
        if index < len(spans):
            begin, end = spans[index]
            if begin <= target + wait:
                boundary = min(max(begin + 0.08, target), end)
                count += 1
        if boundary >= total - 0.1:
            break
        boundaries.append(f"{boundary:.3f}")
        start = boundary
        # Windows CreateProcess limits a command line to 32,767 characters.
        if len(boundaries) > 2000:
            return [], 0
    return boundaries, count


def split_file(engine, source, extension, seconds, directory, pause_wait=0,
               input_args=None, planned_times=None, count=0):
    boundaries = []
    if pause_wait and planned_times is None:
        try:
            boundaries, count = silence_boundaries(engine, source, extension, seconds, pause_wait)
        except (OSError, subprocess.TimeoutExpired):
            raise Problem(422, "静音分析超时，可关闭气口优先后重新切片。") from None
    timing = (["-segment_times", ",".join(boundaries)] if count and boundaries
              else ["-segment_time", str(seconds)])
    if planned_times is not None:
        timing = (["-segment_time_delta", "0.001", "-segment_times", ",".join(f"{n:.6f}" for n in planned_times)]
                  if planned_times else ["-segment_time", "99999999"])
    command = [
        engine, "-hide_banner", "-loglevel", "error", "-nostdin",
        "-protocol_whitelist", "file,pipe", *(input_args or ["-f", FORMATS[extension], "-i", str(source)]),
        "-map", "0:v:0", "-map", "0:a?", "-c", "copy",
        "-f", "segment", *timing, "-reset_timestamps", "1",
        "-avoid_negative_ts", "make_zero", "clip-%05d." + extension,
    ]
    try:
        proc = subprocess.run(command, cwd=directory, stdin=subprocess.DEVNULL,
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                              timeout=900, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except (OSError, subprocess.TimeoutExpired):
        raise Problem(422, "本机切片引擎无法完成处理。请检查视频或改用浏览器切片。") from None
    files = sorted(directory.glob("clip-*"))
    if proc.returncode or not files or any(not f.stat().st_size for f in files):
        raise Problem(422, "原片无法按关键帧切割。可使用浏览器精确切片模式。")
    return files, count


def _integer(value, low, high):
    return type(value) is int and low <= value <= high


def _probe_streams(engine, source, ext):
    command = [engine, "-hide_banner", "-nostdin", "-protocol_whitelist", "file,pipe",
               "-f", FORMATS[ext], "-i", str(source)]
    job = subprocess.run(command, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                         stderr=subprocess.PIPE, timeout=30, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    text = job.stderr.decode("utf-8", errors="replace")
    timing = re.search(r"Duration:\s*(\d+):(\d+):([.\d]+)", text)
    # Concat demuxing reuses the first source's stream layout and time bases.
    # Ignore bit rates and stream metadata when comparing the decoder descriptions.
    streams = [re.sub(r",\s*\d+\s*(?:kb|Mb)/s", "", line).strip()
               for line in re.findall(r"Stream #0:\d+[^\r\n]*?: ((?:Audio|Video|Subtitle|Data):[^\r\n]*)", text)]
    streams = [re.sub(r"\s*\((?:default|forced)\)", "", line) for line in streams]
    if not timing or not any(line.startswith("Video:") for line in streams):
        raise Problem(422, "无法确定原片视频时长或编码。请使用浏览器精确切片。")
    duration = int(timing[1]) * 3600 + int(timing[2]) * 60 + float(timing[3])
    return duration, streams


def _planned_input(request, engine, temp, dest):
    # One bounded manifest followed by the unmodified files in their chosen order.
    with request.body_file(2 * 1024**3) as stream:
        head = stream.read(4)
        n = int.from_bytes(head, "little")
        if len(head) != 4 or not 1 <= n <= 65536:
            raise Problem(400, "切割清单无效。")
        try:
            meta = json.loads(stream.read(n))
        except (UnicodeDecodeError, ValueError):
            raise Problem(400, "切割清单格式错误。") from None
        if not isinstance(meta, dict):
            raise Problem(400, "切割清单格式错误。")
        entries, rules = meta.get("files"), meta.get("rules", [])
        first, seconds, wait = meta.get("first"), meta.get("seconds"), meta.get("wait", 0)
        if not (_integer(first, 1, 99999) and _integer(seconds, 1, 86400) and _integer(wait, 0, 120)):
            raise Problem(400, "请检查起始集数、目标时长和停顿范围。")
        if not isinstance(entries, list) or not 1 <= len(entries) <= 100:
            raise Problem(400, "每次可选择 1 至 100 个原片。")
        if not isinstance(rules, list) or len(rules) > 100:
            raise Problem(400, "分集时长范围数量无效。")
        last = first - 1
        for rule in rules:
            if not (isinstance(rule, dict) and _integer(rule.get("from"), last + 1, 999999)
                    and _integer(rule.get("to"), rule["from"], 999999) and _integer(rule.get("seconds"), 1, 86400)):
                raise Problem(400, "分集范围需要按集数排列且不能重叠。")
            last = rule["to"]
        files, length, signature = [], 0.0, None
        for i, row in enumerate(entries):
            if (not isinstance(row, dict) or row.get("ext") not in tuple(FORMATS)
                    or not _integer(row.get("bytes"), 1, 2 * 1024**3)):
                raise Problem(400, "原片格式或大小无效。")
            ext = row["ext"]
            source = temp / f"source-{i:03d}.{ext}"
            left = row["bytes"]
            with source.open("wb") as out:
                while left:
                    data = stream.read(min(1024**2, left))
                    if not data:
                        raise Problem(400, "原片没有上传完整。")
                    out.write(data)
                    left -= len(data)
            duration, codecs = _probe_streams(engine, source, ext)
            if signature is not None and signature != codecs:
                raise Problem(422, "原片的视频、音轨或时间基准不同，无法无损串接。请选择浏览器精确切片。")
            signature = codecs
            length += duration
            files.append(source)
        if stream.read(1):
            raise Problem(400, "原片大小与清单不一致。")
    concat = temp / "sources.ffconcat"
    concat.write_text("ffconcat version 1.0\n" + "".join(f"file '{f.name}'\n" for f in files), encoding="ascii")
    input_args = ["-safe", "1", "-format_whitelist", "concat,mov,matroska,webm,avi", "-f", "concat", "-i", str(concat)]
    pauses = []
    if wait and any(line.startswith("Audio:") for line in signature):
        proc = subprocess.run([engine, "-hide_banner", "-nostats", "-nostdin", "-protocol_whitelist", "file,pipe",
                               *input_args, "-map", "0:a:0", "-vn", "-af", "silencedetect=noise=-35dB:d=0.32",
                               "-f", "null", "-"], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, timeout=900,
                              creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        if not proc.returncode:
            pauses = [(float(a), float(b)) for a,b in re.findall(
                rb"silence_start:\s*([.\d]+)[^\n]*\n[^\n]*silence_end:\s*([.\d]+)", proc.stderr)]
    start, idx, matched, targets = 0.0, 0, 0, []
    while start < length:
        number = first + len(targets)
        target = start + next((r["seconds"] for r in rules if r["from"] <= number <= r["to"]), seconds)
        while idx < len(pauses) and pauses[idx][1] < target:
            idx += 1
        if idx < len(pauses) and pauses[idx][0] <= target + wait:
            target = min(max(pauses[idx][0] + 0.08, target), pauses[idx][1])
            matched += 1
        if target >= length - 0.1:
            break
        targets.append(target)
        start = target
        if len(targets) >= 2000:
            raise Problem(422, "分集超过 2000 段，请增加每集时长。")
    ext = files[0].suffix[1:]
    clips, count = split_file(engine, files[0], ext, seconds, dest, input_args=input_args,
                              planned_times=targets, count=matched)
    return clips, count


def handle_cut(request):
    url = urlsplit(request.path)
    path = url.path
    engine = ffmpeg_executable()
    if path in {"/api/cut/pick-files", "/api/cut/pick-output", "/api/cut/workbench-probe",
                "/api/cut/workbench-output", "/api/cut/workbench-start"}:
        from cut_workbench import handle
        return handle(request, path, engine, _probe_streams, split_file)
    base = request.server.store.folder / "cut-cache"
    if request.command == "GET" and path == "/api/cut/engine":
        request.json_response({"streamCopy": bool(engine)})
        return True
    if request.command == "POST" and path in ("/api/cut/split", "/api/cut/planned"):
        if not engine:
            raise Problem(409, "此电脑可使用浏览器切片模式。")
        fields = parse_qs(url.query)
        ext = fields.get("ext", [""])[0].lower()
        try:
            seconds = float(fields.get("seconds", [""])[0])
            pause_wait = float(fields.get("wait", ["0"])[0])
        except ValueError:
            seconds, pause_wait = 0, 0
        if path == "/api/cut/split" and (ext not in FORMATS or not math.isfinite(seconds) or not 1 <= seconds <= 86400):
            raise Problem(400, "请选择支持的视频格式和 1 至 86400 秒的分段时长。")
        if not math.isfinite(pause_wait) or not 0 <= pause_wait <= 120:
            raise Problem(400, "气口顺延时长需要在 0 至 120 秒之间。")
        base.mkdir(parents=True, exist_ok=True)
        for old in base.iterdir():
            if old.is_dir() and JOB_NAME.fullmatch(old.name) and not old.is_symlink():
                try:
                    if old.stat().st_mtime < time.time() - 86400:
                        shutil.rmtree(old)
                except OSError:
                    pass
        job = uuid.uuid4().hex
        dest = base / job
        dest.mkdir()
        try:
            with tempfile.TemporaryDirectory(dir=base) as temp:
                if path == "/api/cut/planned":
                    try:
                        clips, pauses = _planned_input(request, engine, Path(temp), dest)
                    except (OSError, subprocess.TimeoutExpired):
                        raise Problem(422, "读取或串接原片失败，请检查文件或使用浏览器精确切片。") from None
                else:
                    source = Path(temp) / ("source." + ext)
                    with request.body_file(2 * 1024**3) as stream, source.open("wb") as output:
                        shutil.copyfileobj(stream, output, length=1024**2)
                    clips, pauses = split_file(engine, source, ext, seconds, dest, pause_wait)
            files = [{"url": f"/api/cut/files/{job}/{f.name}", "bytes": f.stat().st_size} for f in clips]
            request.json_response({"files": files, "pauseBoundaries": pauses})
        except Exception:
            shutil.rmtree(dest, ignore_errors=True)
            raise
        return True
    if request.command == "GET":
        match = re.fullmatch(r"/api/cut/files/([0-9a-f]{32})/([^/]+)", path)
        if match and RESULT_NAME.fullmatch(match[2]):
            file = base / match[1] / match[2]
            if file.is_file():
                request.reply_file(file)
                return True
    raise Problem(404, "找不到这段视频，请重新切片。")
