import "server-only";
import { spawn } from "node:child_process";
import path from "node:path";

// Sincronización de letras con el audio (la varita del panel). El trabajo lo
// hace scripts/align_lyrics.py con Whisper, que necesita uv, ffmpeg y el
// modelo descargado: funciona en el equipo local, no en Vercel.

const TIMEOUT_MS = 15 * 60 * 1000;

type Result =
  | { ok: true; alignment: unknown }
  | { ok: false; status: number; error: string };

// Whisper ocupa toda la CPU y varios GB de memoria: una canción a la vez.
let running = false;

export async function alignLyrics(
  trackId: number,
  lyrics: string,
  signal: AbortSignal
): Promise<Result> {
  if (process.env.VERCEL) {
    return {
      ok: false,
      status: 501,
      error: "La sincronización automática solo funciona en el panel local (npm run dev). Aquí puedes marcar los versos a mano.",
    };
  }
  if (running) {
    return { ok: false, status: 409, error: "Ya se está sincronizando otra canción. Espera a que termine." };
  }

  running = true;
  try {
    const output = await runScript(trackId, lyrics, signal);
    return { ok: true, alignment: JSON.parse(output) };
  } catch (err) {
    console.error("Error al sincronizar la letra:", err);
    const missingUv = (err as NodeJS.ErrnoException).code === "ENOENT";
    return {
      ok: false,
      status: 500,
      error: missingUv
        ? "Falta uv en este equipo (https://docs.astral.sh/uv/)."
        : "No se pudo sincronizar la letra. El detalle está en la consola del servidor.",
    };
  } finally {
    running = false;
  }
}

function runScript(trackId: number, lyrics: string, signal: AbortSignal): Promise<string> {
  const root = process.cwd();
  const script = [root, "scripts", "align_lyrics.py"].join(path.sep);
  return new Promise((resolve, reject) => {
    const child = spawn(
      "uv",
      ["run", "--quiet", "--script", script, "--panel-track", String(trackId)],
      { cwd: root, signal, timeout: TIMEOUT_MS }
    );
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => (stdout += chunk));
    child.stderr.setEncoding("utf8").on("data", (chunk) => (stderr = (stderr + chunk).slice(-4000)));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(`align_lyrics.py terminó con código ${code}\n${stderr}`));
    });
    // Si el proceso muere antes de leer la letra, el error útil llega en "close".
    child.stdin.on("error", () => {});
    child.stdin.end(lyrics);
  });
}
