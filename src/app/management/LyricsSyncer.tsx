"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Undo2, Loader2, Wand2, Minus, Plus } from "lucide-react";
import { useSecureAudio } from "@/hooks/useSecureAudio";
import {
  activeLineIndex,
  formatTimestamp,
  isSungLine,
  parseLyrics,
  serializeLyrics,
} from "@/lib/lyrics";

const NUDGE_SECONDS = 0.25;

type Alignment = {
  // Un tiempo por línea de la letra; null en las que no se cantan.
  times: (number | null)[];
  // Líneas que no se reconocieron en el audio.
  doubtful: number[];
  matched: number;
  total: number;
  // false si casi ningún verso coincide con lo que se canta.
  reliable: boolean;
};

type AlignNotice = { tone: "ok" | "error"; text: string };

/**
 * Sincronizador de letra. Dos formas de trabajar:
 * - Marcar: reproducir y pulsar Espacio al empezar cada línea.
 * - Revisar: la varita escucha la canción en el servidor y pone el tiempo de
 *   cada verso; después se corrigen solo las líneas que fallen (tocar la línea la reproduce desde ahí; − / +
 *   ajustan su tiempo, Espacio le pone el segundo actual).
 * El resultado se guarda en formato LRC dentro del mismo campo de letra.
 */
export default function LyricsSyncer({
  trackId,
  lyrics,
  onChange,
  onDone,
}: {
  trackId: number;
  lyrics: string;
  onChange: (lyrics: string) => void;
  onDone: () => void;
}) {
  const [playing, setPlaying] = useState(false);
  const audio = useSecureAudio({ onEnded: () => setPlaying(false) });
  const lines = useMemo(() => parseLyrics(lyrics), [lyrics]);
  const sungIndexes = useMemo(
    () => lines.map((l, i) => (isSungLine(l) ? i : -1)).filter((i) => i >= 0),
    [lines]
  );
  // Línea seleccionada: la que recibe la próxima marca o los ajustes − / +.
  const [selected, setSelected] = useState<number | undefined>(() => sungIndexes[0]);
  // Historial para deshacer: letra antes de cada cambio.
  const [history, setHistory] = useState<string[]>([]);
  const lineRefs = useRef<(HTMLLIElement | null)[]>([]);
  const [aligning, setAligning] = useState(false);
  const [alignNotice, setAlignNotice] = useState<AlignNotice | null>(null);
  const [doubtful, setDoubtful] = useState<ReadonlySet<number>>(new Set());
  const alignRequest = useRef<AbortController | null>(null);
  useEffect(() => () => alignRequest.current?.abort(), []);

  const ready = audio.readyTrackId === String(trackId);
  const playingLine = activeLineIndex(lines, audio.time);

  useEffect(() => {
    audio.load(String(trackId));
  }, [trackId]);

  useEffect(() => {
    if (playing && ready) audio.play();
    else audio.pause();
  }, [playing, ready]);

  useEffect(() => {
    if (selected === undefined) return;
    lineRefs.current[selected]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selected]);

  const commit = useCallback(
    (next: typeof lines) => {
      setHistory((h) => [...h.slice(-49), lyrics]);
      onChange(serializeLyrics(next));
    },
    [lyrics, onChange]
  );

  const setLineTime = useCallback(
    (index: number, time: number | null) => {
      commit(lines.map((l, i) => (i === index ? { ...l, time } : l)));
    },
    [lines, commit]
  );

  // Marca la línea seleccionada con el segundo actual y pasa a la siguiente.
  const mark = useCallback(() => {
    if (selected === undefined || !ready || aligning) return;
    setLineTime(selected, Math.round(audio.getTime() * 100) / 100);
    setSelected(sungIndexes.find((i) => i > selected));
    if (!playing) setPlaying(true);
  }, [selected, ready, aligning, audio.getTime, playing, setLineTime, sungIndexes]);

  const nudge = (index: number, delta: number) => {
    const t = lines[index].time;
    if (t === null) return;
    setLineTime(index, Math.max(0, Math.round((t + delta) * 100) / 100));
  };

  // Tocar una línea la selecciona y la reproduce desde un poco antes.
  const selectLine = (index: number) => {
    setSelected(index);
    const t = lines[index].time;
    if (t !== null && ready) {
      audio.seek(Math.max(0, t - 1.5));
      setPlaying(true);
    }
  };

  const undo = useCallback(() => {
    const prev = history[history.length - 1];
    if (prev === undefined) return;
    setHistory((h) => h.slice(0, -1));
    onChange(prev);
  }, [history, onChange]);

  // Varita: el servidor escucha la canción y devuelve el tiempo de cada verso.
  const autoAlign = async () => {
    if (aligning) return;
    const controller = new AbortController();
    alignRequest.current = controller;
    setAligning(true);
    setAlignNotice(null);
    setPlaying(false);
    try {
      const res = await fetch("/api/management/align-lyrics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trackId, lyrics }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAlignNotice({ tone: "error", text: data.error || "No se pudo sincronizar la letra" });
        return;
      }
      const result = data as Alignment;
      setDoubtful(new Set(result.doubtful));
      if (!result.reliable) {
        setAlignNotice({
          tone: "error",
          text: `Solo se reconocieron ${result.matched} de ${result.total} versos: la letra no parece ser la que se canta. Corrígela y vuelve a probar; los tiempos no se han cambiado.`,
        });
        return;
      }
      commit(lines.map((l, i) => ({ ...l, time: result.times[i] ?? null })));
      setSelected(result.doubtful[0] ?? sungIndexes[0]);
      setAlignNotice({
        tone: "ok",
        text:
          result.doubtful.length === 0
            ? `Los ${result.total} versos se reconocieron en el audio. Escúchala y pulsa Guardar.`
            : `${result.matched} de ${result.total} versos reconocidos. Revisa los marcados en rojo: no coinciden con lo que se canta.`,
      });
    } catch {
      if (!controller.signal.aborted) {
        setAlignNotice({ tone: "error", text: "No se pudo sincronizar la letra" });
      }
    } finally {
      if (!controller.signal.aborted) setAligning(false);
    }
  };

  const clearAll = () => {
    commit(lines.map((l) => ({ ...l, time: null })));
    setDoubtful(new Set());
    setAlignNotice(null);
    setSelected(sungIndexes[0]);
    audio.seek(0);
    setPlaying(false);
  };

  // Atajos: Espacio/Enter marca, Retroceso deshace, ← → mueven 5 s,
  // ↑ ↓ adelantan/atrasan la línea seleccionada.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "TEXTAREA" || target.tagName === "INPUT")) return;
      if (aligning) return;
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        mark();
      } else if (e.key === "Backspace") {
        e.preventDefault();
        undo();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        audio.seek(audio.time - 5);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        audio.seek(audio.time + 5);
      } else if ((e.key === "ArrowUp" || e.key === "ArrowDown") && selected !== undefined) {
        e.preventDefault();
        nudge(selected, e.key === "ArrowUp" ? -NUDGE_SECONDS : NUDGE_SECONDS);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const iconButton =
    "flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-white disabled:opacity-30 cursor-pointer";

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 p-2">
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          disabled={!ready}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-black disabled:opacity-40 cursor-pointer"
          aria-label={playing ? "Pausar" : "Reproducir"}
        >
          {!ready ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : playing ? (
            <Pause className="h-4 w-4 fill-current" />
          ) : (
            <Play className="h-4 w-4 fill-current ml-0.5" />
          )}
        </button>
        <span className="font-mono text-xs tabular-nums text-zinc-400">
          {formatTimestamp(audio.time).slice(1, -1)}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <button type="button" onClick={autoAlign} disabled={aligning} title="Sincronizar con la voz" aria-label="Sincronizar con la voz" className={iconButton}>
            {aligning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
          </button>
          <button type="button" onClick={undo} disabled={aligning || history.length === 0} title="Deshacer (Retroceso)" className={iconButton}>
            <Undo2 className="h-4 w-4" />
          </button>
          <button type="button" onClick={clearAll} disabled={aligning} title="Borrar todos los tiempos" className={iconButton}>
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {(aligning || alignNotice) && (
        <p
          role="status"
          className={`rounded-xl border px-3 py-2 text-xs leading-relaxed ${alignNotice?.tone === "error" ? "border-red-500/30 bg-red-500/10 text-red-300" : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"}`}
        >
          {aligning ? "Escuchando la canción para sincronizar la letra. Suele tardar entre uno y dos minutos…" : alignNotice?.text}
        </p>
      )}

      <ol inert={aligning} className={`${aligning ? "opacity-50 " : ""}max-h-80 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-900/60 px-2 py-2 text-sm leading-relaxed`}>
        {lines.map((line, i) => {
          if (!isSungLine(line)) {
            return (
              <li key={i} className="px-2 py-0.5 text-xs text-zinc-600">
                {line.text || " "}
              </li>
            );
          }
          const isSelected = i === selected;
          const isPlayingLine = i === playingLine && playing;
          return (
            <li
              key={i}
              ref={(el) => { lineRefs.current[i] = el; }}
              className={`group flex items-center gap-2 rounded-md px-2 py-1 ${isSelected ? "bg-emerald-500/15 ring-1 ring-emerald-500/40" : "hover:bg-zinc-800/60"}`}
            >
              <span
                title={doubtful.has(i) ? "No se reconoció en el audio" : undefined}
                className={`w-14 shrink-0 font-mono text-[11px] tabular-nums ${doubtful.has(i) ? "font-bold text-red-400" : "text-emerald-400/80"}`}
              >
                {line.time !== null ? formatTimestamp(line.time).slice(1, -1) : "--:--.--"}
              </span>
              <button
                type="button"
                onClick={() => selectLine(i)}
                className={`flex-1 text-left cursor-pointer ${isPlayingLine ? "text-white font-semibold" : line.time !== null ? "text-zinc-300" : "text-zinc-500"}`}
              >
                {line.text}
              </button>
              {line.time !== null && (
                <span className={`flex shrink-0 items-center ${isSelected ? "" : "opacity-0 group-hover:opacity-100"}`}>
                  <button
                    type="button"
                    onClick={() => nudge(i, -NUDGE_SECONDS)}
                    title="Antes (↑)"
                    className="flex h-6 w-6 items-center justify-center rounded text-zinc-400 hover:bg-zinc-700 hover:text-white cursor-pointer"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => nudge(i, NUDGE_SECONDS)}
                    title="Después (↓)"
                    className="flex h-6 w-6 items-center justify-center rounded text-zinc-400 hover:bg-zinc-700 hover:text-white cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ol>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={mark}
          disabled={!ready || aligning || selected === undefined}
          className="flex-1 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-black hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
        >
          {selected === undefined ? "Toca una línea para corregirla" : "Marcar línea (Espacio)"}
        </button>
        <button
          type="button"
          onClick={onDone}
          className="rounded-xl border border-zinc-800 px-4 py-2.5 text-sm font-semibold text-zinc-300 hover:bg-zinc-900 cursor-pointer"
        >
          Listo
        </button>
      </div>
      <p className="text-[11px] leading-relaxed text-zinc-500">
        <Wand2 className="inline h-3 w-3" /> escucha la canción y sincroniza la letra. Toca una línea para escucharla;
        si entra antes o después, ajústala con <kbd className="text-zinc-300">− +</kbd> (o{" "}
        <kbd className="text-zinc-300">↑ ↓</kbd>), o pulsa <kbd className="text-zinc-300">Espacio</kbd>{" "}
        justo cuando empiece. <kbd className="text-zinc-300">← →</kbd> mueven 5 s. Después pulsa Guardar.
      </p>
    </div>
  );
}
