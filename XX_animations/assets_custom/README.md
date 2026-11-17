# assets_custom - own images for the shorts

Photos used from episode 61 on are generated with Claude Hub (model `gpt_image_2`, prompts below) - the rights belong to the channel owner.
`gpt_image_2` cannot make transparent PNGs, so every image is generated on a plain green (#00FF00) or magenta (#FF00FF) background and cut out with `cutout.py`
(flood fill from the border, soft edge, despill, tight crop). `raw/` = generated originals, `cut/` = transparent cut-outs. The episodes embed downscaled copies via
`pipeline/pack_photos.py` (`episodes/<ep>/images.js`, `episodes/<ep>/assets/photos/`).

| file | prompt (shortened) | Claude Hub file id |
|---|---|---|
| pizza | photorealistic top-down whole pepperoni pizza, studio light, plain green background | 6afc9db5478e2938f43e9479 |
| watermelon | photorealistic whole striped watermelon with stem, plain magenta background | 6afc9ddc0312b0f765ec51eb |
| sock_red | photorealistic red cotton sock with white band, lying flat, plain green background | 6afc9e0b77c79c04613803ae |
| sock_blue | same, blue | 6afc9e488f93d125510ad993 |
| manhole_round | photorealistic top-down round cast-iron manhole cover with grid pattern | 6afc9e91d10374a5593b48d3 |
| manhole_square | same, perfectly square | 6afc9ec6e6715f24ad78cf8b |

(An earlier cartoon-style set was rejected: the channel owner wanted realistic images.)
