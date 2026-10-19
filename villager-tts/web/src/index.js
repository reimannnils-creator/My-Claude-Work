// Public surface of the villager-tts port.
export { VillagerTTS, Speech, synthesize, runAsync, runSync } from "./engine.js";
export { VOICES, get_voice, makeVoice, withVoice, voiceFromDict } from "./voice.js";
export { EVENT_LIST, VARIANTS } from "./events.js";
export { encodeWav, decodeWav } from "./wav.js";
export { detect_lang, parse, number_to_words } from "./textproc.js";
export { syllabify, g2p } from "./phonology.js";
export { hash32, hash01, hash_pm } from "./util.js";
export { ltasBands, pitchTrack, spectrogram, CENTERS } from "./analysis.js";
