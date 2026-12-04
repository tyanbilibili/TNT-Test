"""Generate raw summer-skin art through the local Stable Diffusion WebUI API.

The project already uses a local anything-v5 checkpoint for super-skin art.
This script keeps the v1.10.0 prompts and seeds reproducible; it only writes raw
PNG candidates under artifacts/summer-raw for review before final WebP packing.
"""

from __future__ import annotations

import base64
import io
import json
import sys
import urllib.request
from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "artifacts" / "summer-raw"
API = "http://127.0.0.1:7860/sdapi/v1/txt2img"

BASE_NEGATIVE = (
    "text, watermark, logo, signature, border, frame, people, crowd, "
    "lowres, blurry, bad perspective, distorted architecture, extra rides, "
    "photorealistic, 3d render, plastic, oversaturated, neon, ugly, "
    "winter, snow, autumn, storm, night, school uniform, school building"
)

JOBS = [
    {
        "name": "hero_hall_v1",
        "seed": 1100101,
        "width": 1024,
        "height": 576,
        "prompt": (
            "masterpiece, best quality, highly detailed anime background, "
            "open-air seaside amusement park at 16:08 summer afternoon, "
            "large elegant Ferris wheel and small carousel on the right, "
            "spacious open sky and boardwalk on the left for UI negative space, "
            "triangular festival bunting, sunlit awnings, turquoise sea glimpse in distance, "
            "deep green foliage, coral orange and soda cyan accents, cinematic wide establishing shot, "
            "gentle wind, lively holiday atmosphere, clean composition, no people, no text"
        ),
    },
    {
        "name": "hero_hall_v2",
        "seed": 1100102,
        "width": 1024,
        "height": 576,
        "prompt": (
            "masterpiece, best quality, polished anime scenic illustration, "
            "wide low-angle view of a joyful seaside amusement park in bright summer afternoon, "
            "ferris wheel silhouette and striped carousel canopy on the right, "
            "left side calm sky and open promenade, colorful flags moving in sea breeze, "
            "warm cream sunlight, vivid turquoise, leaf green, coral red, "
            "modern Japanese travel poster mood, cinematic depth, crisp linework, "
            "empty scene without humans, no logos, no typography"
        ),
    },
    {
        "name": "hero_hall_v3",
        "seed": 1100103,
        "width": 1024,
        "height": 576,
        "prompt": (
            "masterpiece, best quality, anime key visual background, "
            "saturated summer boardwalk amusement park, giant ferris wheel behind a charming carousel, "
            "festival bunting and sunlit glass ticket pavilion, turquoise water at horizon, "
            "warm orange sunlight, deep green trees, high cloudless blue sky, "
            "energetic circular composition, cinematic perspective, highly detailed, "
            "no people, no text, no watermark"
        ),
    },
    {
        "name": "hero_hall_v4",
        "seed": 1100104,
        "width": 1024,
        "height": 576,
        "prompt": (
            "masterpiece, best quality, refined Japanese animation background art, "
            "sun-drenched coastal amusement park, ferris wheel and carousel on the right third, "
            "spacious negative space in the left sky, colorful flags, striped awnings, "
            "subtle ocean horizon, lush green trees, lively but elegant summer atmosphere, "
            "coral orange and cyan color accents, late afternoon 16:08, cinematic wide shot, "
            "no people, no text, no logo"
        ),
    },
    {
        "name": "bg_main_v1",
        "seed": 1100201,
        "width": 1024,
        "height": 576,
        "prompt": (
            "masterpiece, best quality, panoramic anime background, "
            "seaside amusement park from a slightly elevated viewpoint, "
            "carousel in center distance and ferris wheel on horizon, warm boardwalk, "
            "festival flags, aqua ocean, lush green trees, coral canopies, "
            "bright summer afternoon, lively wholesome holiday energy, "
            "clean space for translucent game panels, no people, no text"
        ),
    },
    {
        "name": "bg_main_v2",
        "seed": 1100202,
        "width": 1024,
        "height": 576,
        "prompt": (
            "masterpiece, best quality, wide anime environment concept art, "
            "sunny coastal amusement park promenade, carousel and ferris wheel, "
            "bunting, palm-like leafy trees, turquoise ocean, warm cream pavement, "
            "coral and cyan festival details, vibrant summer vitality, "
            "cinematic panoramic composition with calm UI-friendly areas, "
            "no humans, no text, no watermark"
        ),
    },
    {
        "name": "fig_char_v1",
        "seed": 1100301,
        "width": 512,
        "height": 1024,
        "prompt": (
            "masterpiece, best quality, anime fashion illustration, "
            "full body back view of one androgynous young male idol walking into a summer amusement park, "
            "short dark hair, oversized white short-sleeve jacket with coral orange trim, "
            "navy shorts, white sneakers, holding a folded park map, relaxed confident stride, "
            "fabric and hair caught by sea breeze, clean cel shading, "
            "isolated centered full body on a perfectly flat chroma green background, "
            "no shadow on background, no other objects, no text"
        ),
    },
    {
        "name": "fig_char_v2",
        "seed": 1100302,
        "width": 512,
        "height": 1024,
        "prompt": (
            "masterpiece, best quality, polished anime character key art, "
            "full-length rear view of a slim young male idol in casual summer styling, "
            "oversized ivory bomber jacket, teal shoulder strap, dark shorts, sneakers, "
            "walking pose toward camera-distance into an amusement park, face not visible, "
            "wind moving jacket hem and hair, elegant youthful energy, clean crisp lines, "
            "entire body isolated on solid pure green background, no background props, no text"
        ),
    },
    {
        "name": "fig_char_v3",
        "seed": 1100303,
        "width": 512,
        "height": 1024,
        "prompt": (
            "masterpiece, best quality, anime idol fashion key visual, "
            "back view full body male idol walking, white short sleeve overshirt, coral lining, "
            "deep green trousers, cream sneakers, small crossbody ticket pouch, "
            "one hand loosely holding sunglasses, lively step, sea wind, "
            "summer afternoon rim light, clean shape language, "
            "character completely isolated on flat bright green screen, no shadow, no text"
        ),
    },
]


def generate(job: dict) -> None:
    payload = {
        "prompt": job["prompt"],
        "negative_prompt": BASE_NEGATIVE,
        "seed": job["seed"],
        "sampler_name": "DPM++ 2M Karras",
        "steps": 28,
        "cfg_scale": 7,
        "width": job["width"],
        "height": job["height"],
        "batch_size": 1,
        "n_iter": 1,
        "restore_faces": False,
        "tiling": False,
        "enable_hr": True,
        "hr_scale": 1.45,
        "hr_upscaler": "R-ESRGAN 4x+",
        "hr_second_pass_steps": 12,
        "denoising_strength": 0.34,
    }
    req = urllib.request.Request(
        API,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    print(f"generating {job['name']} ...", flush=True)
    with urllib.request.urlopen(req, timeout=600) as response:
        data = json.load(response)
    image_bytes = base64.b64decode(data["images"][0].split(",", 1)[-1])
    out = OUT / f"{job['name']}.png"
    with Image.open(io.BytesIO(image_bytes)) as image:
        image.convert("RGB").save(out, quality=95)
    print(f"wrote {out.relative_to(ROOT)}", flush=True)


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    selected = set(sys.argv[1:])
    jobs = [job for job in JOBS if not selected or job["name"] in selected]
    if not jobs:
        print("no matching jobs", file=sys.stderr)
        return 2
    for job in jobs:
        generate(job)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
