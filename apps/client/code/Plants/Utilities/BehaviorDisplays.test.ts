import { describe, expect, it } from "vitest";
import { BLIND_SEEDING_BEHAVIOR } from "@/shared/content/behaviors";
import {
  EXPLOSIVE_POWER,
  POISON_POWER,
} from "@/shared/content/cards/CardPower";
import { World } from "../../Core/ECS/World";
import {
  BehaviorSetComponentType,
  createBehaviorSet,
} from "../Components/BehaviorSet.component";
import { BehaviorCatalogResource, createBehaviorCatalog } from "../main";
import { createBehaviorDisplayReader } from "./BehaviorDisplays";

/** Ce que montre une cellule qui porte ces comportements ; `null` : aucun jeu. */
function displaysOf(behaviorIds: ReadonlyArray<string> | null) {
  const world = new World();
  world.resources.add(
    BehaviorCatalogResource,
    createBehaviorCatalog([
      POISON_POWER.behavior,
      EXPLOSIVE_POWER.behavior,
      BLIND_SEEDING_BEHAVIOR,
    ]),
  );
  const commands = world.commands();
  const entity = commands.createEntity();
  if (behaviorIds) {
    commands.addComponent(
      entity,
      BehaviorSetComponentType,
      createBehaviorSet(
        behaviorIds.map((behaviorId) => ({
          behaviorId,
          inheritanceRemaining: 0,
        })),
      ),
    );
  }
  commands.flush();
  return createBehaviorDisplayReader(world)(entity);
}

describe("createBehaviorDisplayReader", () => {
  it("shows the behaviors of a cell in the order it carries them", () => {
    const { behavior: poison } = POISON_POWER;
    const { behavior: explosive } = EXPLOSIVE_POWER;

    expect(displaysOf([poison.id, explosive.id])).toEqual([
      poison.display,
      explosive.display,
    ]);
    expect(displaysOf([explosive.id, poison.id])).toEqual([
      explosive.display,
      poison.display,
    ]);
  });

  it("skips the behaviors that show nothing, and those it does not know", () => {
    expect(
      displaysOf([
        BLIND_SEEDING_BEHAVIOR.id,
        POISON_POWER.behavior.id,
        "unknown",
      ]),
    ).toEqual([POISON_POWER.behavior.display]);
  });

  it("shows nothing for a cell without any of them", () => {
    expect(displaysOf([])).toEqual([]);
    expect(displaysOf(null)).toEqual([]);
  });
});
