import type { Metadata } from "next";
import { getCatalog } from "@/lib/catalog";
import { V5Client } from "./V5Client";

// Borrador de la siguiente interfaz (v5): una sola página con estética
// post-grunge (papel rasgado, collage, tipografía condensada) y reproductor
// fijo abajo. Usa el mismo catálogo que la v4. Fuera de los buscadores
// mientras sea un borrador.
export const metadata: Metadata = {
  title: "Conexión — v5",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function V5Page() {
  // Igual que en la v4: los discos y canciones deshabilitados no se muestran.
  const albums = (await getCatalog())
    .filter((album) => !album.disabled)
    .map((album) => ({
      ...album,
      tracks: album.tracks.filter((t) => !t.disabled),
    }));

  return <V5Client albums={albums} />;
}
