"use client";

import { useState } from "react";
import type { Album } from "@/lib/catalog-types";
import { useV4Player } from "../v4/useV4Player";
import { Discography } from "./Discography";
import { Header } from "./Header";
import { Hero } from "./Hero";
import { PlayerBar } from "./PlayerBar";
import { Tracklist } from "./Tracklist";

type Props = {
  albums: Album[];
};

// v5: una sola página (inicio, discos y canciones) con el reproductor fijo
// abajo. Reutiliza el reproductor de la v4, así el audio funciona igual.
export function V5Client({ albums }: Props) {
  const player = useV4Player();
  // El disco elegido muestra sus canciones; por defecto, el más reciente.
  const latest = albums.reduce<Album | null>(
    (newest, album) => (!newest || album.year > newest.year ? album : newest),
    null
  );
  const [selectedId, setSelectedId] = useState<string | null>(latest?.id ?? null);
  const selected = albums.find((a) => a.id === selectedId) ?? latest;

  // Empieza el disco por su primera canción con audio.
  const playAlbum = (album: Album) => {
    setSelectedId(album.id);
    const index = album.tracks.findIndex((t) => player.isAvailable(t.id));
    if (index !== -1) player.playTrack(album, index);
  };

  const playLatest = () => {
    if (latest) playAlbum(latest);
  };

  const albumTitles = [...albums].sort((a, b) => a.year - b.year).map((a) => a.title);

  return (
    <main className="relative flex min-h-dvh flex-1 flex-col pb-24">
      <Header onListen={playLatest} />
      <Hero albumTitles={albumTitles} onListen={playLatest} />
      <Discography
        albums={albums}
        selectedId={selected?.id ?? null}
        playingAlbumId={player.isPlaying ? (player.album?.id ?? null) : null}
        onSelect={setSelectedId}
        onPlay={playAlbum}
      />
      {selected && <Tracklist album={selected} player={player} />}
      <PlayerBar player={player} />
    </main>
  );
}
