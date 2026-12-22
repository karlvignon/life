import { describe, expect, it } from "vitest";
import { PreSimulationStage } from "../Core/Contracts/Simulation.contract";
import { RecordingScheduler } from "../Core/ECS/Testing/AccessRecorder";
import { SystemPhase } from "../Core/ECS/System";
import { World } from "../Core/ECS/World";
import { FakePlatform } from "../Core/Runtime/FakePlatform";
import { GameRuntime } from "../Core/Runtime/GameRuntime";
import { registerGameSimulation } from "./registerGameSimulation";
import { SERVICE_COVERAGE } from "./Testing/frameContract";

/**
 * Contrat de frame de la simulation : l'ordre des systèmes, la façon dont il
 * est obtenu, et qui écrit quoi. Un échec ici signale un changement
 * d'architecture, pas un détail : on met le contrat à jour en connaissance de
 * cause.
 *
 * La présentation (renderers Pixi) n'est pas couverte : elle ne s'instancie
 * pas hors navigateur.
 */
function createSimulation() {
  const platform = new FakePlatform(320, 240);
  const world = new World();
  const scheduler = new RecordingScheduler().attach(world);
  const runtime = new GameRuntime(world, scheduler);
  registerGameSimulation(runtime, platform, {
    devOptions: { display: { devUi: true, displayChunkRender: true } },
  });
  return { runtime, scheduler };
}

/** La feature propriétaire d'un système est le préfixe de son nom. */
function featureOf(systemName: string): string {
  return systemName.slice(0, systemName.indexOf("."));
}

/**
 * Valeurs écrites par plus d'une feature. Chaque entrée est une exception
 * assumée : soit un contrat de service ou de signalement fait pour ça, soit
 * une dette avec le lot qui la retire. En ajouter une se justifie ici.
 */
const KNOWN_SHARED_WRITERS: Record<string, string[]> = {
  // Façade de service : appliquer un effet y consigne le changement, vider
  // la carte remet le moteur à zéro par `clearAttributes`.
  "attributes.change-log": ["map", "plants"],
  // Façade de service : seul chemin de naissance et de mort d'une cellule.
  // Jouer une carte y passe par `placeCells`, le service de pose de Map.
  "core.cell-command-gateway": ["cards", "map", "plants"],
  // Signalement au rendu, commutatif : chacun y ajoute ce qu'il a changé.
  "core.cell-change-log": ["map", "plants"],
  "core.cell-revision": ["map", "plants"],
};

describe("frame contract", () => {
  it("runs the simulation systems in this order", () => {
    const { scheduler } = createSimulation();

    expect(
      scheduler.describe().map(({ phase, name }) => `${phase} › ${name}`),
    ).toEqual([
      "Input › core.input",
      "Input › player.selection",
      "Input › map.camera-input",
      "Input › map.grid-layout",
      "Input › map.hover-input",
      "Input › cards.selection-input",
      "Input › cards.play-input",
      "Input › cards.creator-input",
      // Horloge, puis porte de pas : tout ce qui suit sait si un cycle passe.
      "PreSimulation › core.game-clock",
      "PreSimulation › core.simulation-step",
      // Environnement du cycle, lu par les règles de la simulation.
      "PreSimulation › season.progress",
      "PreSimulation › weather.seasonal",
      "PreSimulation › weather.publish",
      // Entretien : récupérations et expirations.
      "PreSimulation › player.stamina-recovery",
      "PreSimulation › attributes.modifier-expiration",
      // Commandes des joueurs, appliquées avant le pas de simulation.
      "PreSimulation › cards.commands",
      "PreSimulation › map.clear",
      "Simulation › plants.evolution",
      "Simulation › plants.growth",
      "Simulation › plants.birth-competition",
      "Simulation › plants.behavior-inheritance",
      "Simulation › plants.generation-merge",
      "Simulation › plants.weather-effects",
      "Simulation › plants.lifecycle",
      // Réactions aux faits publiés pendant la frame.
      "PostSimulation › cards.selection-reset",
      "RenderExtraction › map.render-extraction",
      "RenderExtraction › map.tile-info-extraction",
      "RenderExtraction › map.debug-overlay-extraction",
      "Render › core.render-timer",
      "Render › core.frame-end",
    ]);
  });

  it("orders features with named stages, never with private numbers", () => {
    const { scheduler } = createSimulation();
    const stages = new Set<number>(Object.values(PreSimulationStage));

    const offenders = scheduler
      .describe()
      .filter(({ name }) => featureOf(name) !== "core")
      .filter(({ priority }) => priority !== undefined)
      .filter(
        ({ phase, priority }) =>
          phase !== SystemPhase.PreSimulation || !stages.has(priority!),
      )
      .map(({ name, priority }) => `${name} (${priority})`);

    expect(offenders).toEqual([]);
  });

  it("names every system after its feature", () => {
    const { scheduler } = createSimulation();

    for (const { name } of scheduler.describe()) {
      expect(name).toMatch(/^[a-z]+\.[a-z-]+$/);
    }
  });

  it("lets a single feature write each value, known exceptions aside", () => {
    const { scheduler } = createSimulation();
    const writers = new Map<string, Set<string>>();
    for (const { name, writes } of scheduler.describe()) {
      for (const { description } of writes) {
        const features = writers.get(description) ?? new Set();
        writers.set(description, features.add(featureOf(name)));
      }
    }
    const shared = Object.fromEntries(
      [...writers]
        .filter(([, features]) => features.size > 1)
        .map(([type, features]) => [type, [...features].sort()] as const),
    );

    expect(shared).toEqual(KNOWN_SHARED_WRITERS);
  });

  it("touches nothing a system has not declared", () => {
    const { runtime, scheduler } = createSimulation();

    // Horloge de lancement : assez de frames pour passer plusieurs cycles.
    for (let frame = 0; frame < 40; frame += 1) runtime.tick(250);

    expect(
      scheduler.recorder.undeclaredAccesses(scheduler, SERVICE_COVERAGE),
    ).toEqual([]);
  });
});
