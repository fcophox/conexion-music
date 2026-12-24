import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // El audio protegido vive en media/ (fuera de public/) y las rutas
  // /api/stream lo leen del disco en runtime. Next no rastrea estos archivos
  // automáticamente porque las rutas se construyen con process.cwd(), así que
  // le decimos explícitamente que los incluya en la función serverless de
  // Vercel; sin esto el catálogo sale vacío y la app cae en modo simulación.
  outputFileTracingIncludes: {
    "/api/stream/**": ["./media/hls/**/*", "./media/keys/**/*"],
  },
  // La interfaz original volvió a la raíz y la v4 a /v4: las direcciones que
  // ya se compartieron (/old-version y las secciones de la v4) siguen
  // funcionando.
  async redirects() {
    return [
      { source: "/old-version", destination: "/", permanent: false },
      {
        source: "/:section(playlist|albums|experience)",
        destination: "/v4/:section",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
