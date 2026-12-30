import { AudioLines } from "lucide-react";
import type { Album } from "@/lib/catalog-types";
import type { V4Player } from "../v4/useV4Player";

function formatTime(seconds: number) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
}

type Props = {
  album: Album;
  player: V4Player;
};

// Canciones del disco elegido. Las que aún no tienen audio se ven apagadas.
export function Tracklist({ album, player }: Props) {
  const total = Math.round(album.tracks.reduce((sum, t) => sum + t.duration, 0) / 60);

  return (
    <section id="musica" aria-labelledby="musica-title" className="mx-auto w-full max-w-6xl scroll-mt-20 px-6 pb-16 pt-16">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/15 pb-3">
        <h2 id="musica-title" className="text-2xl font-semibold uppercase tracking-tight sm:text-3xl">
          {album.title} <span className="text-white/50">({album.year})</span>
        </h2>
        <p className="text-sm uppercase tracking-wide text-white/60">
          {album.tracks.length} canciones • {total} min
        </p>
      </div>

      <ol className="mt-2">
        {album.tracks.map((track, index) => {
          const isCurrent = player.album?.id === album.id && player.index === index;
          const isAvailable = player.isAvailable(track.id);
          return (
            <li key={track.id}>
              <button
                type="button"
                disabled={!isAvailable}
                onClick={() => (isCurrent ? player.togglePlay() : player.playTrack(album, index))}
                className={`grid w-full grid-cols-[2.5rem_1fr_auto] items-center gap-3 border-b border-white/5 px-2 py-3 text-left transition-colors enabled:hover:bg-white/[0.04] disabled:cursor-not-allowed disabled:opacity-35 ${
                  isCurrent ? "text-white" : "text-white/80"
                }`}
              >
                <span className="text-sm tabular-nums text-white/45">
                  {isCurrent && player.isPlaying ? (
                    <AudioLines className="size-4 animate-pulse text-white" aria-label="Sonando" />
                  ) : (
                    String(index + 1).padStart(2, "0")
                  )}
                </span>
                <span className="truncate text-base uppercase tracking-wide">{track.title}</span>
                <span className="text-sm tabular-nums text-white/45">{formatTime(track.duration)}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
