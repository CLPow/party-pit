import difflib
import json
import os
import re
import subprocess
import sys
import types
from pathlib import Path

COSY = Path(os.environ.get('COSYVOICE_DIR', 'D:/TTS/CosyVoice'))
WHISPER = os.environ.get('WHISPER_MODEL', 'D:/VideoEdit/models/large-v3.pt')
HERE = Path(__file__).resolve().parent
OUT = HERE.parent / 'hi-fan-tian' / 'audio'
PROMPT = str(HERE / 'narration-prompt.wav')
LINES = json.loads((HERE / 'narration-lines.json').read_text(encoding='utf8'))
STYLE = {
    'zh': 'You are a helpful assistant. 请用低沉、沉稳、缓慢而有威严的狼人杀法官语气，像夜晚主持游戏一样说。<|endofprompt|>',
    'en': 'You are a helpful assistant. Speak as a calm, deep, slow and commanding game master narrating a night of Werewolf.<|endofprompt|>',
}

sys.path[:0] = [str(COSY), str(COSY / 'third_party' / 'Matcha-TTS')]
os.chdir(COSY)
stub = types.ModuleType('torch.distributed.tensor')
for name in ('DTensor', 'Placement', 'Replicate', 'Shard'):
    setattr(stub, name, type(name, (), {}))
sys.modules['torch.distributed.tensor'] = stub

import librosa
import numpy as np
import soundfile as sf
import torch
import torchaudio
import whisper


def _load(path, *a, **k):
    d, sr = sf.read(str(path), dtype='float32', always_2d=True)
    return torch.from_numpy(d.T.copy()), sr


torchaudio.load = _load
from cosyvoice.cli.cosyvoice import AutoModel

model = AutoModel(model_dir='pretrained_models/Fun-CosyVoice3-0.5B')
asr = whisper.load_model(WHISPER, device='cuda')


def numbers(lang):
    return {f'n{i}': f'{i}号' if lang == 'zh' else f'Number {i}.' for i in range(1, 41)}


def norm(s, lang):
    s = s.lower()
    return re.sub(r'[^\w]', '', s) if lang == 'zh' else ''.join(re.findall(r"[a-z0-9']+", s))


def check(lang, text, wav):
    y = librosa.resample(wav, orig_sr=model.sample_rate, target_sr=16000)
    f0, voiced, _ = librosa.pyin(y, fmin=60, fmax=400, sr=16000)
    pitch = float(np.nanmedian(f0)) if np.any(voiced) else 0
    heard = asr.transcribe(y.astype(np.float32), language=lang, fp16=False)['text']
    sim = difflib.SequenceMatcher(None, norm(text, lang), norm(heard, lang)).ratio()
    return sim, pitch, heard


def render(lang, only=None):
    lines = {**LINES[lang], **numbers(lang)}
    folder = OUT / lang
    folder.mkdir(parents=True, exist_ok=True)
    for key, text in lines.items():
        if only and key not in only:
            continue
        best = None
        for attempt in range(5):
            torch.manual_seed(1000 + attempt * 77)
            parts = model.inference_instruct2(text, STYLE[lang], PROMPT, stream=False)
            wav = torch.cat([p['tts_speech'] for p in parts], dim=1)[0].cpu().numpy()
            sim, pitch, heard = check(lang, text, wav)
            ok = sim >= (0.92 if lang == 'zh' else 0.9) and 70 < pitch <= 125
            cand = (ok, sim - max(0, pitch - 125) / 100, wav, sim, pitch, heard)
            if best is None or cand[:2] > best[:2]:
                best = cand
            if ok:
                break
        ok, _, wav, sim, pitch, heard = best
        tmp = folder / f'{key}.wav'
        sf.write(str(tmp), wav, model.sample_rate)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(tmp), '-af', 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,loudnorm=I=-16:TP=-1.5', '-ac', '1', '-b:a', '48k', str(folder / f'{key}.mp3')], check=True)
        tmp.unlink()
        print(f"{'OK ' if ok else 'BAD'} {lang} {key} sim={sim:.2f} f0={pitch:.0f} | {heard}", flush=True)


if __name__ == '__main__':
    args = sys.argv[1:]
    only = set(args[1].split(',')) if len(args) > 1 else None
    for lang in [args[0]] if args else ['zh', 'en']:
        render(lang, only)
