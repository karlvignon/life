import {
  MUSHROOM_BLOOM_ESSENCE_ID,
  MUSHROOM_BLOOM_REPRODUCTION_POINTS,
  MUSHROOM_REPRODUCTION_POINTS,
  MUSHROOM_SPROUT_2_ESSENCE_ID,
  MUSHROOM_SPROUT_2_REPRODUCTION_POINTS,
  TREE_REPRODUCTION_POINTS,
  TURNING_MUSHROOM_REPRODUCTION_POINTS,
} from "../essences";
import { defineEssence } from "../essenceDefinitions";
import { SACRED_TREE_ESSENCE_ID } from "../fixtures";
import {
  FAMILY_BIRTH_BEHAVIOR_ID,
  FIXTURE_DAMAGE_IMMUNITY_BEHAVIOR_ID,
  MUSHROOM_BLOOM_BIRTH_BEHAVIOR_ID,
  MUSHROOM_SPROUT_2_BIRTH_BEHAVIOR_ID,
  TREE_SAPLING_BEHAVIOR_ID,
} from "./builtinBehaviors";

export const BUILTIN_ESSENCE_DEFINITIONS = Object.freeze([
  defineEssence({
    id: "game-of-life",
    name: "Conway",
    color: 0x00ff88,
    evolutionBehaviorIds: ["conway-b3-s23"],
  }),
  defineEssence({
    id: "high-life",
    name: "HighLife",
    color: 0x3b82f6,
    evolutionBehaviorIds: ["highlife-b36-s23"],
  }),
  defineEssence({ id: "static", name: "Static", color: 0xf97316 }),
  // Inerte : ni naissance, ni reproductibilité, ni effet de météo, insensible
  // aux dégâts. Sert de point de départ.
  defineEssence({
    id: "fixture",
    name: "Fixture",
    color: 0x94a3b8,
    initialState: { reproductionPoints: 0 },
    modifierBehaviorIds: [FIXTURE_DAMAGE_IMMUNITY_BEHAVIOR_ID],
  }),
  // Fixture capturable : inerte et insensible aux dégâts comme un spawn. Ce
  // qui la rend capturable est un comportement de sa cellule (`fixtures.ts`).
  defineEssence({
    id: SACRED_TREE_ESSENCE_ID,
    familyId: "fixture",
    name: "Sacred tree",
    color: 0xfacc15,
    initialState: { reproductionPoints: 0 },
    modifierBehaviorIds: [FIXTURE_DAMAGE_IMMUNITY_BEHAVIOR_ID],
  }),
  defineEssence({
    id: "mushroom",
    familyId: "mushroom",
    name: "Mushroom",
    color: 0x8b4513,
    initialState: { reproductionPoints: MUSHROOM_REPRODUCTION_POINTS },
    evolutionBehaviorIds: [FAMILY_BIRTH_BEHAVIOR_ID],
    weatherBehaviorIds: ["mushroom-cold-damage"],
  }),
  defineEssence({
    id: "turning-mushroom",
    familyId: "mushroom",
    priority: 1,
    name: "Turning mushroom",
    color: 0x8b4513,
    assignable: true,
    initialState: { reproductionPoints: TURNING_MUSHROOM_REPRODUCTION_POINTS },
    evolutionBehaviorIds: [
      FAMILY_BIRTH_BEHAVIOR_ID,
      "turning-mushroom-sequence-birth",
    ],
    weatherBehaviorIds: ["mushroom-cold-damage"],
  }),
  defineEssence({
    id: "flora",
    name: "Flora",
    color: 0xec4899,
    evolutionBehaviorIds: [FAMILY_BIRTH_BEHAVIOR_ID],
  }),
  defineEssence({
    id: "tree",
    name: "Tree",
    color: 0x16a34a,
    initialState: { reproductionPoints: TREE_REPRODUCTION_POINTS },
    evolutionBehaviorIds: [TREE_SAPLING_BEHAVIOR_ID],
    lifecycleBehaviorIds: ["tree-temperature-aura"],
  }),
  // En fin de catalogue : le rang des essences qui précèdent ne bouge pas.
  defineEssence({
    id: MUSHROOM_SPROUT_2_ESSENCE_ID,
    familyId: "mushroom",
    priority: 1,
    name: "Mushroom sprout 2",
    color: 0x8b4513,
    assignable: true,
    initialState: {
      reproductionPoints: MUSHROOM_SPROUT_2_REPRODUCTION_POINTS,
    },
    // Pas de naissance de famille : seule sa course la fait naître, et une
    // course n'a qu'une tête.
    evolutionBehaviorIds: [MUSHROOM_SPROUT_2_BIRTH_BEHAVIOR_ID],
    weatherBehaviorIds: ["mushroom-cold-damage"],
  }),
  defineEssence({
    id: MUSHROOM_BLOOM_ESSENCE_ID,
    familyId: "mushroom",
    priority: 1,
    name: "Mushroom bloom",
    color: 0xb45309,
    assignable: true,
    initialState: { reproductionPoints: MUSHROOM_BLOOM_REPRODUCTION_POINTS },
    evolutionBehaviorIds: [MUSHROOM_BLOOM_BIRTH_BEHAVIOR_ID],
    weatherBehaviorIds: ["mushroom-cold-damage"],
  }),
]);
