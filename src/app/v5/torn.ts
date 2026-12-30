// Bordes de papel rasgado para la v5: genera un clip-path con los bordes
// irregulares. Usa una semilla para que el dibujo sea el mismo en servidor y
// cliente (y entre recargas), sin saltos de hidratación.

function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Edges = {
  top?: number; // amplitud en px del borde rasgado; 0 o ausente = recto
  bottom?: number;
  left?: number;
  right?: number;
};

// Puntos a lo largo de un borde (de 0 a 100 %), con saltos irregulares.
function steps(rand: () => number) {
  const points: number[] = [0];
  let at = 0;
  while (at < 100) {
    at = Math.min(100, at + 1.2 + rand() * 3.2);
    points.push(at);
  }
  return points;
}

export function tornClipPath(seed: number, { top = 0, bottom = 0, left = 0, right = 0 }: Edges) {
  const rand = random(seed);
  const jitter = (amp: number) => (amp ? (rand() * amp).toFixed(1) : "0");
  const points: string[] = [];

  for (const x of steps(rand)) points.push(`${x.toFixed(2)}% ${jitter(top)}px`);
  for (const y of steps(rand)) points.push(`calc(100% - ${jitter(right)}px) ${y.toFixed(2)}%`);
  for (const x of steps(rand).reverse()) points.push(`${x.toFixed(2)}% calc(100% - ${jitter(bottom)}px)`);
  for (const y of steps(rand).reverse()) points.push(`${jitter(left)}px ${y.toFixed(2)}%`);

  return `polygon(${points.join(", ")})`;
}

// Grano de película como fondo (SVG de ruido en línea).
export const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .55 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";
