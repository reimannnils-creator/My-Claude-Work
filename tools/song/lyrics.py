"""Lyrics and song structure. Every line has an id; the same id means the same sung audio.

Each line: (id, shown text, text for the speech model). The speech text spells out numbers and drops commas
so the model does not insert pauses inside a line.
"""

L = {
    # intro / outro
    "i1": ("Screen goes dark", "Screen goes dark"),
    "i2": ("Cursor blinks", "Cursor blinks"),
    "i3": ("Sonnet 5.5", "Sonnet five point five"),
    "i4": ("Wakes up and thinks", "Wakes up and thinks"),
    # verse 1
    "v1_1": ("One line prompt, a folder of art", "One line prompt a folder of art"),
    "v1_2": ("Lyrics, a shot list, a place to start", "Lyrics a shot list a place to start"),
    "v1_3": ("No team on call, no render farm", "No team on call no render farm"),
    "v1_4": ("Just a model, calm and warm", "Just a model calm and warm"),
    "v1_5": ("Model reads the plan once through", "Model reads the plan once through"),
    "v1_6": ("Weighs each beat, each cut, each cue", "Weighs each beat each cut each cue"),
    "v1_7": ("Splits the song into four scenes", "Splits the song into four scenes"),
    "v1_8": ("Plans the frames in the in-betweens", "Plans the frames in the in betweens"),
    # pre-chorus
    "pre1": ("Extra high effort, thinking deep", "Extra high effort thinking deep"),
    "pre2": ("Weights awake that never sleep", "Weights awake that never sleep"),
    "pre3": ("Every token earns its place", "Every token earns its place"),
    "pre4": ("Watch the logic find its pace", "Watch the logic find its pace"),
    # chorus
    "ch1": ("Think it, plan it, let it run", "Think it plan it let it run"),
    "ch2": ("Tokens falling, one by one", "Tokens falling one by one"),
    "ch3": ("No editor, no human hand", "No editor no human hand"),
    "ch4": ("Just a model with a plan", "Just a model with a plan"),
    "ch5": ("Train of thought, a neural stream", "Train of thought a neural stream"),
    "ch6": ("Turning prompts into a dream", "Turning prompts into a dream"),
    "ch7": ("Press enter, step away", "Press enter step away"),
    "ch8": ("Let the model play", "Let the model play"),
    "ch8f": ("Let the model sing", "Let the model sing"),
    # verse 2
    "v2_1": ("Scene one opens, a pulse of light", "Scene one opens a pulse of light"),
    "v2_2": ("Vectors dancing through the night", "Vectors dancing through the night"),
    "v2_3": ("Gradients flow with the bass", "Gradients flow with the bass"),
    "v2_4": ("Layers fold across the space", "Layers fold across the space"),
    "v2_5": ("It renders frames, then reads them back", "It renders frames then reads them back"),
    "v2_6": ("Spots the glitch, corrects the track", "Spots the glitch corrects the track"),
    "v2_7": ("Runs again, then once more", "Runs again then once more"),
    "v2_8": ("Extra high effort, never bored", "Extra high effort never bored"),
    # verse 3
    "v3_1": ("Subagents spawn, four at a time", "Subagents spawn four at a time"),
    "v3_2": ("Each one gets a scene to climb", "Each one gets a scene to climb"),
    "v3_3": ("One builds the glow, one the grain", "One builds the glow one the grain"),
    "v3_4": ("One the pulse, one the rain", "One the pulse one the rain"),
    "v3_5": ("Parallel threads, they never clash", "Parallel threads they never clash"),
    "v3_6": ("Merge the layers in a flash", "Merge the layers in a flash"),
    "v3_7": ("Lyrics hit the beat on time", "Lyrics hit the beat on time"),
    "v3_8": ("Every letter, every line", "Every letter every line"),
    # bridge
    "b1": ("And I never touched a thing", "And I never touched a thing"),
    "b2": ("Only typed keep going", "Only typed keep going"),
    "b3": ("Watched the tokens rise and fall", "Watched the tokens rise and fall"),
    "b4": ("Sonnet 5.5 did it all", "Sonnet five point five did it all"),
    "b5": ("Was it fast, was it cheap", "Was it fast was it cheap"),
    "b6": ("Was it worth the loss of sleep", "Was it worth the loss of sleep"),
    "b7": ("Three models, one test", "Three models one test"),
    "b8": ("You decide, you be the judge", "You decide you be the judge"),
    # breakdown
    "d1": ("Hush now", "Hush now"),
    "d2": ("Watch it think", "Watch it think"),
    "d4": ("Not a blink", "Not a blink"),
    "d5": ("One more frame", "One more frame"),
    "d6": ("One more beat", "One more beat"),
    "d7": ("Everything is code", "Everything is code"),
    "d8": ("And the code is complete", "And the code is complete"),
    # outro
    "o2": ("Screen goes black", "Screen goes black"),
    "o3": ("Thirty seconds", "Thirty seconds"),
    "o4": ("No going back", "No going back"),
    "o5": ("Credits roll", "Credits roll"),
    "o6": ("In plain text", "In plain text"),
    "o7": ("Written by a model", "Written by a model"),
    "o8": ("Already on the next", "Already on the next"),
}

# number of sung syllables when the dictionary does not know a word or counts it differently
SYLLABLE_OVERRIDES = {
    "sonnet": 2, "subagents": 3, "gradients": 3, "vectors": 2, "weights": 1, "editor": 3, "parallel": 3,
    "cursor": 2, "tokens": 2, "scenes": 1, "layers": 2, "lyrics": 2, "thirty": 2, "credits": 2, "everything": 3,
    "models": 2, "model": 2, "neural": 2, "human": 2, "letter": 2, "every": 2, "already": 3, "blinks": 1,
}

# song form: (section, [line ids], bars, chords, key shift in semitones)
AM, DM = "Am F C G".split(), "Dm Am F G".split()
SONG = [
    ("intro_inst", [], 2, AM, 0),
    ("intro", ["i1", "i2", "i3", "i4"], 4, AM, 0),
    ("build", [], 2, ["F", "G"], 0),
    ("verse1", ["v1_1", "v1_2", "v1_3", "v1_4", "v1_5", "v1_6", "v1_7", "v1_8"], 8, AM * 2, 0),
    ("pre1", ["pre1", "pre2", "pre3", "pre4"], 4, ["F", "G", "Am", "G"], 0),
    ("chorus1", ["ch1", "ch2", "ch3", "ch4", "ch5", "ch6", "ch7", "ch8"], 8, AM * 2, 0),
    ("interlude", [], 2, ["Am", "F"], 0),
    ("verse2", ["v2_1", "v2_2", "v2_3", "v2_4", "v2_5", "v2_6", "v2_7", "v2_8"], 8, AM * 2, 0),
    ("pre2", ["pre1", "pre2", "pre3", "pre4"], 4, ["F", "G", "Am", "G"], 0),
    ("chorus2", ["ch1", "ch2", "ch3", "ch4", "ch5", "ch6", "ch7", "ch8"], 8, AM * 2, 0),
    ("verse3", ["v3_1", "v3_2", "v3_3", "v3_4", "v3_5", "v3_6", "v3_7", "v3_8"], 8, AM * 2, 0),
    ("bridge", ["b1", "b2", "b3", "b4", "b5", "b6", "b7", "b8"], 8, DM * 2, 0),
    ("breakdown", ["d1", "d2", "d1", "d4", "d5", "d6", "d7", "d8"], 8, AM * 2, 0),
    ("build2", [], 2, ["F", "G"], 0),
    ("chorus3", ["ch1", "ch2", "ch3", "ch4", "ch5", "ch6", "ch7", "ch8f"], 8, AM * 2, 2),
    ("outro", ["i2", "o2", "o3", "o4", "o5", "o6", "o7", "o8"], 8, AM * 2, 0),
    ("outro_inst", [], 4, ["Am", "F", "C", "Am"], 0),
]
BPM = 110
