"""Bundle a private pad pack, playback code and soundtracks into a local HTML file."""
import argparse
import base64
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def data_uri(path, kind):
    encoded = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:{kind};base64,{encoded}"


def script_value(value):
    return json.dumps(value, ensure_ascii=True).replace("<", r"\u003c")


def webp_uri(path):
    payload = path.read_bytes()
    if len(payload) < 12 or payload[:4] != b"RIFF" or payload[8:12] != b"WEBP":
        raise ValueError(f"Expected a WebP image: {path.name}")
    return "data:image/webp;base64," + base64.b64encode(payload).decode("ascii")


def build(pack, output, emergency, art_dir=None):
    if output.resolve().is_relative_to(ROOT):
        raise ValueError("Choose an output outside the public site.")
    music = {mode: data_uri(ROOT / f"audio/mix/{mode}-glide.mp3", "audio/mpeg")
             for mode in ("combat", "cruise", "stealth", "warp")}
    music["emergency"] = data_uri(emergency or ROOT / "audio/mix/combat-overdrive.mp3", "audio/mpeg")
    html = (ROOT / "index.html").read_text()
    html = re.sub(r'<link rel="manifest"[^>]*>', "", html)
    html = html.replace("img/icon.svg", data_uri(ROOT / "img/icon.svg", "image/svg+xml"))
    deck_icons = ("combat", "cruise", "stealth", "warp", "emergency",
                  "scanner", "shields", "thruster", "alert", "radio", "confirm", "comet", "cookie")
    icon_data = {name: webp_uri(ROOT / f"img/deck/{name}.webp") for name in deck_icons}
    for name in deck_icons[:5]:
        html = html.replace(f'src="img/deck/{name}.webp"', f'src="{icon_data[name]}"')
    html = re.sub(r'<link rel="stylesheet"[^>]*>', lambda _: "<style>" +
                  (ROOT / "css/cockpit.css").read_text() + "</style>", html)
    scripts = re.findall(r'<script defer src="([^"]+)"></script>', html)
    html = re.sub(r'<script defer src="[^"]+"></script>', "", html)
    pack_data = json.loads(pack.read_text())
    if art_dir:
        art_dir = art_dir.resolve()
        manifest = json.loads((art_dir / "pads.json").read_text())
        if not isinstance(manifest, dict) or not isinstance(pack_data.get("pads"), list):
            raise ValueError("The private icon map must be a JSON object and the pack must contain pads.")
        for pad in pack_data["pads"]:
            filename = manifest.get(pad.get("name")) if isinstance(pad, dict) else None
            if filename is None:
                continue
            if (not isinstance(filename, str) or Path(filename).name != filename
                    or Path(filename).suffix.lower() != ".webp"):
                raise ValueError("Private icon filenames must be individual .webp files under --art-dir.")
            image_path = (art_dir / filename).resolve()
            if not image_path.is_relative_to(art_dir):
                raise ValueError("Private icon path escaped --art-dir.")
            pad["icon"] = webp_uri(image_path)
    boot = (f"window.tripPack={script_value(pack_data)};"
            f"window.tripMusic={script_value(music)};"
            f"window.tripIcons={script_value(icon_data)};")
    code = "\n".join((ROOT / path).read_text() for path in scripts)
    html = html.replace("</body>", "<script>" + boot + "\n" + code + "</script></body>")
    html = re.sub(r'Save the deck on this phone while online\..*?</p>',
                  "The music and sound pack travel with this file.</p>", html, count=1, flags=re.S)
    if emergency:
        html = html.replace("Emergency uses the Combat overdrive mix.", "Your personal Emergency soundtrack is included.")
    output.write_text(html)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pack", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--emergency", type=Path)
    parser.add_argument("--art-dir", type=Path,
                        help="Directory containing pads.json and private per-pad WebP artwork.")
    args = parser.parse_args()
    build(args.pack, args.output, args.emergency, args.art_dir)
