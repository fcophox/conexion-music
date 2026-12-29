"use client";

import { useState } from "react";
import { Pause, Play, SkipBack, SkipForward, Volume1, Volume2, VolumeX } from "lucide-react";
import type { V4Player } from "../v4/useV4Player";

type Props = {
  player: V4Player;
};

// Reproductor fijo abajo, de borde a borde, con el pie de página a la derecha.
export function PlayerBar({ player }: Props) {
  const { track, album, isPlaying, time, duration, togglePlay, prev, next, hasNext } = player;
  const hasTrack = Boolean(track && album);
  const nowPlaying = hasTrack ? `Conexión - ${track!.title} (${album!.title})` : "Elige un disco para escuchar";
  const played = duration > 0 ? Math.min(1, time / duration) : 0;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#101010]/95 backdrop-blur">
      {/* Progreso fino de borde a borde, sobre la barra. */}
      <div className="absolute inset-x-0 -top-px h-0.5 bg-white/5">
        <div className="h-full bg-white/70" style={{ width: `${played * 100}%` }} />
      </div>

      <div className="mx-auto flex h-[4.5rem] w-full max-w-6xl items-center gap-5 px-6">
        <div className="flex shrink-0 items-center gap-1">
          <IconButton label="Anterior" onClick={prev} isDisabled={!hasTrack}>
            <SkipBack className="size-4" fill="currentColor" />
          </IconButton>
          <IconButton label={isPlaying ? "Pausar" : "Reproducir"} onClick={togglePlay} isDisabled={!hasTrack} isPrimary>
            {isPlaying ? (
              <Pause className="size-5" fill="currentColor" />
            ) : (
              <Play className="size-5 translate-x-px" fill="currentColor" />
            )}
          </IconButton>
          <IconButton label="Siguiente" onClick={next} isDisabled={!hasTrack || !hasNext}>
            <SkipForward className="size-4" fill="currentColor" />
          </IconButton>
        </div>

        <div className="min-w-0 flex-1 md:max-w-md">
          <p className="truncate text-sm font-medium uppercase tracking-wide text-white/90">{nowPlaying}</p>
          <Seek player={player} isDisabled={!hasTrack} />
        </div>

        <Volume player={player} />

        <p className="ml-auto hidden text-right text-[0.65rem] uppercase tracking-wide text-white/50 xl:block">
          © {new Date().getFullYear()} Conexión • Música alternativa • Todos los derechos reservados
        </p>
      </div>
    </div>
  );
}

// Barra de progreso: mientras se arrastra solo se mueve la marca; la canción
// salta al soltar, para no pedir un segmento nuevo en cada paso.
function Seek({ player, isDisabled }: { player: V4Player; isDisabled: boolean }) {
  const { time, duration, seek } = player;
  const [dragValue, setDragValue] = useState<number | null>(null);
  const value = dragValue ?? time;
  const max = Math.max(1, Math.round(duration));

  const commit = () => {
    if (dragValue != null) seek(dragValue);
    setDragValue(null);
  };

  return (
    <input
      type="range"
      aria-label="Progreso"
      min={0}
      max={max}
      step={1}
      value={Math.min(value, max)}
      disabled={isDisabled}
      onChange={(e) => setDragValue(Number(e.target.value))}
      onPointerUp={commit}
      onKeyUp={commit}
      onBlur={commit}
      className="v5-range mt-1.5 block w-full"
      style={{ "--fill": `${(Math.min(value, max) / max) * 100}%` } as React.CSSProperties}
    />
  );
}

function Volume({ player }: { player: V4Player }) {
  const { volume, isMuted, changeVolume, toggleMute } = player;
  const shown = isMuted ? 0 : volume;
  const Icon = shown === 0 ? VolumeX : shown < 50 ? Volume1 : Volume2;

  return (
    <div className="hidden shrink-0 items-center gap-2 sm:flex">
      <button
        type="button"
        aria-label={isMuted ? "Activar sonido" : "Silenciar"}
        aria-pressed={isMuted}
        onClick={toggleMute}
        className="flex size-8 items-center justify-center rounded-full text-white/70 transition-colors hover:text-white"
      >
        <Icon className="size-4" />
      </button>
      <input
        type="range"
        aria-label="Volumen"
        min={0}
        max={100}
        value={shown}
        onChange={(e) => changeVolume(Number(e.target.value))}
        className="v5-range v5-range--knob w-24"
        style={{ "--fill": `${shown}%` } as React.CSSProperties}
      />
    </div>
  );
}

type IconButtonProps = {
  label: string;
  onClick: () => void;
  isPrimary?: boolean;
  isDisabled?: boolean;
  children: React.ReactNode;
};

function IconButton({ label, onClick, isPrimary, isDisabled, children }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={isDisabled}
      className={`flex size-10 items-center justify-center rounded-full transition-[color,scale,opacity] duration-200 active:scale-[0.9] disabled:opacity-30 ${
        isPrimary ? "text-white" : "text-white/65 enabled:hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}
