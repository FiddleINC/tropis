/**
 * Writes the version of this repository that anyone may read to a new folder, and checks it. It publishes nothing.
 * Use: npm run public -- <new folder> [words that must not be in it, such as names of other projects]
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const [folder, ...words] = process.argv.slice(2);
if (!folder) throw new Error("Say which new folder to write to: npm run public -- ../tropis-public");
const out = resolve(folder);
if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} is not empty. Name a new folder.`);

/** Plans, the workspace and first sketches stay private. The pictures of every step are 20 MB, which everyone who installs the plugin would download. */
const PRIVATE = [/^docs\//, /^scripts\/public\.ts$/, /^test\/public\.test\.ts$/, /^design\/prototype\.html$/, /^design\/screens\//];
const SECTIONS = ["Documents for the maker", "Next step", "Keep the workspace current", "Ask the owner first", "Before the repository becomes public"];
const FORBIDDEN = [/claude\.ai\/(artifact|code)/i, /docs\/(plan|decisions)/i, /paid (plan|version)/i, /\/Users\/(?!someone|you)\w/, /[\w.+-]+@gmail\.com/i, /\bsk-ant-/, /\bgh[pousr]_\w{20}/, /BEGIN [A-Z ]*PRIVATE KEY/, ...words.map((w) => new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"))];

const files = execFileSync("git", ["-C", root, "ls-files", "-z"], { encoding: "utf8" }).split("\0").filter((f) => f && !PRIVATE.some((p) => p.test(f)));
for (const file of files) {
  mkdirSync(dirname(join(out, file)), { recursive: true });
  copyFileSync(join(root, file), join(out, file));
}
const change = (file: string, edit: (text: string) => string) => writeFileSync(join(out, file), edit(readFileSync(join(out, file), "utf8")));
change("CLAUDE.md", (text) => {
  const [first, ...rest] = text.split(/^(?=## )/m);
  for (const name of SECTIONS) if (!rest.some((s) => s.startsWith(`## ${name}\n`))) throw new Error(`CLAUDE.md has no section "${name}" any more. Look at what is private in it now.`);
  return [first, ...rest.filter((s) => !SECTIONS.some((name) => s.startsWith(`## ${name}\n`)))].join("");
});
// Kept in the private repository, so that nobody can publish the package from there by accident.
change("DESIGN.md", (text) => text.replaceAll("design/screens/built/", "design/readme/"));
change("package.json", (text) => text.replace(/^ {2}"private": true,\n/m, "").replace(/^ {4}"public": .*\n/m, ""));

const found = files.flatMap((file) => {
  if (/\.(png|woff2)$/.test(file)) return [];
  return readFileSync(join(out, file), "utf8").split("\n").flatMap((line, i) => FORBIDDEN.filter((f) => f.test(line)).map((f) => `${file}:${i + 1} has ${f}`));
});
if (found.length) {
  rmSync(out, { recursive: true });
  throw new Error(`Not written, because this must stay private:\n${found.join("\n")}`);
}
console.log(`${files.length} files in ${out}, without history. Nothing was published.`);
