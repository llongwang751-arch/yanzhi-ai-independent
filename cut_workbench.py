"""Native source/destination selection and original-stream episode export."""
import bisect
import json
import math
import os
import re
import shutil
import subprocess
import tempfile
import threading
import uuid
from pathlib import Path

from studio_store import Problem, atomic_write


_PICKER_HEADER = r"""
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Windows.Forms
[System.Windows.Forms.Application]::EnableVisualStyles()
$owner = New-Object System.Windows.Forms.Form
$owner.ShowInTaskbar = $false
$owner.Opacity = 0
$owner.TopMost = $true
$owner.Show()
"""
_FILE_PICKER = r"""
$dlg = New-Object System.Windows.Forms.OpenFileDialog
$dlg.Title = '选择要切割的视频'
$dlg.Filter = 'Video|*.mp4;*.mov;*.mkv;*.avi;*.webm'
$dlg.Multiselect = $true
$out = @()
if ($dlg.ShowDialog($owner) -eq 'OK') { $out = @($dlg.FileNames) }
[Console]::Write((ConvertTo-Json -Compress -InputObject $out))
"""
_FOLDER_PICKER = r"""
$dlg = New-Object System.Windows.Forms.FolderBrowserDialog
$dlg.Description = '选择切割视频的输出文件夹'
if ($env:YZ_CUT_START) { $dlg.SelectedPath = $env:YZ_CUT_START }
$out = @()
if ($dlg.ShowDialog($owner) -eq 'OK') { $out = @($dlg.SelectedPath) }
[Console]::Write((ConvertTo-Json -Compress -InputObject $out))
"""


def native_pick(kind, initial=""):
    """The chosen filesystem paths come only from the OS dialog."""
    if os.name != "nt":
        raise Problem(409, "当前系统未提供 Windows 文件选择器，可使用浏览器精确切片。")
    import base64
    script = _PICKER_HEADER + (_FILE_PICKER if kind == "files" else _FOLDER_PICKER) + "\n$dlg.Dispose(); $owner.Dispose()"
    powershell = Path(os.environ["SystemRoot"]) / "System32/WindowsPowerShell/v1.0/powershell.exe"
    args = [str(powershell), "-NoProfile", "-NonInteractive", "-STA", "-WindowStyle", "Hidden",
            "-EncodedCommand", base64.b64encode(script.encode("utf-16-le")).decode("ascii")]
    try:
        r = subprocess.run(args, capture_output=True, stdin=subprocess.DEVNULL, timeout=900,
                           env={**os.environ, "YZ_CUT_START": initial}, creationflags=subprocess.CREATE_NO_WINDOW)
        if r.returncode:
            raise ValueError("picker")
        paths = json.loads(r.stdout.decode("utf-8-sig"))
        return [Path(p).resolve() for p in paths]
    except (OSError, ValueError, subprocess.TimeoutExpired) as e:
        raise Problem(422, "未能使用 Windows 文件选择器，请重试。") from e


def selected_directory(store):
    saved = store.folder / "cut-output.json"
    try:
        path = Path(json.loads(saved.read_text("utf8"))["directory"])
        return path if path.is_absolute() and path.is_dir() else None
    except (OSError, ValueError, KeyError, TypeError):
        return None


_init_lock = threading.Lock()


def runtime(server):
    with _init_lock:
        if not hasattr(server, "native_cut"):
            server.native_cut = {"sources": {}, "guard": threading.Lock(), "busy": threading.Lock()}
        return server.native_cut


def selected_files(body, state):
    ids = body.get("sourcePaths")
    if not isinstance(ids, list) or not 1 <= len(ids) <= 100 or not all(isinstance(k, str) for k in ids):
        raise Problem(400, "请选择 1 至 100 个原片。")
    with state["guard"]:
        paths = [state["sources"].get(k) for k in ids]
    if any(not p or not p.is_file() for p in paths):
        raise Problem(409, "部分原片已移动或选择已失效，请重新选择。")
    return paths


def number(value, min_value, max_value, label, whole=False):
    if (type(value) not in (int, float) or not math.isfinite(value)
            or not min_value <= value <= max_value or whole and int(value) != value):
        raise Problem(400, f"请检查{label}。")
    return int(value) if whole else value


def options(body):
    first = number(body.get("startEpisode"), 1, 999999, "起始集数", True)
    minimum = number(body.get("minimumDuration"), 1, 86400, "最低时长", True)
    window = number(body.get("naturalWindowSeconds", 10), 0, 120, "气口顺延时长")
    raw = body.get("rules")
    if not isinstance(raw, list) or not 1 <= len(raw) <= 100:
        raise Problem(400, "请设置 1 至 100 个切割规则。")
    result = []
    for item in raw:
        if not isinstance(item, dict) or item.get("unit") not in ("minute", "second"):
            raise Problem(400, "时长单位无效。")
        start = number(item.get("startEpisode"), 1, 999999, "规则起始集数", True)
        end = number(item.get("endEpisode"), 0, 999999, "规则结束集数", True) or 999999
        seconds = number(item.get("duration"), 1, 86400, "规则时长") * (60 if item["unit"] == "minute" else 1)
        result.append((start, end, max(minimum, seconds)))
    result.sort()
    last = 0
    for start, end, _ in result:
        if start <= last or end < start:
            raise Problem(400, "切割规则的集数范围不能重叠，结束集数不能早于起始集数。")
        last = end
    return first, minimum, result, body.get("naturalCut", True) is not False, window


def read_index(engine, args, audio):
    """Read keyframe PTS and silence intervals without touching the source media."""
    flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    base = [engine, "-hide_banner", "-nostdin", "-nostats", "-protocol_whitelist", "file,pipe"]
    def scan(parts, consume):
        with tempfile.TemporaryFile() as log:
            proc = subprocess.run(base + parts, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                                  stderr=log, timeout=7200, creationflags=flags)
            if proc.returncode:
                raise Problem(422, "无法读取视频索引或分析音轨，请检查原片。")
            log.seek(0)
            for line in log:
                consume(line)
    keys = []
    def video(line):
        m = re.search(rb"\bpts_time:\s*([\d.eE+-]+)", line)
        if m:
            keys.append(float(m[1]))
    scan(["-skip_frame", "nokey", *args, "-map", "0:v:0", "-vf", "showinfo", "-an", "-fps_mode", "passthrough", "-f", "null", "-"], video)
    if not keys:
        raise Problem(422, "原片没有可用于无损剪切的视频关键帧。")
    if not audio:
        return sorted(set(keys)), []
    starts, ends = [], []
    def silence(line):
        for mark, value in re.findall(rb"silence_(start|end):\s*([\d.eE+-]+)", line):
            (starts if mark == b"start" else ends).append(float(value))
    scan([*args, "-map", "0:a:0", "-vn", "-af", "silencedetect=noise=-35dB:d=0.4",
          "-f", "null", "-"], silence)
    intervals = [(a + .15, b - .15) for a, b in zip(starts, ends) if b-a >= .4]
    return sorted(set(keys)), intervals


def plan(total, first, minimum, rules, keys, intervals, natural, window):
    if natural:
        quiet, i = [], 0
        for key in keys:
            while i < len(intervals) and intervals[i][1] < key:
                i += 1
            if i < len(intervals) and intervals[i][0] <= key <= intervals[i][1]:
                quiet.append(key)
        keys = quiet
    begin, index, rows = 0., first, []
    while begin < total - .01:
        target = min(total, begin + next((dur for lo, hi, dur in rules if lo <= index <= hi), minimum))
        pos = bisect.bisect_left(keys, target - 1e-6)
        end = keys[pos] if pos < len(keys) and target < total else total
        no_pause = natural and pos == len(keys) and total - target >= minimum
        if total-end < minimum - .005:
            end = total
        rows.append(dict(index=index, start=begin, end=end, duration=end-begin, noSafePause=no_pause,
                         naturalAdjusted=natural and end < total and end > target + .001,
                         naturalWindowExceeded=natural and end < total and end > target + window + .001))
        begin, index = end, index + 1
        if len(rows) > 1000:
            raise Problem(422, "分集超过 1000 集，请增加目标时长或分批处理。")
    return rows


def safe_prefix(value):
    value = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", str(value))[:80].strip(" .")
    return value or "视频"


def export(request, body, paths, state, engine, probe, split):
    first, minimum, rules, natural, window = options(body)
    out = selected_directory(request.server.store)
    if not out or body.get("outputDirectory") != str(out):
        raise Problem(409, "请重新选择输出文件夹。")
    if not state["busy"].acquire(blocking=False):
        raise Problem(409, "已有切割任务正在处理，请等待完成。")
    try:
        readings = [probe(engine, path, path.suffix[1:].lower()) for path in paths]
        if any(signature != readings[0][1] for _, signature in readings[1:]):
            raise Problem(422, "原片的视频、音轨或时间基准不同，无法无损串接。可用浏览器精确切片。")
        total = sum(r[0] for r in readings)
        natural = natural and any(x.startswith("Audio:") for x in readings[0][1])
        prefix = safe_prefix(body.get("prefix") or paths[0].stem)
        with tempfile.TemporaryDirectory(prefix=".yanzhi-split-", dir=out) as temporary:
            temp = Path(temporary)
            concat = temp / "sources.ffconcat"
            quoted = [p.as_posix().replace("'", "'\\''") for p in paths]
            concat.write_text("ffconcat version 1.0\n" + "".join(f"file '{p}'\n" for p in quoted), "utf8")
            args = ["-safe", "0", "-format_whitelist", "concat,mov,matroska,webm,avi", "-f", "concat", "-i", str(concat)]
            keys, intervals = read_index(engine, args, natural)
            rows = plan(total, first, minimum, rules, keys, intervals, natural, window)
            for row in rows:
                row["name"] = f"{prefix}-第{row['index']}集.mp4"
                if (out / row["name"]).exists():
                    raise Problem(409, f"文件已存在：{row['name']}，请更换前缀或输出文件夹。")
            # The segment muxer measures its schedule from the first video packet.
            # AAC priming can move that packet past zero on the concatenated timeline.
            cut_times = [row["end"] - keys[0] for row in rows[:-1]]
            files, _ = split(engine, paths[0], "mp4", minimum, temp, input_args=args,
                             planned_times=cut_times)
            if len(files) != len(rows):
                raise Problem(422, "输出段数与关键帧索引不一致。请使用浏览器精确切片。")
            created = []
            try:
                for row, source in zip(rows, files):
                    dest = out / row["name"]
                    # Both files are on the selected volume. Never replace an existing output.
                    try:
                        os.link(source, dest)
                        created.append(dest)
                    except FileExistsError:
                        raise Problem(409, f"文件已存在：{dest.name}") from None
                    except OSError:
                        with source.open("rb") as inp, dest.open("xb") as out_file:
                            created.append(dest)
                            shutil.copyfileobj(inp, out_file, length=1024**2)
            except Exception:
                for p in created:
                    p.unlink(missing_ok=True)
                raise
        warnings = []
        if any(r["noSafePause"] for r in rows):
            warnings.append("后续气口没有可用原片关键帧，余下内容已完整保留。")
        if any(r["naturalWindowExceeded"] for r in rows):
            warnings.append("部分切点顺延至设定窗口之后的安全气口。")
        return {"segments": rows, "outputDirectory": str(out), "prefix": prefix, "duration": total,
                "warnings": warnings, "naturalAdjustments": sum(r["naturalAdjusted"] for r in rows)}
    finally:
        state["busy"].release()


def handle(request, path, engine, probe, split):
    state = runtime(request.server)
    store = request.server.store
    if path == "/api/cut/workbench-output" and request.command == "GET":
        output = selected_directory(store)
        request.json_response({"path": str(output) if output else ""})
        return True
    if request.command != "POST":
        raise Problem(405, "该操作需要 POST 请求。")
    body = request.body_json()
    if not isinstance(body, dict):
        raise Problem(400, "请求无效。")
    if path == "/api/cut/pick-output":
        current = selected_directory(store)
        chosen = native_pick("folder", str(current) if current else "")
        if chosen and chosen[0].is_dir():
            output = str(chosen[0])
            atomic_write(store.folder / "cut-output.json", json.dumps({"directory":output}, ensure_ascii=False).encode())
            value = {"path":output}
        else:
            value = {"canceled":True}
    elif path == "/api/cut/pick-files":
        picked = native_pick("files")
        if len(picked) > 100:
            raise Problem(400, "每次最多选择 100 个原片。")
        ids = []
        with state["guard"]:
            known = {p:k for k,p in state["sources"].items()}
            for file in picked:
                if file.suffix.lower() not in (".mp4",".mov",".mkv",".avi",".webm") or not file.is_file():
                    raise Problem(400, "请选择支持的视频文件。")
                key = known.get(file) or f"{uuid.uuid4().hex}/{file.name}"
                state["sources"][key] = file
                ids.append(key)
        value = {"paths": ids, "canceled": not ids}
    else:
        if not engine:
            raise Problem(409, "未找到 FFmpeg，可使用浏览器精确切片。")
        files = selected_files(body, state)
        if path == "/api/cut/workbench-probe":
            durations = [probe(engine, p, p.suffix[1:].lower())[0] for p in files]
            value = {"sourceName":files[0].name, "durations":durations, "duration":sum(durations)}
        else:
            try:
                value = export(request, body, files, state, engine, probe, split)
            except (OSError, subprocess.TimeoutExpired) as e:
                raise Problem(422, "切割失败，请检查原片、输出目录写权限或可用空间。") from e
    request.json_response(value)
    return True
