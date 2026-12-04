"""Fit existing Zenith artwork inside Android adaptive icon masks, without stretching."""
from pathlib import Path
from math import hypot
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
RES = ROOT / "android/app/src/main/res"
logo = Image.open(ROOT / "public/brand/zenith-fitness-logo.png").convert("RGBA")
logo = logo.crop(logo.getchannel("A").getbbox())
cx, cy = logo.width / 2, logo.height / 2
alpha = logo.getchannel("A")
radius = max(hypot(x - cx, y - cy) for y in range(logo.height) for x in range(logo.width) if alpha.getpixel((x, y)) > 8)
background = (7, 17, 14, 255)


def artwork(size, safe_radius, rounded=False, transparent=False):
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0) if transparent or rounded else background)
    if rounded:
        ImageDraw.Draw(canvas).ellipse((0, 0, size - 1, size - 1), fill=background)
    scale = safe_radius / radius
    image = logo.resize((round(logo.width * scale), round(logo.height * scale)), Image.Resampling.LANCZOS)
    canvas.alpha_composite(image, ((size - image.width) // 2, (size - image.height) // 2))
    return canvas


for name, density in [("mdpi", 1), ("hdpi", 1.5), ("xhdpi", 2), ("xxhdpi", 3), ("xxxhdpi", 4)]:
    folder = RES / f"mipmap-{name}"
    # Adaptive layers use a 108dp canvas. Keep all visible pixels within a 60dp
    # circle, inside Android's 66dp guaranteed safe zone, for every launcher mask.
    artwork(round(108 * density), 30 * density, transparent=True).save(folder / "ic_launcher_foreground.png")
    size = round(48 * density)
    artwork(size, 0.42 * size).save(folder / "ic_launcher.png")
    artwork(size, 0.42 * size, rounded=True).save(folder / "ic_launcher_round.png")

# Preview the actual 72dp launcher viewport with common masks.
layer = Image.open(RES / "mipmap-xxxhdpi/ic_launcher_foreground.png")
viewport = Image.new("RGBA", (432, 432), background)
viewport.alpha_composite(layer)
viewport = viewport.crop((72, 72, 360, 360))
preview = Image.new("RGB", (576, 288), (235, 235, 235))
for x, rounded in [(0, False), (288, True)]:
    mask = Image.new("L", (288, 288), 0)
    draw = ImageDraw.Draw(mask)
    if rounded:
        draw.rounded_rectangle((0, 0, 287, 287), radius=65, fill=255)
    else:
        draw.ellipse((0, 0, 287, 287), fill=255)
    preview.paste(viewport, (x, 0), mask)
output = ROOT / "output/play-release"
output.mkdir(parents=True, exist_ok=True)
preview.save(output / "android-icon-mask-preview.png")
print("Generated launcher icons for five Android densities and circle/squircle previews.")
