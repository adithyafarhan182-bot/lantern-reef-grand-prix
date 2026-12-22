// main.ts — hand-in program for Lantern Reef Grand Prix.
// Copies game/ and screenshots/ from this repository into the output
// directory (/output in the grader, MAKEFUN_OUTPUT_DIR elsewhere) and
// writes dossier.json there with the kit's buildDossier library.
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// Caps named by this bounty's rules: 160 KiB of dossier text, up to four
// screenshots of 256 KiB, and the game tree limits.
const CAPS = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): void {
  cpSync(join(repoDir, name), join(outputDir, name), {
    recursive: true,
    dereference: false,
  });
}

function main(): void {
  mkdirSync(outputDir, { recursive: true });
  copyTree("game");
  copyTree("screenshots");
  const dossier = buildDossier(repoDir, CAPS);
  writeFileSync(join(outputDir, "dossier.json"), dossier);
  console.log(`lantern-reef-grand-prix: dossier.json ${dossier.length} bytes -> ${outputDir}`);
}

main();
