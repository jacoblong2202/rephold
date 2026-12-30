// Copies the 3D demo files the app uses out of the TalktoFit 3D Exercises library
// (https://github.com/cihataykas/talktofit-3d-exercises, MIT) into public/demos/v1.
//
//   node scripts/exercise-demos.mjs /path/to/talktofit-3d-exercises
//
// lib/exerciseDemos.json says which clip each exercise plays. Only those clips are copied,
// with the bodies and equipment they name. Change the "v1" here and in lib/demos.ts if a
// file's contents ever change: phones keep these files for a year.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const source = process.argv[2];
if (!source || !existsSync(join(source, "data/catalog.json"))) {
  console.error("Pass the folder of the unzipped library.");
  process.exit(1);
}
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "public/demos/v1");
const data = join(source, "data");

const map = JSON.parse(readFileSync(join(root, "lib/exerciseDemos.json"), "utf8"));
const ids = [...new Set(Object.values(map).map((v) => (Array.isArray(v) ? v[0] : v)))].sort();
const catalog = new Map(JSON.parse(readFileSync(join(data, "catalog.json"), "utf8")).map((e) => [e.id, e]));

/** A clip is "TTF1", the payload offset, then a JSON header. */
function header(file) {
  const bytes = readFileSync(file);
  return JSON.parse(bytes.subarray(8, bytes.readUInt32LE(4)).toString("utf8"));
}

rmSync(out, { recursive: true, force: true });
for (const folder of ["clips", "rigs", "equipment", "skins"]) mkdirSync(join(out, folder), { recursive: true });

const rigs = new Set();
const equipment = new Set();
const meta = {};
for (const id of ids) {
  const entry = catalog.get(id);
  if (!entry) throw new Error(`No clip called ${id}`);
  meta[id] = { muscles: entry.muscles, mistakes: entry.mistakes };
  for (const sex of ["male", "female"]) {
    const file = `clips/${id}-${sex}.bin`;
    const { rig, prop, stationary, pieces = [], rigid = [] } = header(join(data, file));
    rigs.add(rig);
    for (const name of [prop, stationary, ...pieces.map(([name]) => name), ...rigid]) if (name) equipment.add(name);
    cpSync(join(data, file), join(out, file));
  }
}
for (const [folder, names] of [["rigs", rigs], ["equipment", equipment]]) {
  for (const name of names) for (const ext of ["json", "bin"]) cpSync(join(data, folder, `${name}.${ext}`), join(out, folder, `${name}.${ext}`));
}
for (const sex of ["male", "female"]) cpSync(join(data, "skins", `${sex}.jpg`), join(out, "skins", `${sex}.jpg`));
cpSync(join(data, "equipment/gym3d-LICENSE.txt"), join(out, "equipment/gym3d-LICENSE.txt"));
cpSync(join(source, "LICENSE"), join(out, "LICENSE.txt"));
writeFileSync(join(out, "meta.json"), JSON.stringify(meta));
console.log(`${ids.length} clips, ${rigs.size} bodies, ${equipment.size} pieces of equipment`);
