import { describe, expect, it } from "vitest";
import {
  ControlledPlayersResource,
  PlayerIdentityComponentType,
  TeamCatalogResource,
  TeamMembershipComponentType,
} from "../../Core/Contracts/Player.contract";
import { World } from "../../Core/ECS/World";
import { teamLabelMessage } from "../../Core/I18n/content";
import { literal } from "../../Core/I18n/Message";
import { playerSelectionOptions } from "./PlayerSelectionOptions";

const BLUE = { id: "blue", label: "Blue", color: 0x3b82f6 };
const RED = { id: "red", label: "Red", color: 0xef4444 };

function setup(controlled: ReadonlyArray<string>) {
  const world = new World();
  world.resources.add(
    TeamCatalogResource,
    new Map([
      [BLUE.id, BLUE],
      [RED.id, RED],
    ]),
  );
  world.resources.add(ControlledPlayersResource, new Set(controlled));
  const addPlayer = (playerId: string, label: string, teamId: string) => {
    const entity = world.createEntity();
    world.addComponent(entity, PlayerIdentityComponentType, {
      playerId,
      label,
    });
    world.addComponent(entity, TeamMembershipComponentType, { teamId });
  };
  addPlayer("player-1", "Ada", BLUE.id);
  addPlayer("player-2", "Linus", RED.id);
  addPlayer("player-3", "Grace", BLUE.id);
  return world;
}

describe("playerSelectionOptions", () => {
  it("offers only the players this client can play", () => {
    const world = setup(["player-2"]);

    expect(playerSelectionOptions(world).map(({ id }) => id)).toEqual([
      "player-2",
    ]);
  });

  it("offers them in the order of the roster", () => {
    const world = setup(["player-3", "player-1", "player-2"]);

    expect(playerSelectionOptions(world).map(({ id }) => id)).toEqual([
      "player-1",
      "player-2",
      "player-3",
    ]);
  });

  it("gives each player its name as typed, and its team", () => {
    const world = setup(["player-2"]);

    expect(playerSelectionOptions(world)).toEqual([
      {
        id: "player-2",
        // Un pseudo ne se traduit pas ; le nom d'une équipe, si.
        label: literal("Linus"),
        teamId: RED.id,
        teamLabel: teamLabelMessage(RED.id, RED.label),
        teamColor: RED.color,
      },
    ]);
  });
});
