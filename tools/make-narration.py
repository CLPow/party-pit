import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro import KPipeline

REPO = 'hexgrad/Kokoro-82M-v1.1-zh'
OUT = Path(__file__).resolve().parent.parent / 'hi-fan-tian' / 'audio'
VOICE = {'zh': 'zm_010', 'en': 'bf_vale'}
LINES = json.loads((Path(__file__).resolve().parent / 'narration-lines.json').read_text(encoding='utf8'))


def numbers(lang):
    if lang == 'zh':
        return {f'n{i}': f'{i}号' for i in range(1, 41)}
    return {f'n{i}': f'Number {i}' for i in range(1, 41)}


def render(lang, only=None):
    pipe = KPipeline(lang_code='z' if lang == 'zh' else 'b', repo_id=REPO)
    lines = {**LINES[lang], **numbers(lang)}
    folder = OUT / lang
    folder.mkdir(parents=True, exist_ok=True)
    for key, text in lines.items():
        if only and key not in only:
            continue
        audio = [a for _, _, a in pipe(text, voice=VOICE[lang], speed=0.92 if lang == 'zh' else 0.95)]
        wav = np.concatenate(audio)
        tmp = folder / f'{key}.wav'
        sf.write(tmp, wav, 24000)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(tmp), '-af', 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,loudnorm=I=-16:TP=-1.5', '-ac', '1', '-b:a', '40k', str(folder / f'{key}.mp3')], check=True)
        tmp.unlink()
        print(lang, key)


if __name__ == '__main__':
    langs = sys.argv[1:] or ['zh', 'en']
    for lang in langs:
        render(lang)
