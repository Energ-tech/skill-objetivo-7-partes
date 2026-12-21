import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";

let cache: Promise<Buffer | null> | null = null;

/** Logo horizontal da Tubarão Express (800×200, fundo preto). */
export function loadLogo(): Promise<Buffer | null> {
  cache ??= readFile(path.join(process.cwd(), "public/brand/logo-wordmark-sm.png")).catch(() => null);
  return cache;
}
