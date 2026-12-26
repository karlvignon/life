import { readFileSync, writeFileSync } from "node:fs";
import {
  REFERENCE_TRACES,
  referencePath,
  replay,
  type ReferenceTrace,
} from "./trace";

// `npm run engine:record` : réécrit les empreintes des parties de référence
// depuis le moteur courant. Les parties elles-mêmes (réglages, joueurs,
// commandes) ne changent pas.
for (const name of REFERENCE_TRACES) {
  const path = referencePath(name);
  const trace = JSON.parse(readFileSync(path, "utf8")) as ReferenceTrace;
  const digests = replay(trace);
  const changed = digests.filter(
    (value, index) => value !== trace.digests[index],
  ).length;
  writeFileSync(path, JSON.stringify({ ...trace, digests }));
  console.log(`${name}: ${changed} of ${digests.length} steps changed`);
}
