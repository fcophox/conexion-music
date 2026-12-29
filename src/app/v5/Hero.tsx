import Image from "next/image";
import { ArrowDown } from "lucide-react";
import { GRAIN, tornClipPath } from "./torn";

const MARKER = "font-[family-name:var(--font-v5-marker)]";

// Recortes del collage: cada uno con su propio borde rasgado.
const HERO_EDGE = tornClipPath(7, { top: 10, bottom: 14 });
const SCRAP_LEFT = tornClipPath(21, { top: 8, bottom: 10, right: 12 });
const SCRAP_RIGHT = tornClipPath(42, { top: 6, bottom: 12, left: 10 });
const SCRAP_RED = tornClipPath(63, { bottom: 10, left: 8 });

type Props = {
  albumTitles: string[];
  onListen: () => void;
};

// Portada: foto en vivo de la banda con recortes alrededor, título a mano.
export function Hero({ albumTitles, onListen }: Props) {
  return (
    <section
      id="inicio"
      aria-label="Inicio"
      className="relative -mt-2 h-[min(80svh,42rem)] min-h-[32rem] overflow-hidden bg-[#0d0d0d]"
      style={{ clipPath: HERO_EDGE }}
    >
      <Image
        src="/brand/slides/bg-conexion-slider-1.png"
        alt="conexión en vivo"
        fill
        priority
        sizes="100vw"
        className="object-cover object-[62%_center] brightness-[2.1] contrast-[1.2] saturate-[0.55]"
      />
      {/* Oscurece la izquierda para que el texto se lea sobre la foto. */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#0d0d0d]/95 via-[#0d0d0d]/45 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#0d0d0d]/80 to-transparent" />

      {/* Collage: recortes de otras fotos de la banda en los bordes. */}
      <div
        aria-hidden
        className="absolute -left-2 top-[8%] hidden h-[86%] w-[19%] -rotate-1 md:block"
        style={{ clipPath: SCRAP_LEFT }}
      >
        <Image
          src="/brand/bg-conexion.png"
          alt=""
          fill
          sizes="20vw"
          className="object-cover object-[40%_center] brightness-[2.6] contrast-125 grayscale"
        />
        <div className="absolute inset-x-0 bottom-0 h-2/5 bg-[#6e1510]/75 mix-blend-multiply" />
      </div>
      <div
        aria-hidden
        className="absolute right-[2%] top-0 hidden h-[34%] w-[13%] bg-[#5e120e] md:block"
        style={{ clipPath: SCRAP_RED }}
      />
      <div
        aria-hidden
        className="absolute -right-2 top-[30%] hidden h-[56%] w-[16%] rotate-1 md:block"
        style={{ clipPath: SCRAP_RIGHT }}
      >
        <Image
          src="/brand/slides/bg-conexion-slider-3.png"
          alt=""
          fill
          sizes="16vw"
          className="object-cover brightness-[2.8] contrast-125 grayscale"
        />
      </div>

      {/* Grano de película sobre todo el collage. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.18] mix-blend-overlay"
        style={{ backgroundImage: GRAIN }}
      />

      <div className="relative mx-auto flex h-full w-full max-w-6xl flex-col justify-center px-6">
        <div className="relative max-w-xl animate-fade-in">
          {/* Rayones a mano junto al título. */}
          <svg
            aria-hidden
            viewBox="0 0 120 120"
            className="absolute -left-12 -top-16 hidden w-28 text-white/50 md:block"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          >
            <path d="M10 110 L70 8" />
            <path d="M22 112 L60 30" />
            <path d="M4 70 Q50 52 116 30" />
          </svg>

          <h1 className={`${MARKER} -rotate-2 text-6xl leading-none text-[#ececec] sm:text-7xl md:text-8xl`}>
            Conexión
          </h1>
          <p className={`${MARKER} mt-4 -rotate-2 text-3xl leading-tight text-[#ececec] sm:text-4xl md:text-5xl`}>
            — la discografía
            <br />
            <span className="relative inline-block">
              completa
              <svg
                aria-hidden
                viewBox="0 0 200 12"
                preserveAspectRatio="none"
                className="absolute -bottom-2 left-0 h-3 w-full text-white/80"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M2 8 Q60 2 120 6 T198 4" />
              </svg>
            </span>{" "}
            —
          </p>

          <p className="mt-6 max-w-md text-base text-white/70">
            Escucha la discografía completa de conexión. Explora sus álbumes y
            su música alternativa en un solo lugar.
          </p>

          <div className="mt-8 flex flex-wrap gap-4">
            <button
              type="button"
              onClick={onListen}
              className="rounded-md bg-[#ececea] px-5 py-3 text-sm font-semibold uppercase tracking-wide text-[#141414] transition-[background-color,scale] duration-200 hover:bg-white active:scale-[0.97]"
            >
              Escuchar lo nuevo
            </button>
            <a
              href="#discos"
              className="rounded-md border border-white/70 px-5 py-3 text-sm font-semibold uppercase tracking-wide text-[#ececec] transition-[background-color,scale] duration-200 hover:bg-white/10 active:scale-[0.97]"
            >
              Ver discos
            </a>
          </div>
        </div>

        <p
          className={`${MARKER} absolute bottom-12 left-6 -rotate-2 text-base text-white/80 sm:text-xl lg:left-[max(1.5rem,calc((100%-72rem)/2+1.5rem))]`}
        >
          {albumTitles.join(" • ")}
        </p>
      </div>

      <a
        href="#discos"
        aria-label="Ir a los discos"
        className="absolute bottom-8 left-1/2 hidden -translate-x-1/2 text-white/70 transition-colors hover:text-white md:block"
      >
        <ArrowDown className="size-7 animate-bounce" strokeWidth={1.25} />
      </a>
    </section>
  );
}
