import type { Container } from "pixi.js";
import { defineResource } from "@/client/code/Core/ECS/ComponentType";

/** Racine de la scène PixiJS, installée par la vue de Core. */
export const StageResource = defineResource<Container>("runtime.stage");
