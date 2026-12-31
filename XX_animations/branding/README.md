# Channel branding

* `banner.png` - 2560x1440 YouTube banner: black star sky (Gemini-style sparkles), obsidian-texture skyline, front-facing stickman with a diamond sword (safe area 1546x423 in the centre contains all of it)
* `profile.png` - 800x800 profile picture (circle-safe)
* `brand.html` + `render_brand.js` - the source (drawn in code, seeded); `node render_brand.js` regenerates both PNGs
* `textures.list`, `textures.js`, `assets/textures/` - the Minecraft textures used (diamond sword, diamond block, obsidian, font), originals from 1.21.11
* `profile_math.png` - 800x800 profile picture: golden-angle spiral, unit circle with sine wave, play triangle, and a 3D Minecraft grass block in the centre (no stickman)
* `banner_4x.png` - the same banner rendered at 10240x5760 (4x pixels; `brand.html?m=banner&k=4`). Note: YouTube accepts banner uploads up to 6 MB, so use `banner.png` for the upload if the 4x file is rejected
