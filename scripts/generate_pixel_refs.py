#!/usr/bin/env python3
"""
Generate crisp 1px-native realistic pixel-art candidate & locked-derivative sheets
matching Terra Crucible's locked World Ref A & Protagonist A (Dr. Kaya) ramps.
"""

import math
from pathlib import Path
from PIL import Image

BG = (82, 88, 96, 255)  # #525860 neutral mid-gray

PALETTE = {
    ".": None,
    "k": (30, 33, 38, 255),
    "r": (48, 52, 58, 255),
    "R": (66, 71, 79, 255),
    "s": (58, 66, 78, 255),
    "S": (82, 92, 108, 255),
    "T": (112, 124, 140, 255),
    "i": (74, 80, 88, 255),
    "I": (118, 126, 136, 255),
    "M": (168, 176, 186, 255),
    "u": (132, 74, 42, 255),
    "c": (138, 76, 44, 255),
    "C": (188, 114, 62, 255),
    "b": (214, 162, 72, 255),
    "B": (240, 198, 108, 255),
    "o": (146, 86, 26, 255),
    "O": (198, 128, 38, 255),
    "A": (232, 168, 64, 255),
    "v": (68, 82, 52, 255),
    "V": (96, 114, 72, 255),
    "L": (128, 146, 98, 255),
    "t": (150, 66, 36, 255),
    "H": (204, 96, 46, 255),
    "h": (236, 132, 70, 255),
    "p": (176, 128, 98, 255),
    "P": (214, 164, 130, 255),
    "d": (56, 44, 38, 255),
    "g": (92, 142, 164, 255),
    "G": (154, 206, 224, 255),
    "e": (235, 112, 34, 255),
    "E": (255, 188, 66, 255),
    "Y": (255, 238, 164, 255),
    "w": (98, 64, 38, 255),
    "W": (142, 98, 58, 255),
    "n": (178, 132, 84, 255),
    "f": (38, 72, 42, 255),
    "F": (58, 106, 58, 255),
    "l": (88, 138, 74, 255),
    "x": (118, 54, 42, 255),
    "X": (162, 76, 56, 255),
    "m": (184, 174, 160, 255),
    "q": (136, 38, 36, 255),
    "Q": (188, 56, 48, 255),
    "z": (222, 92, 78, 255),
    "N": (72, 212, 240, 255),  # Cyan LED
}


def render_ascii_sprite(rows: list[str], pad: int = 4) -> Image.Image:
    h = len(rows)
    w = max(len(r) for r in rows)
    img = Image.new("RGBA", (w + pad * 2, h + pad * 2), BG)
    px = img.load()
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            col = PALETTE.get(ch)
            if col is not None:
                px[x + pad, y + pad] = col
    return img


def save_multi(img: Image.Image, name: str, scale: int, dirs: list[Path]):
    up = img.resize((img.width * scale, img.height * scale), Image.Resampling.NEAREST)
    for d in dirs:
        d.mkdir(parents=True, exist_ok=True)
        up.save(d / name, format="PNG")


PROTAGONIST_A = [
    ".........kkkkkk...................",
    "........kBBBBbbk..................",
    ".......kBbbbbbbbk..kEYk...........",
    "......kbbbbbbbbbbkkGYEk...........",
    "......kCCCCCCCCCCkGYYk............",
    ".......kddddddpppk................",
    ".......kdddddPPPPk................",
    ".......kddddPPkPPk................",
    "........kdddPPPPk.................",
    "........kcccPPppk.................",
    ".......kkAAAAOOAAkk...............",
    "......kAAOOOOOOOAAk...............",
    "......kAOOOOOOOOOOAk..............",
    ".....kcCOOOOOOOCOOOk..............",
    ".....kcCOOOOOOOCOOOk..............",
    ".....kcCOOOOOOOCOOOk..............",
    ".....kkCOOOOOOOCCOOOk.............",
    "......kCOOOOOOOOCOOOk.............",
    "......kOOOkCCkOOOkPPk.............",
    "......kOOOkEekOOkkbbk.............",
    "......kOOOkGYkOOkbbbbkkkk.........",
    "......krrrkCCkrrkcccCBBBBkk.......",
    ".......kSSSSSSSSk.........kkk.....",
    ".......kSSSSsSSSk.................",
    ".......kSSSkkSSSk.................",
    ".......kSSSk.kSSSk................",
    ".......kSSSk.kSSSk................",
    ".......ksssk.ksssk................",
    ".......ksssk.ksssk................",
    "......kIIIik.kIIIik...............",
    "......krrrrk.krrrrk...............",
    "......kkkkkk.kkkkkkk..............",
]

PROTAGONIST_B = [
    ".........kkkkkk...................",
    "........kddGGddk..................",
    ".......kdddGGdddk.................",
    ".......kddddddddk.................",
    ".......kddddPPPPk.................",
    ".......kdddPPkPPk.................",
    "........kddPPPPpk.................",
    ".....kkkkkAAAAAkk.................",
    "....kCCcckAAAAOOk.................",
    "...kCcBGgkVVVVVVLk................",
    "...kCcggckVVVVVVVLk...............",
    "...kCCCCckVVVVVVVOk...............",
    "...kCiiiCkVVVvvVVOk...............",
    "...kCiiiCkVVVvvVVVkk..............",
    "...kCCCCckVVVVVVVVPPk.............",
    "....kkkkkkVVVVVVVkkkk.............",
    ".......krrVVVVVVVrk...............",
    ".......kSSSSSSSSSSk...............",
    ".......kSSSSkkSSSSk...............",
    ".......kSSSk..kSSSk...............",
    ".......kSSSk..kSSSk...............",
    ".......ksssk..ksssk...............",
    ".......ksssk..ksssk...............",
    "......krrrrk..krrrrk..............",
    "......kRRRRk..kRRRRk..............",
    "......kkkkkk..kkkkkkk.............",
]

PROTAGONIST_C = [
    "........kkkkkkkk..................",
    ".......kTTTMMTTTk.................",
    "......kTTGGGGGGTTk................",
    ".....kTTGGYYYYGGTTk...............",
    ".....kTTGGEEEEGGTTk...............",
    ".....kTTGGGGGGGGTTk...............",
    "......kTTccccccTTk................",
    "......khhhhhhhhhhk................",
    ".....khhHHHHHHHHhhk...............",
    "....kTHHHHhHHHHhHHHk..............",
    "....kTHHHHhHHHHhHHHk..............",
    "....kTHHHHtHHHHtHHHk..............",
    "....kTHHHHtHHHHtHHHk..............",
    "....kTHHHHtHHHHtHHHk..kM..........",
    ".....krrrrHHHHHrrrrk.kMk..........",
    ".....krrrrHHHHHrrrrkkMk...........",
    "......kTTTTTTTTTTkMMMk............",
    "......kTTTssssTTTk................",
    "......kTTTskksTTTk................",
    "......kTTTk..kTTTk................",
    "......ksssk..ksssk................",
    "......ksssk..ksssk................",
    ".....krrrrk..krrrrk...............",
    ".....kTTTTk..kTTTTk...............",
    ".....kkkkkk..kkkkkkk..............",
]

PROP_ROVER = [
    "....................................",
    "............kkkkkkkkkk..............",
    "..........kkMMMMMMMMMMkk............",
    ".........kMMIIIIIIIIIIIMk...........",
    "........kMIICCCCCCCCCCIIk.kkkk......",
    "........kMIICbbbbbbbbCIIMkGGGGk.....",
    ".......kMIIICbGGGGGGbCIIMkGYYEk.....",
    ".......kMIIICbGYYYYGbCIIMkGEEGk.....",
    ".......kMIIICbGEEEEGbCIIMkGGGGk.....",
    "........kMIICbbbbbbbbCIIMkkkkk......",
    "........kMIICCCCCCCCCCIIMk..........",
    ".......kkIIIIIIIIIIIIIIIkk..........",
    "......kCCkrrrrrrrrrrrrrkCCk.........",
    ".....kCCkk.............kkCCk........",
    "....kCCk..kIIk.....kIIk..kCCk.......",
    "...kIIk...kIIk.....kIIk...kIIk......",
    "..kIIk....kIIk.....kIIk....kIIk.....",
    "..kIk.....kIIk.....kIIk.....kIk.....",
    ".kRRRk...kRRRk.....kRRRk...kRRRk....",
    ".krrrk...krrrk.....krrrk...krrrk....",
    ".kkkkk...kkkkk.....kkkkk...kkkkk....",
]

# Phase 2 Locked Derivative: Arc-Maintenance Quad-Rotor Drone
ENTITY_DRONE_ARC = [
    ".kkkkkkk..............kkkkkkk.",
    "kMMMMMMMk............kMMMMMMMk",
    "...kIk..................kIk...",
    "..kIIIkkkkkkkkkkkkkkkkkkIIIk..",
    ".kMIIIIIIIIIIIIIIIIIIIIIIIIMk.",
    ".kMICCCCCCkGGGGGGkCCCCCCCCIMk.",
    ".kMICbEEbCkGNNNNgkCCCCCCCCIMk.",
    "..kMIbbbbIkGGGGGGkIIIIIIIIMk..",
    "...kkkCCkkkkkkkkkkkkkkCCkkk...",
    ".....kIIk....kbbk....kIIk.....",
    ".....kIk.....kNNk.....kIk.....",
    "....krrk.....kYYk.....krrk....",
    "....kkkk......kk......kkkk....",
]

# Phase 2 Locked Derivative: Weathered Iron & Oak Mining Ore Cart (World Ref A)
PROP_MINECART = [
    "..............................",
    "..kkkkkkkkkkkkkkkkkkkkkkkkkk..",
    ".kMMIIIIIIIIIIIIIIIIIIIIIIIMk.",
    ".kMIIWWWWWWWWWWWWWWWWWWWWIIk..",
    "..kIIWnnnnnnnnnnnnnnnnnnWIIk..",
    "..kIIWwwwwwwwwwwwwwwwwwwWIIk..",
    "..kIIIIIIIIIIIIIIIIIIIIIIIIk..",
    "...kIuuuuIIIIIIIIIIIIuuuuIk...",
    "....kkkkkkkkkkkkkkkkkkkkkk....",
    ".....kMMMk..........kMMMk.....",
    "....kMIkIMk........kMIkIMk....",
    "....kMIIIIMk......kMIIIIMk....",
    ".....kMMMk..........kMMMk.....",
    "......kkk............kkk......",
]

PROP_CRATE = [
    "kkkkkkkkkkkkkkkkkkkk",
    "kIIIWWWWWWWWWWWWIIIk",
    "kIIMnnnnnnnnnnnnMIIk",
    "kIIWwnnnnnnnnnnwWIIk",
    "kWWwWwnnnnnnnnwWwWWk",
    "kWWwnWwnnnnnnwWnWWWk",
    "kWWwnnWwnnnnwWnnWWWk",
    "kWWwnnnWwnnwWnnnWWWk",
    "kWWwnnnnWwwWnnnnWWWk",
    "kWWwnnnnWwwWnnnnWWWk",
    "kWWwnnnWwnnwWnnnWWWk",
    "kWWwnnWwnnnnwWnnWWWk",
    "kWWwnWwnnnnnnwWnWWWk",
    "kWWwWwnnnnnnnnwWwWWk",
    "kIIWwwwwwwwwwwwwWIIk",
    "kIIWWWWWWWWWWWWWWIIk",
    "kIIIwwwwwwwwwwwwIIIk",
    "kkkkkkkkkkkkkkkkkkkk",
]

PROP_LANTERN = [
    ".......kkkk.......",
    "......kBBBBk......",
    ".....kBkkkkBk.....",
    "......kCCCCk......",
    "....kkcccccckk....",
    "...kBBBBBBBBBBk...",
    "...kCkGGGGGGkCk...",
    "...kCkGYYYYGkCk...",
    "...kCkGYEEYGkCk...",
    "...kCkGEEEEGkCk...",
    "...kCkGeEEeGkCk...",
    "...kCkGGGGGGkCk...",
    "...kCkcccccckCk...",
    "..kCCbbbbbbbbCCk..",
    "..kCCCCCCCCCCCCk..",
    "..kcccccccccccck..",
    "...kkkkkkkkkkkk...",
]

PROP_PROPANE = [
    ".....kkkkkk.....",
    "....kBBBBBBk....",
    ".....kbbbbk.....",
    "......kbbk......",
    "...kkkQQQQkkk...",
    "..kQzzzzzzzzQk..",
    ".kQzzQQQQQQQQQk.",
    ".kQzQQQQQQQQQQk.",
    ".kQzQQQqqqqQQQk.",
    ".kQzQQQqqqqQQQk.",
    ".kQzQQQQQQQQQQk.",
    ".kQzQQQQQQQQQQk.",
    ".kQzQQQQQQQQQQk.",
    ".kQzQQQQQQQQQQk.",
    ".kQzQQQQQQQQQQk.",
    ".kQQQQQQqqqqQQk.",
    ".kQQQQQQqqqqQQk.",
    "..kqqqqqqqqqqk..",
    "..kIIIIIIIIIIk..",
    "...kkkkkkkkkk...",
]

PROP_PINE = [
    ".........kk.........",
    "........kllk........",
    ".......klFFlk.......",
    ".......kFFFFk.......",
    "......klFFFFlk......",
    ".....klFFffFFlk.....",
    "......kkFFFFkk......",
    ".....klFFFFFFlk.....",
    "....klFFFffFFFlk....",
    "...klFFFFffFFFFlk...",
    "....kkkFFFFFFkkk....",
    "...klFFFFFFFFFFlk...",
    "..klFFFFffffFFFFlk..",
    ".klFFFFFffffFFFFFlk.",
    "..kkkkkFFFFFFkkkkk..",
    "........kWWk........",
    "........kWWk........",
    "........kWwk........",
    "........kWwk........",
    "........kkkk........",
]

PROP_ANVIL = [
    "....kkkkkkkkkkkkkkkk...",
    "..kkMMMMMMMMMMMMMMMMkkk",
    ".kMMIIIIIIIIIIIIIIIIIMk",
    "kMIIIIIIIIIIIIIIIIIIkk.",
    ".kkkkkkkkIIIIIIkkkkk...",
    ".......kIIIIIIIk.......",
    ".......kIIiiiIIk.......",
    "......kIIIIiiiIIk......",
    ".....kIIIIIIIIIIIk.....",
    "....kiiiiiiiiiIIIik....",
    "....kkkkkkkkkkkkkkk....",
]

PROP_FURNACE = [
    "......kkkkkk........",
    ".....kIIIIIIk.......",
    ".....kIiiiiIk.......",
    "...kkkXXXXXXkkk.....",
    "..kXXmXXmXXmXXXk....",
    "..kXXmXXmXXmXXXk....",
    ".kXXXmXXXXXXmXXXk...",
    ".kXXmXXkkkkXXmXXk...",
    ".kXXmXkYYYYkXmXXk...",
    ".kXXmXkYEEYkXmXXk...",
    ".kXXmXkEEEEkXmXXk...",
    ".kXXmXkeeeeekmXXk...",
    ".kXXmXkiiiiikmXXk...",
    ".kxxxmXXXXXXmxxxk...",
    ".kkkkkkkkkkkkkkkk...",
]


def draw_line(px, x0: int, y0: int, x1: int, y1: int, col):
    steps = max(1, int(max(abs(x1 - x0), abs(y1 - y0)) * 2))
    for s in range(steps + 1):
        t = s / steps
        x = round(x0 + (x1 - x0) * t)
        y = round(y0 + (y1 - y0) * t)
        px[x, y] = col


def build_kaya_walk_strip() -> Image.Image:
    """6-frame horizontal walk-cycle strip strictly derived from locked Dr. Kaya."""
    fw, fh = 48, 48
    strip = Image.new("RGBA", (fw * 6, fh), BG)
    upper = render_ascii_sprite(PROTAGONIST_A[:22], pad=0)

    for f in range(6):
        tile = Image.new("RGBA", (fw, fh), BG)
        ph = (f / 6.0) * math.pi * 2.0
        bob = round(abs(math.sin(ph)) * 1.6)
        tile.paste(upper, (7, 6 - bob), upper)
        px = tile.load()
        hip_x, hip_y = 19, 28 - bob

        for leg in range(2):
            lph = ph + (0 if leg == 0 else math.pi)
            foot_x = round(hip_x + math.cos(lph) * 6.5)
            foot_y = round(41 - max(0.0, -math.sin(lph)) * 4.5)
            knee_x = round((hip_x + foot_x) * 0.5 + 1.5)
            knee_y = round((hip_y + foot_y) * 0.5)
            col_leg = PALETTE["S"] if leg == 0 else PALETTE["s"]
            draw_line(px, hip_x, hip_y, knee_x, knee_y, col_leg)
            draw_line(px, knee_x, knee_y, foot_x, foot_y, col_leg)
            px[foot_x, foot_y] = PALETTE["r"]
            px[foot_x + 1, foot_y] = PALETTE["r"]
            px[foot_x, foot_y - 1] = PALETTE["I"]
        strip.paste(tile, (f * fw, 0))
    return strip


def build_crawler_patrol_strip() -> Image.Image:
    """6-frame tripod patrol strip strictly derived from locked Survey Crawler Mk.II."""
    fw, fh = 48, 36
    strip = Image.new("RGBA", (fw * 6, fh), BG)
    chassis = render_ascii_sprite(PROP_ROVER[:13], pad=0)

    for f in range(6):
        tile = Image.new("RGBA", (fw, fh), BG)
        ph = (f / 6.0) * math.pi * 2.0
        bob = round(abs(math.sin(ph)) * 1.0)
        tile.paste(chassis, (6, 6 - bob), chassis)
        px = tile.load()
        for l_idx, hx in enumerate([13, 20, 26, 33]):
            hy = 18 - bob
            lph = ph + (0 if l_idx % 2 == 0 else math.pi)
            fx = round(hx + (-3 if l_idx < 2 else 3) + math.cos(lph) * 4.5)
            fy = round(29 - max(0.0, -math.sin(lph)) * 3.5)
            kx = round((hx + fx) * 0.5 + (-2 if l_idx < 2 else 2))
            ky = round((hy + fy) * 0.5)
            draw_line(px, hx, hy, kx, ky, PALETTE["C"])
            draw_line(px, kx, ky, fx, fy, PALETTE["I"])
            px[fx, fy] = PALETTE["r"]
            px[fx + 1, fy] = PALETTE["R"]
        strip.paste(tile, (f * fw, 0))
    return strip


def compose_sheet(items: list[tuple[str, list[str]]]) -> Image.Image:
    sprites = [render_ascii_sprite(rows, pad=2) for _, rows in items]
    cols = 3
    cell_w = max(im.width for im in sprites) + 8
    cell_h = max(im.height for im in sprites) + 8
    sheet = Image.new("RGBA", (cell_w * cols + 8, cell_h * 2 + 8), BG)
    for idx, im in enumerate(sprites):
        r = idx // cols
        c = idx % cols
        ox = 4 + c * cell_w + (cell_w - im.width) // 2
        oy = 4 + r * cell_h + (cell_h - im.height) // 2
        sheet.paste(im, (ox, oy), im)
    return sheet


def main():
    repo_root = Path(__file__).resolve().parent.parent
    cand_dir = repo_root / "public" / "references" / "candidates"
    lock_dir = repo_root / "public" / "references" / "locked"
    artifact_dir = Path(
        "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/1d3bf6d3-e5e9-4553-8748-a8d5a9702f79"
    )
    all_dirs = [cand_dir, artifact_dir]

    save_multi(render_ascii_sprite(PROTAGONIST_A, pad=4), "protagonist_ref_a.png", 10, all_dirs)
    save_multi(render_ascii_sprite(PROTAGONIST_B, pad=4), "protagonist_ref_b.png", 10, all_dirs)
    save_multi(render_ascii_sprite(PROTAGONIST_C, pad=4), "protagonist_ref_c.png", 10, all_dirs)
    save_multi(render_ascii_sprite(PROP_ROVER, pad=4), "prop_rover_a.png", 10, all_dirs)
    save_multi(render_ascii_sprite(PROP_CRATE, pad=3), "prop_crate_a.png", 12, all_dirs)
    save_multi(render_ascii_sprite(PROP_LANTERN, pad=3), "prop_lantern_a.png", 12, all_dirs)
    save_multi(render_ascii_sprite(PROP_PROPANE, pad=3), "prop_propane_a.png", 12, all_dirs)

    # Phase 2 locked derivatives
    save_multi(render_ascii_sprite(ENTITY_DRONE_ARC, pad=4), "entity_drone_arc.png", 10, [cand_dir, lock_dir, artifact_dir])
    save_multi(render_ascii_sprite(PROP_MINECART, pad=3), "prop_minecart_a.png", 10, [cand_dir, lock_dir, artifact_dir])
    save_multi(build_kaya_walk_strip(), "kaya_motion_walk_strip.png", 4, [cand_dir, lock_dir, artifact_dir])
    save_multi(build_crawler_patrol_strip(), "crawler_motion_patrol_strip.png", 4, [cand_dir, lock_dir, artifact_dir])

    sheet = compose_sheet([
        ("crate", PROP_CRATE),
        ("propane", PROP_PROPANE),
        ("lantern", PROP_LANTERN),
        ("pine", PROP_PINE),
        ("anvil", PROP_ANVIL),
        ("furnace", PROP_FURNACE),
    ])
    save_multi(sheet, "prop_lab_objects_a.png", 6, all_dirs)
    print("Generated Phase 1 & Phase 2 locked derivative pixel sheets.")


if __name__ == "__main__":
    main()
