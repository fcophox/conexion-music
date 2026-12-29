import { Oswald, Permanent_Marker } from "next/font/google";
import "./v5.css";

// Tipografías de la v5: Oswald (condensada) para títulos y textos, y una
// letra de marcador para los trazos "a mano" del hero.
const oswald = Oswald({
  subsets: ["latin"],
  variable: "--font-v5-display",
});

const marker = Permanent_Marker({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-v5-marker",
});

export default function V5Layout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div
      className={`${oswald.variable} ${marker.variable} flex flex-1 flex-col bg-[#141414] font-[family-name:var(--font-v5-display)] text-[#ececec]`}
    >
      {children}
    </div>
  );
}
