# /// script
# requires-python = ">=3.10,<3.13"
# dependencies = ["stable-ts>=2.17", "torch", "requests", "numba>=0.60"]
# ///
"""
Sincroniza la letra de las canciones con su audio.

Escucha la mezcla publicada (media/hls), así que los tiempos son los mismos
que oye el público y sirve para cualquier canción del catálogo:
  1. Whisper transcribe lo que se canta, con el segundo de cada palabra.
  2. La letra guardada se encaja completa contra esa transcripción; los versos
     reconocidos quedan como puntos seguros.
  3. Se afina el inicio de cada verso alineando solo tramos cortos entre esos
     puntos, para que un fallo no arrastre al resto de la canción.
Los versos que no se reconocen en el audio se marcan como dudosos, y si casi
ninguno coincide (la letra no es la que se canta) no se guarda nada.

Es lo que usa la varita del panel (/management). Desde la terminal:
  npm run align -- "Apagar"              # solo esa canción (título o id)
  npm run align -- --dry-run "Apagar"    # muestra el resultado sin guardar
  npm run align                          # todas las que no tengan tiempos
  npm run align -- --force               # rehace también las ya sincronizadas
  npm run align -- --model large-v3      # modelo más preciso (más lento)
"""

from __future__ import annotations

import argparse
import contextlib
import difflib
import json
import re
import subprocess
import sys
import tempfile
import unicodedata
import warnings
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HLS_DIR = ROOT / "media" / "hls"
KEYS_DIR = ROOT / "media" / "keys"
SAMPLE_RATE = 16000

TIMESTAMP_RE = re.compile(r"^\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]\s?")
# Etiquetas de sección: "[Coro]", "**{Puente}**", "(Verso 2)", "**Pre-coro**".
# Debe coincidir con SECTION_RE de src/lib/lyrics.ts.
SECTION_RE = re.compile(
    r"^[*_#\s]*(?:[\[{][^\]}]*[\]}]?|\(?\s*(?:[úu]ltimo\s+)?(?:pre\s*-?\s*)?(?:verso|coro|estribillo|puente|intro|outro|verse|chorus|bridge)(?:\s+(?:final|\d+|[ivx]+|[a-c]))?\s*(?:[—–-][^)]*)?\)?)[*_:\s]*$",
    re.IGNORECASE,
)

# Parecido mínimo para dar dos palabras por iguales (Whisper oye "manta" por
# "mantra") y parte de un verso que debe reconocerse para darlo por bueno.
WORD_SIMILARITY = 0.7
LINE_MATCH = 0.6
# Por debajo de esto, la letra guardada no es la que se canta.
MIN_SONG_MATCH = 0.4
# Versos por tramo al afinar.
GROUP_LINES = 6
# Whisper mete en la primera palabra de un verso el silencio que la precede: su
# final es fiable y su inicio no. Un inicio afinado vale si cae dentro de esa
# palabra (con este margen); si no, se calcula hacia atrás desde el final.
WORD_MARGIN_SECONDS = 0.3
SECONDS_PER_LETTER = 0.09
MIN_WORD_SECONDS = 0.25
# Dos versos más juntos que esto son un fallo de alineación.
MIN_LINE_SECONDS = 0.4


# --- Convex (API HTTP) ------------------------------------------------------

def convex_url() -> str:
    env = (ROOT / ".env.local").read_text(encoding="utf-8")
    match = re.search(r"^NEXT_PUBLIC_CONVEX_URL=(.+)$", env, re.M)
    if not match:
        sys.exit("No se encontró NEXT_PUBLIC_CONVEX_URL en .env.local")
    return match.group(1).strip().strip('"')


def convex_call(kind: str, path: str, args: dict):
    import requests

    res = requests.post(
        f"{convex_url()}/api/{kind}",
        json={"path": path, "args": args, "format": "json"},
        timeout=60,
    )
    res.raise_for_status()
    body = res.json()
    if body.get("status") != "success":
        raise RuntimeError(body.get("errorMessage", body))
    return body["value"]


# --- Letra ------------------------------------------------------------------

def normalize(text: str) -> str:
    text = unicodedata.normalize("NFD", text.lower())
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", "", text)


def strip_timestamp(line: str) -> str:
    return TIMESTAMP_RE.sub("", line, count=1)


def is_sung(line: str) -> bool:
    text = line.strip()
    return text != "" and not SECTION_RE.match(text)


def is_synced(lyrics: str) -> bool:
    return any(TIMESTAMP_RE.match(line) for line in lyrics.split("\n"))


def format_timestamp(seconds: float) -> str:
    total_cs = max(0, round(seconds * 100))
    return f"[{total_cs // 6000:02d}:{total_cs // 100 % 60:02d}.{total_cs % 100:02d}]"


# --- Audio y modelo ---------------------------------------------------------

def load_track_audio(track_id: int):
    """Descifra el HLS local de la canción y lo devuelve en mono a 16 kHz."""
    import numpy as np

    playlist = HLS_DIR / str(track_id) / "index.m3u8"
    key = KEYS_DIR / f"{track_id}.key"
    if not playlist.is_file() or not key.is_file():
        raise RuntimeError("no se encontró el audio de la canción en media/hls")

    text = playlist.read_text(encoding="utf-8").replace("__KEY_URI__", str(key))
    text = re.sub(r"^(?!#)(\S.*)$", lambda m: str(playlist.parent / m.group(1)), text, flags=re.M)
    with tempfile.TemporaryDirectory() as tmp:
        local = Path(tmp) / "index.m3u8"
        local.write_text(text, encoding="utf-8")
        pcm = subprocess.run(
            ["ffmpeg", "-v", "error", "-allowed_extensions", "ALL",
             "-protocol_whitelist", "file,crypto,data", "-i", str(local),
             "-ac", "1", "-ar", str(SAMPLE_RATE), "-f", "s16le", "-"],
            check=True, capture_output=True,
        ).stdout
    return np.frombuffer(pcm, np.int16).astype(np.float32) / 32768.0


_model = None


def load_model(name: str):
    global _model
    if _model is None:
        import stable_whisper

        print(f"Cargando modelo Whisper '{name}' (la primera vez se descarga)...")
        _model = stable_whisper.load_model(name, device="cpu")
    return _model


# --- Alineación -------------------------------------------------------------

def transcribe_words(audio, model) -> list[tuple[str, float, float]]:
    import whisper

    result = whisper.transcribe(
        model, audio, language="es", word_timestamps=True,
        condition_on_previous_text=False, verbose=None,
    )
    words = [(normalize(w["word"]), float(w["start"]), float(w["end"])) for s in result["segments"] for w in s["words"]]
    return [w for w in words if w[0]]


def match_words(lyric: list[str], heard: list[str]) -> dict[int, int]:
    """Encaja la letra completa con lo oído, en orden (Needleman-Wunsch)."""
    cache: dict[tuple[str, str], float] = {}

    def similarity(a: str, b: str) -> float:
        if a == b:
            return 1.0
        if (a, b) not in cache:
            cache[a, b] = difflib.SequenceMatcher(None, a, b).ratio()
        return cache[a, b]

    n, m = len(lyric), len(heard)
    score = [[0.0] * (m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            s = similarity(lyric[i - 1], heard[j - 1])
            diagonal = score[i - 1][j - 1] + s if s >= WORD_SIMILARITY else -1.0
            score[i][j] = max(diagonal, score[i - 1][j], score[i][j - 1])

    pairs: dict[int, int] = {}
    i, j = n, m
    while i and j:
        s = similarity(lyric[i - 1], heard[j - 1])
        if s >= WORD_SIMILARITY and score[i][j] == score[i - 1][j - 1] + s:
            pairs[i - 1] = j - 1
            i, j = i - 1, j - 1
        elif score[i][j] == score[i - 1][j]:
            i -= 1
        else:
            j -= 1
    return pairs


def align_window(audio, model, lines: list[str], start: float, end: float) -> list[float] | None:
    clip = audio[int(start * SAMPLE_RATE) : int(end * SAMPLE_RATE)]
    if len(clip) < SAMPLE_RATE // 2:
        return None
    try:
        result = model.align(clip, "\n".join(lines), language="es", original_split=True, verbose=None)
    except Exception as exc:  # noqa: BLE001 — sin afinar, quedan los puntos seguros
        print(f"  (tramo {start:.0f}-{end:.0f}s sin afinar: {exc})")
        return None
    segments = [s for s in result.segments if s.text.strip()] if result else []
    if len(segments) != len(lines):
        return None
    return [start + float(s.start) for s in segments]


def fill_gaps(times: list[float | None], lines: list[str], duration: float) -> list[float]:
    """Reparte los versos sin tiempo entre sus vecinos, según su longitud."""
    out = list(times)
    i = 0
    while i < len(out):
        if out[i] is not None:
            i += 1
            continue
        j = i
        while j < len(out) and out[j] is None:
            j += 1
        first = max(i - 1, 0)
        t0 = out[i - 1] if i else 0.0
        t1 = out[j] if j < len(out) else duration
        weights = [max(len(l), 8) for l in lines[first:j]]
        acc = weights[0] if i else 0
        for k in range(i, j):
            out[k] = t0 + (t1 - t0) * acc / sum(weights)
            acc += weights[k - first]
        i = j
    return out


def word_onset(word: str, start: float, end: float) -> float:
    return max(start, end - max(MIN_WORD_SECONDS, SECONDS_PER_LETTER * len(word)))


def align_lyrics(audio, lines: list[str], model) -> tuple[list[float], list[bool]]:
    """Segundo de inicio de cada verso y si se reconoció en el audio."""
    duration = len(audio) / SAMPLE_RATE
    heard = transcribe_words(audio, model)

    tokens = [(normalize(w), k) for k, line in enumerate(lines) for w in line.split()]
    tokens = [t for t in tokens if t[0]]
    pairs = match_words([t[0] for t in tokens], [w[0] for w in heard])

    matched = [False] * len(lines)
    anchors: dict[int, tuple[str, float, float]] = {}
    for k in range(len(lines)):
        idx = [i for i, t in enumerate(tokens) if t[1] == k]
        hits = [i for i in idx if i in pairs]
        matched[k] = bool(idx) and len(hits) / len(idx) >= LINE_MATCH
        if matched[k] and idx[0] in pairs:
            anchors[k] = heard[pairs[idx[0]]]
    if sum(matched) < MIN_SONG_MATCH * len(lines):
        return fill_gaps([None] * len(lines), lines, duration), matched

    # Toda la canción de una vez: es lo más preciso donde no se pierde.
    whole = align_window(audio, model, lines, 0.0, duration)

    # Tramos de varios versos que empiezan siempre en un punto seguro.
    starts = [0]
    for k in sorted(anchors):
        if k - starts[-1] >= GROUP_LINES:
            starts.append(k)
    times: list[float | None] = [None] * len(lines)
    for n, first in enumerate(starts):
        last = starts[n + 1] if n + 1 < len(starts) else len(lines)
        begin = max(0.0, anchors[first][1] - 1.0) if first in anchors else 0.0
        end = anchors[last][2] if last < len(lines) else duration
        refined = align_window(audio, model, lines[first:last], begin, end)
        for k in range(first, last):
            candidates = [c for c in (whole and whole[k], refined and refined[k - first]) if c]
            if k in anchors:
                word, start, stop = anchors[k]
                low, high = start - WORD_MARGIN_SECONDS, stop
                times[k] = next((c for c in candidates if low <= c <= high), word_onset(word, start, stop))
            else:
                times[k] = refined[k - first] if refined else None

    # Orden y amontonados: mandan los puntos seguros; lo demás se reparte.
    trusted = sorted(anchors)
    for k in range(len(lines)):
        if k in anchors:
            continue
        before = [times[a] for a in trusted if a < k]
        after = [times[a] for a in trusted if a > k]
        low = max([t for t in before if t is not None], default=0.0)
        high = min([t for t in after if t is not None], default=duration)
        t = times[k]
        if t is None or not low + MIN_LINE_SECONDS <= t <= high - MIN_LINE_SECONDS:
            times[k] = None
    previous = -1.0
    for k, t in enumerate(times):
        if t is None:
            continue
        if t < previous + (0.0 if k in anchors else MIN_LINE_SECONDS):
            times[k] = None
        else:
            previous = t
    return [round(t, 2) for t in fill_gaps(times, lines, duration)], matched


def align_text(track_id: int, lyrics: str, model_name: str) -> dict:
    """Alinea una letra completa; los índices son las líneas del texto."""
    raw = [strip_timestamp(l.rstrip("\r")) for l in lyrics.split("\n")]
    sung = [i for i, l in enumerate(raw) if is_sung(l)]
    if not sung:
        raise RuntimeError("la canción no tiene letra")
    audio = load_track_audio(track_id)
    times, matched = align_lyrics(audio, [raw[i].strip("*_# \t") or raw[i] for i in sung], load_model(model_name))
    by_line: list[float | None] = [None] * len(raw)
    for i, t in zip(sung, times):
        by_line[i] = t
    return {
        "times": by_line,
        "doubtful": [i for i, ok in zip(sung, matched) if not ok],
        "matched": sum(matched),
        "total": len(sung),
        "reliable": sum(matched) >= MIN_SONG_MATCH * len(sung),
        "raw": raw,
    }


# --- Programa ---------------------------------------------------------------

def run_for_panel(track_id: int, model_name: str) -> None:
    """Letra por stdin y JSON por stdout; los mensajes van a stderr."""
    lyrics = sys.stdin.buffer.read().decode("utf-8")
    with contextlib.redirect_stdout(sys.stderr):
        result = align_text(track_id, lyrics, model_name)
    del result["raw"]
    print(json.dumps(result))


def main() -> None:
    warnings.filterwarnings("ignore")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("songs", nargs="*", help="títulos o ids de canciones (por defecto, todas)")
    parser.add_argument("--dry-run", action="store_true", help="muestra el resultado sin guardar en Convex")
    parser.add_argument("--force", action="store_true", help="rehace también canciones ya sincronizadas")
    parser.add_argument("--model", default="medium", help="modelo Whisper: small, medium, large-v3 (defecto: medium)")
    parser.add_argument("--panel-track", type=int, help=argparse.SUPPRESS)
    opts = parser.parse_args()

    if opts.panel_track is not None:
        run_for_panel(opts.panel_track, opts.model)
        return

    catalog = convex_call("query", "catalog:getCatalog", {})
    wanted = {normalize(s) for s in opts.songs}
    done, skipped, failed = [], [], []
    for track in (t for album in catalog for t in album["tracks"]):
        track_id, title = int(track["id"]), track["title"]
        if wanted and normalize(title) not in wanted and str(track_id) not in wanted:
            continue
        lyrics = track.get("lyrics") or ""
        if not lyrics.strip():
            skipped.append(f"{title}: no tiene letra guardada")
            continue
        if is_synced(lyrics) and not (opts.force or opts.dry_run):
            skipped.append(f"{title}: ya está sincronizada (usa --force para rehacerla)")
            continue

        print(f"\n▶ {title} (id {track_id})")
        try:
            result = align_text(track_id, lyrics, opts.model)
        except Exception as exc:  # noqa: BLE001 — se informa y sigue con la siguiente
            failed.append(f"{title}: {exc}")
            continue

        summary = f"{title}: {result['matched']} de {result['total']} versos reconocidos"
        if not result["reliable"]:
            failed.append(f"{summary}; la letra no parece ser la que se canta")
            continue

        out_lines = []
        for i, (line, t) in enumerate(zip(result["raw"], result["times"])):
            out_lines.append(line if t is None else f"{format_timestamp(t)}{line}")
            if t is not None:
                print(f"  {format_timestamp(t)[1:-1]}  {line.strip()}{'  ⚠' if i in result['doubtful'] else ''}")
        if opts.dry_run:
            done.append(f"{summary} (sin guardar)")
            continue
        res = convex_call(
            "mutation", "catalog:updateTrackDetails",
            {"trackId": track_id, "lyrics": "\n".join(out_lines)},
        )
        if res.get("ok"):
            done.append(summary)
        else:
            failed.append(f"{title}: {res.get('error')}")

    print("\n— Resumen —")
    for mark, items in (("✔", done), ("–", skipped), ("✖", failed)):
        for item in items:
            print(f"  {mark} {item}")
    if wanted and not (done or skipped or failed):
        print("  Ninguna canción coincide con lo pedido.")


if __name__ == "__main__":
    main()
