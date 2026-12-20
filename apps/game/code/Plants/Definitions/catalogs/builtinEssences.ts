import { defineEssence } from "../EssenceDefinition";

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
  defineEssence({
    id: "mushroom",
    familyId: "mushroom",
    name: "Mushroom",
    color: 0x8b4513,
    evolutionBehaviorIds: ["mushroom-cross-birth"],
    weatherBehaviorIds: ["mushroom-cold-damage"],
  }),
  defineEssence({
    id: "mushroom-sprout",
    familyId: "mushroom",
    priority: 1,
    name: "Mushroom sprout",
    color: 0x8b4513,
    initialState: { reproductionPoints: 7 },
    evolutionBehaviorIds: ["mushroom-cross-birth", "mushroom-sprout-birth"],
    weatherBehaviorIds: ["mushroom-cold-damage"],
  }),
  defineEssence({
    id: "turning-mushroom",
    familyId: "mushroom",
    priority: 1,
    name: "Turning mushroom",
    color: 0x8b4513,
    evolutionBehaviorIds: [
      "mushroom-cross-birth",
      "turning-mushroom-sequence-birth",
    ],
    weatherBehaviorIds: ["mushroom-cold-damage"],
  }),
  defineEssence({
    id: "flora",
    name: "Flora",
    color: 0xec4899,
    evolutionBehaviorIds: ["flora-ring-birth"],
  }),
  defineEssence({
    id: "tree",
    name: "Tree",
    color: 0x16a34a,
    evolutionBehaviorIds: ["tree-diagonal-birth"],
    lifecycleBehaviorIds: ["tree-temperature-aura"],
  }),
]);
