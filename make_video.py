#!/usr/bin/env python3
"""Turn a song plus timed lyrics into a lyric video (MP4)."""
import argparse, random, re, shutil, subprocess, sys, tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFont, ImageOps

LINE = re.compile(r"^\[?(\d+):(\d{1,2}(?:\.\d+)?)\]?\s*(.*)$")

def read_lyrics(path):
    out = []
    for raw in Path(path).read_text(encoding="utf-8-sig").splitlines():
        m = LINE.match(raw.strip())
        if m:
            out.append((int(m[1]) * 60 + float(m[2]), m[3]))
    if not out:
        sys.exit("No timed lines found. Use the form: 0:12 Your line")
    return sorted(out, key=lambda x: x[0])

def duration(song):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                        "-of", "csv=p=0", song], capture_output=True, text=True, check=True)
    return float(r.stdout)

def background(size, image):
    if image:
        img = ImageOps.fit(Image.open(image).convert("RGB"), size)
        return ImageEnhance.Brightness(img).enhance(0.45)
    w, h = size
    grad = Image.new("RGB", (1, h))
    for y in range(h):
        t = y / h
        grad.putpixel((0, y), (int(20 + 60 * t), 18, int(60 + 40 * (1 - t))))
    img = grad.resize(size)
    d, rng = ImageDraw.Draw(img), random.Random(7)
    for _ in range(140):
        x, y, r = rng.randrange(w), rng.randrange(h), rng.choice([1, 2, 3])
        d.ellipse((x - r, y - r, x + r, y + r), fill=(200, 200, 235))
    return img

def load_font(path, size):
    for name in [path, "DejaVuSans-Bold.ttf", "arialbd.ttf", "Arial Bold.ttf"]:
        if name:
            try:
                return ImageFont.truetype(name, size)
            except OSError:
                pass
    sys.exit("No font found. Pass one with --font path/to/font.ttf")

def wrap(draw, text, font, width):
    lines, cur = [], ""
    for word in text.split():
        test = f"{cur} {word}".strip()
        if draw.textlength(test, font=font) <= width or not cur:
            cur = test
        else:
            lines.append(cur)
            cur = word
    return "\n".join(lines + [cur])

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("song")
    p.add_argument("lyrics")
    p.add_argument("-o", "--output", default="lyric_video.mp4")
    p.add_argument("--background", help="your own image")
    p.add_argument("--font", help=".ttf file (needed for Hindi, Urdu, etc.)")
    p.add_argument("--vertical", action="store_true", help="1080x1920")
    a = p.parse_args()
    if not (shutil.which("ffmpeg") and shutil.which("ffprobe")):
        sys.exit("Install ffmpeg first.")

    size = (1080, 1920) if a.vertical else (1920, 1080)
    total = duration(a.song)
    cues = [(t, s) for t, s in read_lyrics(a.lyrics) if t < total]
    if not cues or cues[0][0] > 0:
        cues.insert(0, (0.0, ""))
    base, font = background(size, a.background), load_font(a.font, 76)

    with tempfile.TemporaryDirectory() as tmp:
        entries = []
        for i, (start, text) in enumerate(cues):
            end = cues[i + 1][0] if i + 1 < len(cues) else total
            if end <= start:
                continue
            img = base.copy()
            if text:
                d = ImageDraw.Draw(img)
                d.multiline_text((size[0] / 2, size[1] / 2), wrap(d, text, font, size[0] * 0.8),
                                 font=font, fill="white", anchor="mm", align="center",
                                 spacing=24, stroke_width=3, stroke_fill="black")
            name = f"{i:04}.png"
            img.save(Path(tmp, name))
            entries += [f"file '{name}'", f"duration {end - start:.3f}"]
        entries.append(entries[-2])  # concat demuxer needs the last frame twice
        listing = Path(tmp, "frames.txt")
        listing.write_text("\n".join(entries))
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0",
                        "-i", str(listing), "-i", a.song, "-map", "0:v", "-map", "1:a",
                        "-vf", "fps=30,format=yuv420p", "-c:v", "libx264", "-c:a", "aac",
                        "-t", f"{total:.3f}", a.output], check=True)
    print("Saved", a.output)

if __name__ == "__main__":
    main()
