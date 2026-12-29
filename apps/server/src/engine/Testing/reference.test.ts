import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  REFERENCE_TRACES,
  referencePath,
  replay,
  type ReferenceTrace,
} from "./trace";

// Un test de règles : ses propres cartes et son propre barème.
vi.mock(
  "@/shared/content/cards/CardCostTable",
  () => import("@/shared/content/Testing/ruleCardCosts"),
);
vi.mock("@/shared/content/cards/Card.catalog", async (original) =>
  (await import("@/shared/content/Testing/ruleCards")).withRuleCards(
    await original(),
  ),
);
// Le rythme des arbres et ce que valaient les champignons au moment de
// l'enregistrement : les régler dans le contenu ne change pas ce que ces
// parties rejouent.
vi.mock("@/shared/content/essences", async (original) => ({
  ...(await original<object>()),
  TREE_SAPLING_CYCLES: 20,
  TREE_REPRODUCTION_POINTS: 10,
  MUSHROOM_REPRODUCTION_POINTS: 10,
}));
vi.mock("@/shared/content/cards/SeedRange", async (original) => ({
  ...(await original<object>()),
  MUSHROOM_SEED_RANGE_VALUE: 3,
}));
// Vitality se transmettait alors sans limite.
vi.mock("@/shared/content/cards/PowerInheritance", async (original) => ({
  ...(await original<object>()),
  VITALITY_GENERATIONS: -1,
}));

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
 * réécrit depuis le moteur courant. À ne lancer
 * qu'après avoir vérifié que le changement est bien celui voulu.
 */
describe("parties de référence", () => {
  it.each(REFERENCE_TRACES)("rejoue %s à l'identique", (name) => {
    const trace = JSON.parse(
      readFileSync(referencePath(name), "utf8"),
    ) as ReferenceTrace;
    const digests = replay(trace);
    // Drapeau de `npm run engine:record`, pas un réglage du serveur.
    // eslint-disable-next-line no-restricted-globals
    if (process.env.RECORD_REFERENCE === "1") {
      writeFileSync(referencePath(name), JSON.stringify({ ...trace, digests }));
      return;
    }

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
