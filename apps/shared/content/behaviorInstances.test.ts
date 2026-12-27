import { describe, expect, it } from "vitest";
import {
  decodeBehaviorInstances,
  encodeBehaviorInstances,
  toBehaviorInstance,
} from "./behaviorInstances";
import type { BehaviorInstance } from "./behaviors";
import { BUILTIN_BEHAVIOR_DEFINITIONS } from "./catalogs/builtinBehaviors";
import { SPROUT_2_RUNNER } from "./cards/EssenceBehaviors";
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
      // Une tête de course qui n'a pas encore de cap, puis une qui en suit un.
      {
        behaviorId: "runner",
        inheritanceRemaining: -1,
        state: { kind: "runner" },
      },
      {
        behaviorId: "runner-2",
        inheritanceRemaining: -1,
        state: {
          kind: "runner",
          course: { origin: 0, heading: { x: 0, y: -1 }, step: 0, revision: 1 },
        },
      },
      {
        behaviorId: "runner-3",
        inheritanceRemaining: 4,
        state: {
          kind: "runner",
          course: {
            origin: 9_999,
            heading: { x: -3, y: 2 },
            step: 41,
            revision: 12,
          },
        },
      },
      // La traînée d'une course : le même comportement, sans état.
      { behaviorId: "runner", inheritanceRemaining: -1 },
    ];

    expect(decodeBehaviorInstances(encodeBehaviorInstances(instances))).toEqual(
      instances,
    );
  });

  it("tell a head from its trail: only the head carries a state", () => {
    const head = toBehaviorInstance(SPROUT_2_RUNNER);
    const trail: BehaviorInstance = {
      behaviorId: head.behaviorId,
      inheritanceRemaining: head.inheritanceRemaining,
    };
    const [decodedHead, decodedTrail] = decodeBehaviorInstances(
      encodeBehaviorInstances([head, trail]),
    );

    expect(head.state).toEqual({ kind: "runner" });
    expect(decodedHead).toEqual(head);
    expect(decodedTrail).toEqual(trail);
    expect(decodedTrail).not.toHaveProperty("state");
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
