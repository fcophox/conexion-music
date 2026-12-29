import Image from "next/image";
import { Pause, Play } from "lucide-react";
import type { Album } from "@/lib/catalog-types";
import { albumCover } from "../v4/covers";

type Props = {
  albums: Album[];
  selectedId: string | null;
  // Disco que está sonando ahora, si hay uno.
  playingAlbumId: string | null;
  onSelect: (id: string) => void;
  onPlay: (album: Album) => void;
};

// Discografía: una carátula por disco con su año y un botón para escucharlo.
export function Discography({ albums, selectedId, playingAlbumId, onSelect, onPlay }: Props) {
  const sorted = [...albums].sort((a, b) => a.year - b.year);
  const first = sorted[0]?.year;
  const last = sorted.at(-1)?.year;
  const countLabel = albums.length === 1 ? "1 álbum de estudio" : `${albums.length} álbumes de estudio`;

  return (
    <section id="discos" aria-labelledby="discos-title" className="mx-auto w-full max-w-6xl scroll-mt-20 px-6 pt-14">
      <h2 id="discos-title" className="text-3xl font-semibold uppercase tracking-tight sm:text-4xl">
        Discografía • {countLabel}
      </h2>
      {first && last && (
        <p className="mt-1 text-sm uppercase tracking-wide text-white/60">
          Toda la música de conexión, de {first} a {last}
        </p>
      )}

      <ul className="mt-8 grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
        {sorted.map((album) => {
          const isSelected = album.id === selectedId;
          const isPlaying = album.id === playingAlbumId;
          return (
            <li key={album.id} className="flex flex-col">
              <button
                type="button"
                onClick={() => onSelect(album.id)}
                aria-label={`Ver canciones de ${album.title}`}
                aria-pressed={isSelected}
                className={`group relative aspect-square overflow-hidden rounded-md shadow-[0_10px_30px_-12px_rgba(0,0,0,0.9)] ring-1 transition-[transform,box-shadow] duration-300 ease-out hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                  isSelected ? "ring-white/70" : "ring-white/10"
                }`}
              >
                <Image
                  src={albumCover(album)}
                  alt={`Carátula de ${album.title}`}
                  fill
                  // Las carátulas subidas desde el panel vienen de Convex
                  // (otro dominio), así que se sirven tal cual.
                  unoptimized
                  sizes="(min-width: 1024px) 220px, (min-width: 640px) 33vw, 50vw"
                  className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                />
              </button>
              <h3 className="mt-3 truncate text-lg font-medium uppercase leading-tight">{album.title}</h3>
              <p className="text-sm text-white/60">({album.year})</p>
              <button
                type="button"
                onClick={() => onPlay(album)}
                className="mt-1.5 flex w-fit items-center gap-1.5 text-sm font-medium uppercase tracking-wide text-white/85 transition-colors hover:text-white"
              >
                {isPlaying ? (
                  <Pause className="size-3.5" fill="currentColor" />
                ) : (
                  <Play className="size-3.5" fill="currentColor" />
                )}
                {isPlaying ? "Sonando" : "Escuchar"}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
