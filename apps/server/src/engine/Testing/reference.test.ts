import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  REFERENCE_TRACES,
  referencePath,
  replay,
  type ReferenceTrace,
} from "./trace";

/**
 * Le moteur rejoue des parties enregistrées et doit passer par les mêmes
 * états, pas après pas : cellules, modificateurs, joueurs, météo, refus et
 * événements.
 *
 * Ces traces viennent du moteur que celui-ci a remplacé (l'ancien, sur ECS) :
 * elles ont été enregistrées quand les deux donnaient le même état à chaque
 * pas. `busy` touche à tout ; les `random-*` sont des parties tirées au
 * hasard, avec et sans coût de stamina, avec et sans pousse.
 *
 * Une règle changée exprès change ces traces : `npm run engine:record` les
 * réécrit depuis le moteur courant (`recordReference.ts`). À ne lancer
 * qu'après avoir vérifié que le changement est bien celui voulu.
 */
describe("parties de référence", () => {
  it.each(REFERENCE_TRACES)("rejoue %s à l'identique", (name) => {
    const trace = JSON.parse(
      readFileSync(referencePath(name), "utf8"),
    ) as ReferenceTrace;
    const digests = replay(trace);

    // Le premier pas qui diffère dit où chercher.
    const first = digests.findIndex(
      (value, index) => value !== trace.digests[index],
    );
    expect(first === -1 ? "same" : `differs at step ${first + 1}`).toBe("same");
    expect(digests).toHaveLength(trace.digests.length);
    // La partie a bien été jouée : des commandes, sur bien des pas.
    expect(Object.keys(trace.commands).length).toBeGreaterThan(10);
    expect(trace.digests.length).toBeGreaterThan(50);
  });
});
