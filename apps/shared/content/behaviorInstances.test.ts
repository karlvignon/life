import { describe, expect, it } from "vitest";
import {
  decodeBehaviorInstances,
  encodeBehaviorInstances,
  toBehaviorInstance,
} from "./behaviorInstances";
import type { BehaviorInstance } from "./behaviors";
import { BUILTIN_BEHAVIOR_DEFINITIONS } from "./catalogs/builtinBehaviors";
import { seedRangeBehavior } from "./cards/SeedRange";

describe("behavior instances on the wire", () => {
  it("come back as they left", () => {
    const instances: BehaviorInstance[] = [
      { behaviorId: "poison", inheritanceRemaining: 0 },
      // Un identifiant qui porte les séparateurs les plus courants.
      { behaviorId: "seed-range:4", inheritanceRemaining: -1 },
      { behaviorId: 'odd,id|with "quotes"', inheritanceRemaining: 3 },
      {
        behaviorId: "sequence",
        inheritanceRemaining: 2,
        state: { kind: "sequence-cursor", cursor: 0 },
      },
      {
        behaviorId: "sequence-2",
        inheritanceRemaining: -1,
        state: { kind: "sequence-cursor", cursor: 7 },
      },
      {
        behaviorId: "capture",
        inheritanceRemaining: 0,
        state: { kind: "capture-progress", playerId: "account-ada", cycles: 4 },
      },
      // Un joueur dont l'identifiant ressemble à un nombre reste un joueur.
      {
        behaviorId: "capture-2",
        inheritanceRemaining: 0,
        state: { kind: "capture-progress", playerId: "7", cycles: 0 },
      },
    ];

    expect(decodeBehaviorInstances(encodeBehaviorInstances(instances))).toEqual(
      instances,
    );
  });

  it("carry every behavior of the catalog, as a card would place it", () => {
    const instances = [
      ...BUILTIN_BEHAVIOR_DEFINITIONS.filter(
        (definition) => "inheritableScore" in definition,
      ),
      seedRangeBehavior(4),
    ].map((definition) => toBehaviorInstance(definition as never));
    expect(instances.length).toBeGreaterThan(1);

    expect(decodeBehaviorInstances(encodeBehaviorInstances(instances))).toEqual(
      instances,
    );
  });

  it("cost nothing for a cell that has none", () => {
    expect(encodeBehaviorInstances([])).toBe("");
    expect(decodeBehaviorInstances("")).toEqual([]);
  });

  it("keep the order of the list", () => {
    const ids = ["c", "a", "b"];
    const decoded = decodeBehaviorInstances(
      encodeBehaviorInstances(
        ids.map((behaviorId) => ({ behaviorId, inheritanceRemaining: 0 })),
      ),
    );

    expect(decoded.map(({ behaviorId }) => behaviorId)).toEqual(ids);
  });
});
