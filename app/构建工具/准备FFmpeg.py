"""Prepare the exact Windows FFmpeg binary used in this release."""
from pathlib import Path
from urllib.request import urlopen
import hashlib
import shutil
import tempfile
import zipfile

WHEEL_URL = "https://files.pythonhosted.org/packages/d9/07/73b19acba7237928a8199c5526d9370b842bf51db457c4cbe835d7d2b9cd/imageio_ffmpeg-0.8.2-py3-none-win_amd64.whl"
WHEEL_SHA256 = "c5d528e1daa9c17c71d7a600c31e1a0983ca739a20dd014159b2b7431b0b1ea7"
FFMPEG_SHA256 = "3256173f3f8bffd7df12227c68adf68025edb1832273a9530688a7bb1ed8edec"

def sha256(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()

def main():
    dest = Path(__file__).resolve().parents[1] / "engines" / "ffmpeg.exe"
    if dest.exists():
        if sha256(dest) != FFMPEG_SHA256:
            raise SystemExit("现有 ffmpeg.exe 的校验值与发行版不同，请先移出此文件。")
        print("FFmpeg 已就绪")
        return
    with tempfile.TemporaryDirectory(dir=dest.parent) as work:
        wheel = Path(work) / "imageio-ffmpeg.whl"
        with urlopen(WHEEL_URL, timeout=90) as response, wheel.open("wb") as out:
            shutil.copyfileobj(response, out)
        if sha256(wheel) != WHEEL_SHA256:
            raise ValueError("FFmpeg wheel SHA-256 验证失败")
        with zipfile.ZipFile(wheel) as archive:
            entries = [n for n in archive.namelist() if n.startswith("imageio_ffmpeg/binaries/") and n.lower().endswith(".exe")]
            if len(entries) != 1:
                raise ValueError("未找到唯一的 FFmpeg 可执行文件")
            extracted = Path(work) / "ffmpeg.exe"
            with archive.open(entries[0]) as stream, extracted.open("wb") as out:
                shutil.copyfileobj(stream, out)
        if sha256(extracted) != FFMPEG_SHA256:
            raise ValueError("FFmpeg SHA-256 验证失败")
        extracted.replace(dest)
    print("FFmpeg 已就绪")

if __name__ == "__main__":
    main()
