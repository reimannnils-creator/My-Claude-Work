"""Nebel (fogs/) und Lichtkugel-Partikel (particles/) je Arena."""
import json
import math
import os

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RP = os.path.join(ROOT, "src", "RP")

# Nebelfarbe, Start/Ende (Anteil der Sichtweite), Lichtfarbe
LOOK = {
    "himmel": ("#BCD6FF", 0.55, 1.0, (1.00, 0.93, 0.68)),
    "sakura": ("#F1C9E4", 0.45, 1.0, (1.00, 0.70, 0.55)),
    "nacht": ("#2A1546", 0.30, 0.98, (0.72, 0.45, 1.00)),
    "vulkan": ("#4A1A12", 0.30, 0.98, (1.00, 0.52, 0.18)),
    "eis": ("#CBE4F5", 0.45, 1.0, (0.72, 0.92, 1.00)),
    "dschungel": ("#A9CFA6", 0.40, 1.0, (0.78, 1.00, 0.50)),
    "wueste": ("#EFC894", 0.50, 1.0, (1.00, 0.82, 0.45)),
    "atlantis": ("#3E8C9C", 0.30, 0.98, (0.45, 1.00, 0.95)),
    "piraten": ("#E8A87E", 0.45, 1.0, (1.00, 0.72, 0.38)),
    "burg": ("#B4C4DC", 0.50, 1.0, (1.00, 0.86, 0.55)),
}


def dump(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)


def glow_texture():
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    for y in range(16):
        for x in range(16):
            d = math.hypot(x - 7.5, y - 7.5) / 8.0
            if d < 1:
                core = 1.0 if d < 0.22 else 0.0
                a = max(core, (1 - d) ** 1.7)
                img.putpixel((x, y), (255, 255, 255, round(a * 255)))
    os.makedirs(os.path.join(RP, "textures", "particle"), exist_ok=True)
    img.save(os.path.join(RP, "textures", "particle", "pvpkit_glow.png"))


def particle(ident, color, count, half, size, life, drift):
    fade = f"math.sin(180 * variable.particle_age / variable.particle_lifetime)"
    return {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": ident,
                "basic_render_parameters": {"material": "particles_blend", "texture": "textures/particle/pvpkit_glow"},
            },
            "components": {
                "minecraft:emitter_rate_instant": {"num_particles": count},
                "minecraft:emitter_lifetime_once": {"active_time": 0.1},
                "minecraft:emitter_shape_box": {
                    "half_dimensions": half,
                    "direction": ["math.random(-1, 1)", "math.random(-0.2, 1)", "math.random(-1, 1)"],
                },
                "minecraft:particle_initial_speed": drift,
                "minecraft:particle_lifetime_expression": {"max_lifetime": f"math.random({life[0]}, {life[1]})"},
                "minecraft:particle_motion_dynamic": {"linear_acceleration": [0, 0.04, 0], "linear_drag_coefficient": 0.25},
                "minecraft:particle_appearance_billboard": {
                    "size": [f"{size} * {fade} * (0.6 + variable.particle_random_1 * 0.8)"] * 2,
                    "facing_camera_mode": "lookat_xyz",
                    "uv": {"texture_width": 16, "texture_height": 16, "uv": [0, 0], "uv_size": [16, 16]},
                },
                "minecraft:particle_appearance_tinting": {"color": [color[0], color[1], color[2], 0.85]},
            },
        },
    }


def main():
    glow_texture()
    for key, (fog, start, end, light) in LOOK.items():
        dump(os.path.join(RP, "fogs", f"pvpkit_{key}.json"), {
            "format_version": "1.16.100",
            "minecraft:fog_settings": {
                "description": {"identifier": f"pvpkit:fog_{key}"},
                "distance": {"air": {"fog_start": start, "fog_end": end, "fog_color": fog, "render_distance_type": "render"}},
            },
        })
        dump(os.path.join(RP, "particles", f"nebellicht_{key}.json"),
             particle(f"pvpkit:nebellicht_{key}", light, 9, [4, 2.5, 4], 0.45, (4, 7), 0.35))
        dump(os.path.join(RP, "particles", f"schwebe_{key}.json"),
             particle(f"pvpkit:schwebe_{key}", light, 14, [22, 7, 22], 0.16, (4, 8), 0.2))


if __name__ == "__main__":
    main()
