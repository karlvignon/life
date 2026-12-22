import { defineResource } from "../../Core/ECS/ComponentType";
import type { PlayerBalance } from "../Definitions/PlayerBalance";

export const PlayerBalanceResource =
  defineResource<Readonly<PlayerBalance>>("player.balance");
