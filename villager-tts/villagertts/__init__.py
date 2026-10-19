"""Villager TTS: a text-to-"speech" engine that talks like a Minecraft villager."""

from .engine import Speech, VillagerTTS, synthesize
from .events import EVENT_LIST
from .voice import VOICES, Voice, get_voice

__all__ = ["VillagerTTS", "Speech", "synthesize", "Voice", "VOICES", "get_voice", "EVENT_LIST"]
__version__ = "0.1.0"
