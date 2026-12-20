"""Bilingual (German + English) Compositional Tokenizer with Compound Decomposition.

Every token ID maps to randomly initialized, end-to-end trained neural embeddings
inside `TextTransformerEncoder` — zero external pre-trained weights are used.
"""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass
from typing import List, Tuple

import torch

VOCAB_SIZE = 384
MAX_SEQ_LEN = 24

PAD_ID = 0
BOS_ID = 1
EOS_ID = 2
NULL_ID = 3  # Unconditional token for Classifier-Free Guidance (CFG)

# Core canonical semantic & visual concepts (IDs 4 .. 99)
CORE_CONCEPTS: List[str] = [
    # Environments & Biomes
    "mountains", "ocean", "lake", "forest", "city", "cyberpunk",
    "desert", "pyramids", "beach", "island", "volcano", "lava",
    "space", "galaxy", "nebula", "planet", "rings", "meadow",
    "flowers", "arctic", "glacier", "canyon", "prism", "crystal",
    "abstract",
    # Time, Sky & Lighting
    "sunset", "sunrise", "night", "day", "golden_hour", "aurora",
    "storm", "lightning", "clouds", "fog", "rain", "clear_sky",
    # Celestial & Landmarks
    "sun", "moon", "crescent", "twin_moons", "stars", "reflection",
    "snow", "waves", "neon", "windows", "palms", "pines",
    "boat", "fireworks", "grid", "retro_sun",
    # Colors & Palette Modifiers
    "red", "blue", "purple", "pink", "orange", "gold",
    "green", "cyan", "white", "dark", "warm", "cool",
    "vivid", "pastel", "crimson", "emerald",
    # Composition & Style Modifiers
    "dramatic", "peaceful", "glowing", "deep", "horizon", "high_detail",
]

CONCEPT_TO_ID = {name: idx + 4 for idx, name in enumerate(CORE_CONCEPTS)}
NEXT_SURFACE_ID = 4 + len(CORE_CONCEPTS)

# Ordered longest-first for accurate German & English compound noun decomposition
STEM_RULES: List[Tuple[str, List[str]]] = sorted(
    [
        # Sky / Time
        ("sonnenuntergang", ["sunset", "sun", "orange", "warm"]),
        ("abenddaemmerung", ["sunset", "warm", "purple"]),
        ("morgendaemmerung", ["sunrise", "golden_hour", "warm"]),
        ("sonnenaufgang", ["sunrise", "sun", "golden_hour"]),
        ("abendrot", ["sunset", "crimson", "red", "warm"]),
        ("morgenrot", ["sunrise", "orange", "pink"]),
        ("sternenhimmel", ["night", "stars", "dark"]),
        ("milchstrasse", ["night", "stars", "galaxy"]),
        ("mitternacht", ["night", "dark", "stars"]),
        ("nachthimmel", ["night", "stars", "dark"]),
        ("polarlichter", ["aurora", "night", "green", "cyan"]),
        ("polarlicht", ["aurora", "night", "green", "cyan"]),
        ("nordlichter", ["aurora", "night", "green", "purple"]),
        ("nordlicht", ["aurora", "night", "green", "cyan"]),
        ("aurora", ["aurora", "night", "green", "cyan"]),
        ("sunset", ["sunset", "sun", "orange", "warm"]),
        ("sunrise", ["sunrise", "sun", "golden_hour"]),
        ("dawn", ["sunrise", "golden_hour", "pastel"]),
        ("dusk", ["sunset", "purple", "crimson"]),
        ("twilight", ["sunset", "purple", "blue"]),
        ("golden", ["golden_hour", "gold", "warm"]),
        ("gewitter", ["storm", "lightning", "clouds", "dark"]),
        ("thunderstorm", ["storm", "lightning", "clouds"]),
        ("lightning", ["lightning", "storm", "glowing"]),
        ("blitz", ["lightning", "storm", "glowing"]),
        ("sturm", ["storm", "clouds", "dramatic"]),
        ("storm", ["storm", "clouds", "dramatic"]),
        ("nacht", ["night", "dark", "stars"]),
        ("night", ["night", "dark", "stars"]),
        ("mittag", ["day", "sun", "clear_sky"]),
        ("sonnig", ["day", "sun", "warm"]),
        ("sunny", ["day", "sun", "warm"]),
        ("tag", ["day", "clear_sky"]),
        ("day", ["day", "clear_sky"]),
        # Biomes & Terrain
        ("wolkenkratzer", ["city", "windows", "horizon"]),
        ("hochhaeuser", ["city", "windows"]),
        ("hochhaus", ["city", "windows"]),
        ("grossstadt", ["city", "windows", "neon"]),
        ("metropole", ["city", "cyberpunk", "neon", "windows"]),
        ("cyberpunk", ["city", "cyberpunk", "neon", "night", "purple", "cyan"]),
        ("skyline", ["city", "windows", "horizon"]),
        ("synthwave", ["prism", "retro_sun", "grid", "neon", "purple", "cyan"]),
        ("retrowave", ["prism", "retro_sun", "grid", "neon", "pink"]),
        ("stadt", ["city", "windows"]),
        ("city", ["city", "windows"]),
        ("vulkanausbruch", ["volcano", "lava", "red", "orange", "glowing", "dramatic"]),
        ("vulkan", ["volcano", "lava", "mountains", "glowing"]),
        ("volcano", ["volcano", "lava", "mountains", "glowing"]),
        ("krater", ["volcano", "lava"]),
        ("magma", ["lava", "volcano", "red", "orange", "glowing"]),
        ("lava", ["lava", "volcano", "red", "orange", "glowing"]),
        ("alpengipfel", ["mountains", "snow"]),
        ("gebirge", ["mountains", "high_detail"]),
        ("alpen", ["mountains", "snow"]),
        ("gipfel", ["mountains", "snow"]),
        ("mountain", ["mountains"]),
        ("alpine", ["mountains", "snow", "lake"]),
        ("berge", ["mountains"]),
        ("berg", ["mountains"]),
        ("blumenwiese", ["meadow", "flowers", "green", "vivid"]),
        ("wildblumen", ["flowers", "meadow", "vivid"]),
        ("fruehling", ["meadow", "flowers", "day", "green"]),
        ("spring", ["meadow", "flowers", "day", "green"]),
        ("blumen", ["flowers", "meadow", "vivid"]),
        ("flower", ["flowers", "meadow"]),
        ("wiese", ["meadow", "green"]),
        ("meadow", ["meadow", "green"]),
        ("tannenwald", ["forest", "pines", "green"]),
        ("nadelwald", ["forest", "pines", "green"]),
        ("kiefern", ["forest", "pines"]),
        ("tannen", ["forest", "pines"]),
        ("baeume", ["forest", "pines"]),
        ("trees", ["forest", "pines"]),
        ("pine", ["pines", "forest"]),
        ("wald", ["forest", "pines", "green"]),
        ("forest", ["forest", "pines", "green"]),
        ("sandwueste", ["desert", "orange", "warm"]),
        ("pyramiden", ["pyramids", "desert"]),
        ("pyramide", ["pyramids", "desert"]),
        ("pyramid", ["pyramids", "desert"]),
        ("duenen", ["desert", "warm"]),
        ("dunes", ["desert", "warm"]),
        ("wueste", ["desert", "warm", "orange"]),
        ("desert", ["desert", "warm", "orange"]),
        ("sahara", ["desert", "sun", "warm", "gold"]),
        ("palmenstrand", ["beach", "palms", "ocean", "cyan"]),
        ("tropisch", ["beach", "palms", "island", "cyan", "vivid"]),
        ("tropical", ["beach", "palms", "island", "cyan", "vivid"]),
        ("karibik", ["beach", "palms", "ocean", "cyan", "day"]),
        ("palmen", ["palms", "beach"]),
        ("palme", ["palms", "beach"]),
        ("palm", ["palms", "beach"]),
        ("strand", ["beach", "ocean", "waves"]),
        ("beach", ["beach", "ocean", "waves"]),
        ("kueste", ["beach", "ocean", "waves"]),
        ("coast", ["beach", "ocean", "waves"]),
        ("insel", ["island", "ocean", "palms"]),
        ("island", ["island", "ocean", "palms"]),
        ("korallen", ["ocean", "cyan", "vivid"]),
        ("bergsee", ["mountains", "lake", "reflection"]),
        ("spiegelung", ["reflection", "lake"]),
        ("spiegelt", ["reflection", "lake"]),
        ("reflection", ["reflection", "lake"]),
        ("mirror", ["reflection", "lake"]),
        ("ozean", ["ocean", "waves", "blue"]),
        ("ocean", ["ocean", "waves", "blue"]),
        ("meeres", ["ocean", "waves"]),
        ("meer", ["ocean", "waves", "blue"]),
        ("sea", ["ocean", "waves", "blue"]),
        ("wasser", ["lake", "reflection", "waves"]),
        ("water", ["lake", "reflection", "waves"]),
        ("wellen", ["waves", "ocean"]),
        ("waves", ["waves", "ocean"]),
        ("see", ["lake", "reflection"]),
        ("lake", ["lake", "reflection"]),
        ("eisberg", ["arctic", "glacier", "snow", "cool", "cyan"]),
        ("gletscher", ["arctic", "glacier", "snow", "cool", "cyan"]),
        ("glacier", ["arctic", "glacier", "snow", "cool"]),
        ("arktis", ["arctic", "glacier", "snow", "cool"]),
        ("arctic", ["arctic", "glacier", "snow", "cool"]),
        ("winter", ["snow", "cool", "white"]),
        ("verschneit", ["snow", "white"]),
        ("schnee", ["snow", "white"]),
        ("snowy", ["snow", "white"]),
        ("snow", ["snow", "white"]),
        ("eis", ["arctic", "glacier", "cyan"]),
        ("ice", ["arctic", "glacier", "cyan"]),
        ("schlucht", ["canyon", "crimson", "orange"]),
        ("canyon", ["canyon", "crimson", "orange"]),
        ("mesa", ["canyon", "desert", "orange"]),
        # Space & Cosmos
        ("weltraum", ["space", "stars", "dark"]),
        ("kosmos", ["space", "galaxy", "stars"]),
        ("cosmos", ["space", "galaxy", "stars"]),
        ("cosmic", ["space", "nebula", "stars", "purple"]),
        ("galaxie", ["galaxy", "nebula", "space", "stars"]),
        ("galaxy", ["galaxy", "nebula", "space", "stars"]),
        ("nebula", ["nebula", "space", "stars", "glowing"]),
        ("saturn", ["planet", "rings", "space", "stars", "gold"]),
        ("ringplanet", ["planet", "rings", "space", "stars"]),
        ("planeten", ["planet", "space", "stars"]),
        ("planet", ["planet", "space", "stars"]),
        ("mars", ["planet", "red", "crimson", "space"]),
        ("ringe", ["rings", "planet"]),
        ("rings", ["rings", "planet"]),
        ("space", ["space", "stars", "dark"]),
        ("sterne", ["stars", "night"]),
        ("stern", ["stars"]),
        ("stars", ["stars", "night"]),
        ("starry", ["stars", "night"]),
        # Abstract / Geometric
        ("kristall", ["crystal", "prism", "glowing", "cyan"]),
        ("crystal", ["crystal", "prism", "glowing"]),
        ("prisma", ["prism", "crystal", "vivid", "glowing"]),
        ("prism", ["prism", "crystal", "vivid", "glowing"]),
        ("geometrisch", ["prism", "grid", "abstract"]),
        ("geometric", ["prism", "grid", "abstract"]),
        ("abstrakt", ["abstract", "prism", "vivid"]),
        ("abstract", ["abstract", "prism", "vivid"]),
        # Celestial & Weather Details
        ("sichelmond", ["moon", "crescent", "night"]),
        ("vollmond", ["moon", "night", "glowing"]),
        ("crescent", ["moon", "crescent", "night"]),
        ("zwei monde", ["twin_moons", "moon", "space"]),
        ("mond", ["moon"]),
        ("moon", ["moon"]),
        ("sonne", ["sun", "glowing"]),
        ("sun", ["sun", "glowing"]),
        ("wolken", ["clouds"]),
        ("wolke", ["clouds"]),
        ("clouds", ["clouds"]),
        ("cloudy", ["clouds"]),
        ("nebel", ["nebula", "fog"]),
        ("dunst", ["fog"]),
        ("mist", ["fog"]),
        ("fog", ["fog"]),
        ("regen", ["rain", "reflection"]),
        ("rain", ["rain", "reflection"]),
        ("segelboot", ["boat", "ocean"]),
        ("boot", ["boat"]),
        ("boat", ["boat"]),
        ("schiff", ["boat", "ocean"]),
        ("feuerwerk", ["fireworks", "night", "vivid", "glowing"]),
        ("fireworks", ["fireworks", "night", "vivid", "glowing"]),
        ("neonlichter", ["neon", "glowing", "cyberpunk"]),
        ("neon", ["neon", "glowing", "vivid"]),
        # Colors & Mood
        ("smaragd", ["emerald", "green", "vivid"]),
        ("emerald", ["emerald", "green", "vivid"]),
        ("tuerkis", ["cyan", "blue", "green"]),
        ("turquoise", ["cyan", "blue"]),
        ("cyan", ["cyan"]),
        ("teal", ["cyan", "green"]),
        ("karmin", ["crimson", "red"]),
        ("crimson", ["crimson", "red"]),
        ("scarlet", ["red", "vivid"]),
        ("violett", ["purple", "vivid"]),
        ("violet", ["purple"]),
        ("purple", ["purple"]),
        ("magenta", ["pink", "purple", "neon"]),
        ("lila", ["purple"]),
        ("rosa", ["pink", "pastel"]),
        ("pink", ["pink"]),
        ("orange", ["orange", "warm"]),
        ("bernstein", ["orange", "gold", "warm"]),
        ("amber", ["orange", "gold", "warm"]),
        ("gelb", ["gold", "warm"]),
        ("yellow", ["gold", "warm"]),
        ("gold", ["gold", "warm"]),
        ("gruen", ["green"]),
        ("green", ["green"]),
        ("blau", ["blue"]),
        ("blue", ["blue"]),
        ("azur", ["blue", "cyan"]),
        ("rot", ["red"]),
        ("red", ["red"]),
        ("weiss", ["white"]),
        ("white", ["white"]),
        ("schwarz", ["dark"]),
        ("black", ["dark"]),
        ("dunkel", ["dark"]),
        ("dark", ["dark"]),
        ("leuchtend", ["glowing", "vivid"]),
        ("strahlend", ["glowing", "vivid"]),
        ("glowing", ["glowing", "vivid"]),
        ("vivid", ["vivid"]),
        ("pastell", ["pastel"]),
        ("pastel", ["pastel"]),
        ("friedlich", ["peaceful"]),
        ("ruhig", ["peaceful"]),
        ("dramatisch", ["dramatic"]),
        ("dramatic", ["dramatic"]),
        ("warm", ["warm"]),
        ("kalt", ["cool"]),
        ("cool", ["cool"]),
    ],
    key=lambda item: len(item[0]),
    reverse=True,
)

STOPWORDS = {
    "ein", "eine", "einen", "einem", "einer", "der", "die", "das", "den", "dem",
    "und", "mit", "ueber", "unter", "auf", "im", "in", "am", "an", "bei", "von",
    "vor", "hinter", "zu", "zum", "zur", "a", "an", "the", "with", "over",
    "under", "on", "in", "at", "by", "of", "and", "from", "into", "aus", "sehr",
    "bild", "foto", "gemalde", "gemaelde", "image", "picture", "scene", "view",
}


@dataclass
class EncodedPrompt:
    token_ids: torch.Tensor       # [MAX_SEQ_LEN] long
    attention_mask: torch.Tensor  # [MAX_SEQ_LEN] bool (True = valid token)
    tokens: List[str]             # Human-readable labels per active token slot
    matched_concepts: List[str]   # Canonical concepts extracted from prompt


def normalize_word(word: str) -> str:
    w = word.lower().strip()
    w = (
        w.replace("ä", "ae")
        .replace("ö", "oe")
        .replace("ü", "ue")
        .replace("ß", "ss")
    )
    return re.sub(r"[^a-z0-9_]", "", w)


def _hash_surface_token(norm_word: str) -> int:
    """Deterministic subword/surface bucket in [NEXT_SURFACE_ID, VOCAB_SIZE - 1]."""
    span = VOCAB_SIZE - NEXT_SURFACE_ID
    digest = hashlib.blake2b(norm_word.encode("utf-8"), digest_size=4).digest()
    val = int.from_bytes(digest, "little")
    return NEXT_SURFACE_ID + (val % span)


class AetherTokenizer:
    """Self-contained compositional tokenizer for German and English prompts."""

    vocab_size: int = VOCAB_SIZE
    max_seq_len: int = MAX_SEQ_LEN

    def encode_null(self) -> EncodedPrompt:
        ids = [PAD_ID] * MAX_SEQ_LEN
        mask = [False] * MAX_SEQ_LEN
        ids[0] = BOS_ID
        ids[1] = NULL_ID
        ids[2] = EOS_ID
        mask[0] = mask[1] = mask[2] = True
        return EncodedPrompt(
            token_ids=torch.tensor(ids, dtype=torch.long),
            attention_mask=torch.tensor(mask, dtype=torch.bool),
            tokens=["<bos>", "<uncond>", "<eos>"],
            matched_concepts=[],
        )

    def encode(self, prompt: str) -> EncodedPrompt:
        clean_prompt = (prompt or "").strip()
        if not clean_prompt:
            return self.encode_null()

        raw_words = re.findall(r"[A-Za-zÄÖÜäöüß0-9]+", clean_prompt)
        ids: List[int] = [BOS_ID]
        labels: List[str] = ["<bos>"]
        seen_concepts: List[str] = []

        # Check multi-word phrase first
        norm_full = " ".join(normalize_word(w) for w in raw_words)
        if "zwei monde" in norm_full or "two moons" in norm_full or "twin moons" in norm_full:
            cid = CONCEPT_TO_ID["twin_moons"]
            ids.append(cid)
            labels.append("zwei monde")
            seen_concepts.append("twin_moons")

        for orig_w in raw_words:
            norm_w = normalize_word(orig_w)
            if not norm_w or norm_w in STOPWORDS:
                continue

            word_concepts: List[str] = []
            # Special disambiguation: "nebel" in space context vs weather fog
            for stem, mapped in STEM_RULES:
                if stem in norm_w:
                    # Avoid short stem false positives inside unrelated words
                    if len(stem) <= 3 and norm_w != stem and not norm_w.endswith(stem) and not norm_w.startswith(stem):
                        continue
                    for c in mapped:
                        if c not in word_concepts:
                            word_concepts.append(c)

            if word_concepts:
                # Primary concept gets the user's surface word label for Cross-Attention inspection
                primary = word_concepts[0]
                if len(ids) < MAX_SEQ_LEN - 1:
                    ids.append(CONCEPT_TO_ID[primary])
                    labels.append(orig_w)
                for c in word_concepts:
                    if c not in seen_concepts:
                        seen_concepts.append(c)
                # Append secondary implied concepts so compositional conditioning gets full richness
                for extra_c in word_concepts[1:3]:
                    cid = CONCEPT_TO_ID[extra_c]
                    if cid not in ids and len(ids) < MAX_SEQ_LEN - 1:
                        ids.append(cid)
                        labels.append(f"{orig_w}({extra_c})")
            else:
                if len(ids) < MAX_SEQ_LEN - 1:
                    ids.append(_hash_surface_token(norm_w))
                    labels.append(orig_w)

        if len(ids) == 1:
            # Prompt contained only stopwords -> hash raw prompt
            ids.append(_hash_surface_token(norm_full or "default"))
            labels.append(clean_prompt[:16])

        ids.append(EOS_ID)
        labels.append("<eos>")

        mask = [True] * len(ids) + [False] * (MAX_SEQ_LEN - len(ids))
        padded_ids = ids + [PAD_ID] * (MAX_SEQ_LEN - len(ids))

        return EncodedPrompt(
            token_ids=torch.tensor(padded_ids[:MAX_SEQ_LEN], dtype=torch.long),
            attention_mask=torch.tensor(mask[:MAX_SEQ_LEN], dtype=torch.bool),
            tokens=labels[:MAX_SEQ_LEN],
            matched_concepts=seen_concepts,
        )

    def encode_batch(self, prompts: List[str], drop_prob: float = 0.0) -> Tuple[torch.Tensor, torch.Tensor]:
        batch_ids = []
        batch_masks = []
        null_enc = self.encode_null()
        for p in prompts:
            if drop_prob > 0.0 and torch.rand(1).item() < drop_prob:
                enc = null_enc
            else:
                enc = self.encode(p)
            batch_ids.append(enc.token_ids)
            batch_masks.append(enc.attention_mask)
        return torch.stack(batch_ids, dim=0), torch.stack(batch_masks, dim=0)
