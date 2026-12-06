#!/usr/bin/env python3
"""
Generate crisp 1px-native realistic pixel-art candidate reference sprites
matching Terra Crucible's World Ref A / World Ref B mineral and industrial color ramps.
Outputs 8x nearest-neighbor PNGs into both public/references/candidates/ and the
artifact directory for visual review and Asset Forge ingestion.
"""

from pathlib import Path
from PIL import Image

BG = (82, 88, 96, 255)  # #525860 neutral mid-gray

PALETTE = {
    ".": None,
    # Outlines & Dark Rubber
    "k": (30, 33, 38, 255),      # crisp mineral outline
    "r": (48, 52, 58, 255),      # vulcanized rubber dark
    "R": (66, 71, 79, 255),      # rubber highlight
    # Slate Pants & Titanium
    "s": (58, 66, 78, 255),      # slate shadow
    "S": (82, 92, 108, 255),     # slate mid
    "T": (112, 124, 140, 255),   # slate highlight / titanium light
    # Steel & Iron
    "i": (74, 80, 88, 255),      # iron dark
    "I": (118, 126, 136, 255),   # steel mid
    "M": (168, 176, 186, 255),   # bright machined steel
    "u": (132, 74, 42, 255),     # rust iron
    # Copper & Brass
    "c": (138, 76, 44, 255),     # dark copper
    "C": (188, 114, 62, 255),    # copper mid
    "b": (214, 162, 72, 255),    # brass mid
    "B": (240, 198, 108, 255),   # bright brass highlight
    # Ochre-Amber Parka (Protagonist A)
    "o": (146, 86, 26, 255),     # ochre shadow
    "O": (198, 128, 38, 255),    # ochre mid
    "A": (232, 168, 64, 255),    # ochre highlight
    # Olive Coat (Protagonist B)
    "v": (68, 82, 52, 255),      # olive shadow
    "V": (96, 114, 72, 255),     # olive mid
    "L": (128, 146, 98, 255),    # olive highlight
    # Rust-Orange Thermal Suit (Protagonist C)
    "t": (150, 66, 36, 255),     # thermal suit shadow
    "H": (204, 96, 46, 255),     # thermal suit mid
    "h": (236, 132, 70, 255),    # thermal suit highlight
    # Skin
    "p": (176, 128, 98, 255),    # skin shadow
    "P": (214, 164, 130, 255),   # skin mid
    # Hair
    "d": (56, 44, 38, 255),      # dark hair
    # Glass & Visor
    "g": (92, 142, 164, 255),    # glass mid
    "G": (154, 206, 224, 255),   # glass specular
    # Warm Flame / Headlamp / LED
    "e": (235, 112, 34, 255),    # ember orange
    "E": (255, 188, 66, 255),    # warm lamp gold
    "Y": (255, 238, 164, 255),   # incandescent core
    # Wood (Oak / Pine)
    "w": (98, 64, 38, 255),      # oak shadow
    "W": (142, 98, 58, 255),     # oak mid
    "n": (178, 132, 84, 255),    # oak highlight
    # Pine Foliage
    "f": (38, 72, 42, 255),      # pine shadow
    "F": (58, 106, 58, 255),     # pine mid
    "l": (88, 138, 74, 255),     # pine highlight
    # Brick & Furnace
    "x": (118, 54, 42, 255),     # brick shadow
    "X": (162, 76, 56, 255),     # brick mid
    "m": (184, 174, 160, 255),   # mortar / concrete
    # Propane Red Steel
    "q": (136, 38, 36, 255),     # red steel shadow
    "Q": (188, 56, 48, 255),     # red steel mid
    "z": (222, 92, 78, 255),     # red steel highlight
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


def save_both(img: Image.Image, name: str, scale: int, repo_dir: Path, artifact_dir: Path):
    up = img.resize((img.width * scale, img.height * scale), Image.Resampling.NEAREST)
    repo_dir.mkdir(parents=True, exist_ok=True)
    artifact_dir.mkdir(parents=True, exist_ok=True)
    up.save(repo_dir / name, format="PNG")
    up.save(artifact_dir / name, format="PNG")


# 1) Protagonist A — Dr. Kaya (Ochre-amber parka, slate pants, brass headlamp, belt lantern, brass probe)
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

# 2) Protagonist B — Geophysicist (Olive waxed coat, amber scarf, copper backpack + gauge, goggles)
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

# 3) Protagonist C — Volcanologist / Thermal Chemist (Titanium & rust-orange suit, glowing glass helmet)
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

# 4) Survey Crawler Mk.II — 4-legged autonomous steel/copper/rubber/amber-eye rover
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

# 5) Oak Wood Crate with Iron Corner Brackets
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

# 6) Copper & Glass Storm Lantern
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

# 7) Pressurized Red Steel Propane Cylinder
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

# 8) Pine Tree (for sheet)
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

# 9) Cast-Iron Anvil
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

# 10) Brick & Firebrick Foundry Furnace Module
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
    repo_dir = repo_root / "public" / "references" / "candidates"
    artifact_dir = Path(
        "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/1d3bf6d3-e5e9-4553-8748-a8d5a9702f79"
    )

    save_both(render_ascii_sprite(PROTAGONIST_A, pad=4), "protagonist_ref_a.png", 10, repo_dir, artifact_dir)
    save_both(render_ascii_sprite(PROTAGONIST_B, pad=4), "protagonist_ref_b.png", 10, repo_dir, artifact_dir)
    save_both(render_ascii_sprite(PROTAGONIST_C, pad=4), "protagonist_ref_c.png", 10, repo_dir, artifact_dir)
    save_both(render_ascii_sprite(PROP_ROVER, pad=4), "prop_rover_a.png", 10, repo_dir, artifact_dir)
    save_both(render_ascii_sprite(PROP_CRATE, pad=3), "prop_crate_a.png", 12, repo_dir, artifact_dir)
    save_both(render_ascii_sprite(PROP_LANTERN, pad=3), "prop_lantern_a.png", 12, repo_dir, artifact_dir)
    save_both(render_ascii_sprite(PROP_PROPANE, pad=3), "prop_propane_a.png", 12, repo_dir, artifact_dir)

    sheet = compose_sheet([
        ("crate", PROP_CRATE),
        ("propane", PROP_PROPANE),
        ("lantern", PROP_LANTERN),
        ("pine", PROP_PINE),
        ("anvil", PROP_ANVIL),
        ("furnace", PROP_FURNACE),
    ])
    save_both(sheet, "prop_lab_objects_a.png", 6, repo_dir, artifact_dir)
    print("Generated all pixel-art reference sheets into:", repo_dir)


if __name__ == "__main__":
    main()
