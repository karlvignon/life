import {
  PlantsBalance,
  type PlantsBalanceConfig,
} from "@/server/src/content/plantsBalance";
import { defineResource } from "../../Core/ECS/ComponentType";

export { PlantsBalance, type PlantsBalanceConfig };

export const PlantsBalanceResource =
  defineResource<PlantsBalance>("plants.balance");
