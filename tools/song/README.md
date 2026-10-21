# Song build

Sung from a spoken voice and built around it: `lyrics.py` (lines, form), `phonetics.py` (syllables),
`melody.py` (pitch shapes, rhythm, chords), `vocals.py` (WORLD vocoder), `instrumental.py` (synths and drums),
`build_song.py` (levels, mix, master). Needs `numpy scipy pyworld pedalboard cmudict matplotlib` and ffmpeg.

Each line id in `lyrics.py` expects `tts/<id>.wav` (one spoken take of the line, 44.1 kHz) in `$SONG_WORK`.

    python build_song.py --name my_song                 # whole song
    python build_song.py --only chorus1 --name preview  # one section, cropped
    python test_vocals.py ch1,ch2 chorus1               # check syllable split and pitch of single lines
