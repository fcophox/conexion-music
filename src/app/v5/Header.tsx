"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

const LINKS = [
  { id: "inicio", label: "Inicio" },
  { id: "discos", label: "Discos" },
  { id: "musica", label: "Música" },
] as const;

type SectionId = (typeof LINKS)[number]["id"];

type Props = {
  onListen: () => void;
};

// Barra superior clara, como una hoja de papel sobre el collage.
export function Header({ onListen }: Props) {
  const [active, setActive] = useState<SectionId>("inicio");

  // Marca en el menú la sección que está en pantalla.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((entry) => entry.isIntersecting);
        if (visible) setActive(visible.target.id as SectionId);
      },
      { rootMargin: "-45% 0px -50% 0px" }
    );
    for (const { id } of LINKS) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  return (
    <header className="sticky top-0 z-40 bg-[#ececea] text-[#141414] shadow-[0_1px_0_rgba(0,0,0,0.08)]">
      <div className="mx-auto flex h-[4.25rem] w-full max-w-6xl items-center justify-between gap-6 px-6">
        <a href="#inicio" aria-label="Conexión — inicio" className="flex flex-col items-center">
          {/* El logo es blanco; se invierte para verse sobre el papel claro. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/conexionlogo.svg" alt="Conexión" className="h-7 w-auto invert" />
          <span className="mt-0.5 text-[0.55rem] font-medium uppercase tracking-[0.3em] text-black/70">
            Música alternativa
          </span>
        </a>

        <nav aria-label="Secciones" className="hidden md:block">
          <ul className="flex items-center gap-7">
            {LINKS.map(({ id, label }) => {
              const isActive = active === id;
              return (
                <li key={id}>
                  <a
                    href={`#${id}`}
                    aria-current={isActive ? "true" : undefined}
                    className={`relative py-1 text-[0.8rem] font-medium uppercase tracking-wide transition-colors after:absolute after:inset-x-0 after:-bottom-1 after:h-0.5 after:origin-left after:bg-[#141414] after:transition-transform after:duration-300 ${
                      isActive ? "after:scale-x-100" : "text-black/70 after:scale-x-0 hover:text-black"
                    }`}
                  >
                    {label}
                  </a>
                </li>
              );
            })}
            <li>
              <Link
                href="/v4/experience"
                className="py-1 text-[0.8rem] font-medium uppercase tracking-wide text-black/70 transition-colors hover:text-black"
              >
                Experience
              </Link>
            </li>
          </ul>
        </nav>

        <button
          type="button"
          onClick={onListen}
          className="rounded-md border border-[#141414] px-4 py-2 text-[0.8rem] font-semibold uppercase tracking-wide transition-[background-color,color,scale] duration-200 hover:bg-[#141414] hover:text-[#ececea] active:scale-[0.97]"
        >
          Escuchar
        </button>
      </div>
    </header>
  );
}
