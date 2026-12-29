import { readFileSync } from "node:fs";

/** Next to src and dist alike. */
export const VERSION: string = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
