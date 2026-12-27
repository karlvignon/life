import { describe, expect, it, vi } from "vitest";
import { CARD_COST, cellCost } from "@/shared/content/cards/CardCost";
import {
  cardPowersOfFamily,
  EXPLOSIVE_POWER,
  POISON_POWER,
  SILENCER_POWER,
} from "@/shared/content/cards/CardPower";
import { CUSTOM_CARD_GRID_SIZE } from "@/shared/content/cards/CustomCard";
import { GRID_KINDS } from "@/shared/content/map/mapGrid";
import { contentMessage, literal, message } from "../../Core/I18n/Message";
import { createBehaviorCatalog, createEssenceCatalog } from "../../Plants/main";
import { presentCardCreator } from "../Utilities/presentCardCreator";
import { CardCatalog } from "./CardCatalog.resource";
import { CardCreator, type EditedCard } from "./CardCreator.resource";

const EDITED: EditedCard = {
  cardId: "flora:poison-flora",
  label: "PoisonFlora",
  cells: [
    { x: 1, y: 1, familyId: "flora", powerIds: [POISON_POWER.id] },
    { x: 2, y: 1, familyId: "mushroom" },
  ],
  replaceable: false,
};

function openCreator(): CardCreator {
  const creator = new CardCreator();
  creator.open();
  return creator;
}

describe("CardCreator", () => {
  it("opens on a blank card that costs nothing", () => {
    const creator = new CardCreator();
    expect(creator.isOpen).toBe(false);

    creator.open();
    expect(creator.isOpen).toBe(true);
    expect(creator.selectedFamilyId).toBeNull();
    expect(creator.selectedEssenceId).toBeNull();
    expect(creator.selectedPowerIds).toEqual([]);
    expect(creator.cells).toEqual([]);
    expect(creator.cost).toBe(0);
    expect(creator.issues).toEqual(["no-cell"]);
  });

  it("fills an empty cell on click and empties it on a second click", () => {
    const creator = openCreator();
    creator.selectFamily("mushroom");

    creator.toggleCell(1, 2);
    creator.toggleCell(3, 0);
    expect(creator.cells).toEqual([
      { x: 1, y: 2, familyId: "mushroom" },
      { x: 3, y: 0, familyId: "mushroom" },
    ]);
    expect(creator.cost).toBe(2 * cellCost("mushroom"));
    expect(creator.issues).toEqual([]);

    creator.toggleCell(1, 2);
    expect(creator.cells).toEqual([{ x: 3, y: 0, familyId: "mushroom" }]);
    expect(creator.cost).toBe(cellCost("mushroom"));
  });

  it("places no cell before a family is picked", () => {
    const creator = openCreator();
    const revision = creator.revision;

    creator.toggleCell(0, 0);
    expect(creator.cells).toEqual([]);
    expect(creator.revision).toBe(revision);
  });

  it("gives new cells the selected essence, charged once for the card", () => {
    const creator = openCreator();
    creator.selectFamily("mushroom");
    creator.toggleCell(0, 0);

    creator.selectEssence("mushroom-sprout-2");
    creator.toggleCell(1, 0);
    creator.toggleCell(2, 0);
    expect(creator.cells).toEqual([
      { x: 0, y: 0, familyId: "mushroom" },
      { x: 1, y: 0, familyId: "mushroom", essenceId: "mushroom-sprout-2" },
      { x: 2, y: 0, familyId: "mushroom", essenceId: "mushroom-sprout-2" },
    ]);
    expect(creator.cost).toBe(
      3 * cellCost("mushroom") + CARD_COST.assignedEssence,
    );

    // Sans case qui la porte, l'essence n'est plus payée.
    creator.toggleCell(1, 0);
    creator.toggleCell(2, 0);
    expect(creator.cost).toBe(cellCost("mushroom"));

    creator.selectEssence(null);
    creator.toggleCell(3, 3);
    expect(creator.cells).toEqual([
      { x: 0, y: 0, familyId: "mushroom" },
      { x: 3, y: 3, familyId: "mushroom" },
    ]);
  });

  it("gives each cell the family selected when it was placed", () => {
    const creator = openCreator();
    creator.selectFamily("mushroom");
    creator.selectEssence("mushroom-sprout-2");
    creator.toggleCell(0, 0);

    // L'essence et les pouvoirs sélectionnés sont propres à une famille.
    creator.selectFamily("flora");
    expect(creator.selectedFamilyId).toBe("flora");
    expect(creator.selectedEssenceId).toBeNull();
    creator.toggleCell(1, 0);
    creator.selectFamily("tree");
    creator.toggleCell(2, 0);

    // Les cellules déjà posées ne changent pas avec la sélection.
    expect(creator.cells).toEqual([
      { x: 0, y: 0, familyId: "mushroom", essenceId: "mushroom-sprout-2" },
      { x: 1, y: 0, familyId: "flora" },
      { x: 2, y: 0, familyId: "tree" },
    ]);
    expect(creator.cost).toBe(
      cellCost("mushroom") +
        cellCost("flora") +
        cellCost("tree") +
        CARD_COST.assignedEssence,
    );
    // Le prix suit le barème : seul le dessin est jugé ici.
    expect(creator.issues.filter((issue) => issue !== "over-budget")).toEqual(
      [],
    );
  });

  it("gives new cells the selected powers, each charged once for the card", () => {
    const creator = openCreator();
    creator.selectFamily("flora");
    creator.toggleCell(0, 0);

    creator.togglePower(POISON_POWER.id);
    expect(creator.selectedPowerIds).toEqual([POISON_POWER.id]);
    creator.toggleCell(1, 0);
    creator.toggleCell(2, 0);
    creator.togglePower(EXPLOSIVE_POWER.id);
    creator.toggleCell(3, 0);
    creator.togglePower(POISON_POWER.id);
    creator.togglePower(EXPLOSIVE_POWER.id);
    expect(creator.selectedPowerIds).toEqual([]);
    creator.toggleCell(0, 1);

    const flora = { familyId: "flora" };
    expect(creator.cells).toEqual([
      { x: 0, y: 0, ...flora },
      { x: 1, y: 0, ...flora, powerIds: [POISON_POWER.id] },
      { x: 2, y: 0, ...flora, powerIds: [POISON_POWER.id] },
      {
        x: 3,
        y: 0,
        ...flora,
        powerIds: [EXPLOSIVE_POWER.id, POISON_POWER.id],
      },
      { x: 0, y: 1, ...flora },
    ]);
    expect(creator.cost).toBe(5 * cellCost("flora") + 2 * CARD_COST.power);

    // Sans cellule qui le porte, un pouvoir n'est plus payé.
    creator.selectFamily("mushroom");
    expect(creator.selectedPowerIds).toEqual([]);
    creator.selectFamily("flora");
    creator.togglePower(POISON_POWER.id);
    creator.togglePower(EXPLOSIVE_POWER.id);
    creator.toggleCell(3, 0);
    expect(creator.cost).toBe(4 * cellCost("flora") + CARD_COST.power);
  });

  it("prices the next cell on its own, whatever is already placed", () => {
    const creator = openCreator();
    expect(creator.brushCost).toBe(0);

    creator.selectFamily("flora");
    expect(creator.brushCost).toBe(cellCost("flora"));
    creator.togglePower(POISON_POWER.id);
    creator.togglePower(EXPLOSIVE_POWER.id);
    const cost = cellCost("flora") + 2 * CARD_COST.power;
    expect(creator.brushCost).toBe(cost);
    // Poser la cellule ne change pas le prix de la suivante.
    creator.toggleCell(0, 0);
    expect(creator.brushCost).toBe(cost);

    creator.selectFamily("mushroom");
    creator.selectEssence("mushroom-sprout-2");
    expect(creator.brushCost).toBe(
      cellCost("mushroom") + CARD_COST.assignedEssence,
    );
  });

  it("replaces a cell that differs from the selection, and removes it otherwise", () => {
    const creator = openCreator();
    creator.selectFamily("mushroom");
    creator.toggleCell(1, 1);

    // Autre famille : la cellule est remplacée, pas retirée.
    creator.selectFamily("flora");
    creator.toggleCell(1, 1);
    expect(creator.cells).toEqual([{ x: 1, y: 1, familyId: "flora" }]);

    // Autre pouvoir : remplacée encore.
    creator.togglePower(POISON_POWER.id);
    creator.toggleCell(1, 1);
    expect(creator.cells).toEqual([
      { x: 1, y: 1, familyId: "flora", powerIds: [POISON_POWER.id] },
    ]);

    // Identique à la sélection : retirée.
    creator.toggleCell(1, 1);
    expect(creator.cells).toEqual([]);
  });

  it("ignores cells outside the grid and any gesture while closed", () => {
    const creator = new CardCreator();
    creator.selectFamily("mushroom");
    creator.togglePower(POISON_POWER.id);
    creator.toggleCell(0, 0);
    expect(creator.selectedFamilyId).toBeNull();
    expect(creator.selectedPowerIds).toEqual([]);
    expect(creator.revision).toBe(0);

    creator.open();
    creator.selectFamily("mushroom");
    creator.toggleCell(CUSTOM_CARD_GRID_SIZE, 0);
    creator.toggleCell(0, -1);
    creator.toggleCell(0.5, 0);
    expect(creator.cells).toEqual([]);
  });

  it("starts again from a blank card each time it opens", () => {
    const creator = openCreator();
    creator.selectFamily("flora");
    creator.togglePower(POISON_POWER.id);
    creator.toggleCell(0, 0);
    creator.close();
    expect(creator.isOpen).toBe(false);

    creator.open();
    expect(creator.selectedFamilyId).toBeNull();
    expect(creator.selectedPowerIds).toEqual([]);
    expect(creator.cells).toEqual([]);
  });

  it("opens on the drawing of an edited card, with the brush of its first cell", () => {
    const creator = new CardCreator();

    creator.open(EDITED);

    expect(creator.editedCard).toBe(EDITED);
    expect(creator.cells).toEqual(EDITED.cells);
    expect(creator.selectedFamilyId).toBe("flora");
    expect(creator.selectedEssenceId).toBeNull();
    expect(creator.selectedPowerIds).toEqual([]);
    expect(creator.cost).toBe(
      cellCost("flora") + cellCost("mushroom") + CARD_COST.power,
    );
    // Le dessin se retouche comme un autre.
    creator.toggleCell(1, 1);
    creator.toggleCell(1, 1);
    expect(creator.cells).toEqual([EDITED.cells[1]]);
    // Rouvert sans carte, il repart de zéro.
    creator.close();
    creator.open();
    expect(creator.editedCard).toBeNull();
    expect(creator.cells).toEqual([]);
    expect(creator.selectedFamilyId).toBeNull();
  });

  it("saves a card only when asked, and asks again each time it opens", () => {
    const creator = new CardCreator();
    creator.toggleSave();
    expect(creator.isSaved).toBe(false);

    creator.open();
    expect(creator.isSaved).toBe(false);
    const revision = creator.revision;
    creator.toggleSave();
    expect(creator.isSaved).toBe(true);
    expect(creator.revision).toBe(revision + 1);
    creator.toggleSave();
    expect(creator.isSaved).toBe(false);

    creator.toggleSave();
    creator.close();
    creator.open(EDITED);
    expect(creator.isSaved).toBe(false);
  });

  it("changes revision only when something visible changes", () => {
    const creator = openCreator();
    const revision = creator.revision;

    creator.open();
    creator.selectEssence(null);
    expect(creator.revision).toBe(revision);

    creator.selectFamily("mushroom");
    creator.selectFamily("mushroom");
    expect(creator.revision).toBe(revision + 1);
    creator.toggleCell(0, 0);
    expect(creator.revision).toBe(revision + 2);
    creator.togglePower(POISON_POWER.id);
    expect(creator.revision).toBe(revision + 3);
    creator.close();
    creator.close();
    expect(creator.revision).toBe(revision + 4);
  });
});

describe("presentCardCreator", () => {
  const catalog = new CardCatalog(createEssenceCatalog());

  it("offers every family, and no essence or power before one is picked", () => {
    const view = presentCardCreator(openCreator(), catalog);

    expect(view.families.map(({ id, active }) => [id, active])).toEqual([
      ["mushroom", false],
      ["flora", false],
      ["tree", false],
    ]);
    expect(view.essences).toEqual([]);
    expect(view.powers).toEqual([]);
    expect(view.gridSize).toBe(CUSTOM_CARD_GRID_SIZE);
    expect(view).toMatchObject({
      familySelected: false,
      cost: 0,
      maximumCost: CARD_COST.maximum,
      powerCost: CARD_COST.power,
      hint: message("cards:creator.hint.pickFamily"),
      canCreate: false,
    });
  });

  it("offers the family essence for free and its assignable essences at their cost", () => {
    const creator = openCreator();
    creator.selectFamily("mushroom");
    creator.selectEssence("mushroom-sprout-2");
    creator.toggleCell(2, 1);
    const mushroom = catalog.getFamily("mushroom")!;

    const view = presentCardCreator(creator, catalog);
    expect(view.essences).toEqual([
      {
        id: null,
        label: contentMessage("essences.mushroom.name", "Mushroom"),
        color: mushroom.essence.color,
        active: false,
        cost: 0,
      },
      // Chaque essence assignable de la famille, celle choisie est active.
      ...mushroom.assignableEssences.map(({ id, name, color }) => ({
        id,
        label: contentMessage(`essences.${id}.name`, name),
        color,
        active: id === "mushroom-sprout-2",
        cost: CARD_COST.assignedEssence,
      })),
    ]);
    expect(view.essences.map(({ label }) => label)).toEqual(
      expect.arrayContaining([
        contentMessage("essences.mushroom-sprout-2.name", "Mushroom sprout 2"),
        contentMessage("essences.turning-mushroom.name", "Turning mushroom"),
      ]),
    );
    expect(view.cells).toEqual([
      {
        x: 2,
        y: 1,
        color: mushroom.assignableEssences[0]!.color,
        assigned: true,
        powerGlyphs: "",
        powers: [],
      },
    ]);
    expect(view).toMatchObject({
      familySelected: true,
      cost: cellCost("mushroom") + CARD_COST.assignedEssence,
      hint: null,
      canCreate: true,
    });

    // Une famille sans essence assignable ne propose que la sienne.
    creator.selectFamily("tree");
    expect(
      presentCardCreator(creator, catalog).essences.map(({ id }) => id),
    ).toEqual([null]);
  });

  it("tells whether the budget can still pay for the next cell", () => {
    const { maximum } = CARD_COST;
    const budget = (cost: number, brushCost: number) => {
      const creator = openCreator();
      vi.spyOn(creator, "cost", "get").mockReturnValue(cost);
      vi.spyOn(creator, "brushCost", "get").mockReturnValue(brushCost);
      return presentCardCreator(creator, catalog).brushBudget;
    };

    expect(budget(0, maximum)).toBe("within");
    expect(budget(maximum - 1, 1)).toBe("within");
    expect(budget(maximum, 1)).toBe("tight");
    expect(budget(1, maximum)).toBe("tight");
    // Déjà dépassé, par la carte ou par cette cellule à elle seule.
    expect(budget(maximum + 1, 0)).toBe("over");
    expect(budget(0, maximum + 1)).toBe("over");
  });

  it.each(GRID_KINDS)(
    "draws on the cells of a %s game, with the powers written for them",
    (gridKind) => {
      const behaviors = createBehaviorCatalog([], gridKind);
      const onGrid = new CardCatalog(createEssenceCatalog(behaviors), {
        gridKind,
      });
      const creator = openCreator();
      creator.selectFamily("flora");

      const view = presentCardCreator(creator, onGrid);

      expect(view.gridKind).toBe(gridKind);
      expect(view.powers.map(({ id, rulesText }) => [id, rulesText])).toEqual(
        cardPowersOfFamily("flora", gridKind).map(({ id, rulesText }) => [
          id,
          contentMessage(`powers.${id}.rulesText`, rulesText),
        ]),
      );
    },
  );

  it("offers the powers of the selected family and marks the cells carrying them", () => {
    const creator = openCreator();
    creator.selectFamily("mushroom");
    creator.toggleCell(0, 0);
    creator.selectFamily("flora");
    creator.togglePower(POISON_POWER.id);
    creator.togglePower(EXPLOSIVE_POWER.id);
    creator.toggleCell(1, 0);
    creator.togglePower(EXPLOSIVE_POWER.id);

    const view = presentCardCreator(creator, catalog);
    expect(view.powers.map(({ id, active }) => [id, active])).toEqual(
      cardPowersOfFamily("flora").map(({ id }) => [id, id === POISON_POWER.id]),
    );
    expect(view.powers[0]).toMatchObject({
      label: contentMessage(
        `powers.${POISON_POWER.id}.label`,
        POISON_POWER.label,
      ),
      glyph: POISON_POWER.glyph,
      display: POISON_POWER.behavior.display,
      rulesText: contentMessage(
        `powers.${POISON_POWER.id}.rulesText`,
        POISON_POWER.rulesText,
      ),
    });
    // Chaque cellule montre la couleur de sa famille et ses propres pouvoirs.
    expect(view.cells).toEqual([
      {
        x: 0,
        y: 0,
        color: catalog.getFamily("mushroom")!.essence.color,
        assigned: false,
        powerGlyphs: "",
        powers: [],
      },
      {
        x: 1,
        y: 0,
        color: catalog.getFamily("flora")!.essence.color,
        assigned: false,
        powerGlyphs: EXPLOSIVE_POWER.glyph + POISON_POWER.glyph,
        powers: [EXPLOSIVE_POWER, POISON_POWER].map(
          ({ id, label, behavior }) => ({
            id,
            label: contentMessage(`powers.${id}.label`, label),
            display: behavior.display,
          }),
        ),
      },
    ]);

    // Changer de famille change les pouvoirs proposés : aucun n'est encore porté.
    creator.selectFamily("tree");
    expect(
      presentCardCreator(creator, catalog).powers.map(({ id, active }) => [
        id,
        active,
      ]),
    ).toEqual(cardPowersOfFamily("tree").map(({ id }) => [id, false]));
  });

  it("offers the Silencer to mushrooms, and to no other family", () => {
    const creator = openCreator();
    const offered = () =>
      presentCardCreator(creator, catalog).powers.map(({ id }) => id);

    for (const { id: familyId } of presentCardCreator(creator, catalog)
      .families) {
      creator.selectFamily(familyId);
      expect(offered().includes(SILENCER_POWER.id)).toBe(
        familyId === "mushroom",
      );
    }

    creator.selectFamily("mushroom");
    creator.togglePower(SILENCER_POWER.id);
    creator.toggleCell(0, 0);
    const view = presentCardCreator(creator, catalog);
    expect(
      view.powers.find(({ id }) => id === SILENCER_POWER.id),
    ).toMatchObject({
      active: true,
      glyph: SILENCER_POWER.glyph,
      rulesText: contentMessage(
        `powers.${SILENCER_POWER.id}.rulesText`,
        SILENCER_POWER.rulesText,
      ),
    });
    expect(view.cells).toEqual([
      expect.objectContaining({
        x: 0,
        y: 0,
        powerGlyphs: SILENCER_POWER.glyph,
      }),
    ]);
    expect(creator.cost).toBe(cellCost("mushroom") + CARD_COST.power);
  });

  it("reserves the essence room of the largest family, whatever the one selected", () => {
    const creator = openCreator();
    const slots = () => presentCardCreator(creator, catalog).essenceSlots;
    const expected = Math.max(
      ...catalog.creatableFamilies.map(
        ({ assignableEssences }) => 1 + assignableEssences.length,
      ),
    );

    expect(slots()).toBe(expected);
    creator.selectFamily("tree");
    expect(slots()).toBe(expected);
  });

  it("says what validating does: a new card, a copy, or a replacement", () => {
    const view = (edited?: EditedCard) => {
      const creator = new CardCreator();
      creator.open(edited);
      const { mode, title, note, validateLabel, saved } = presentCardCreator(
        creator,
        catalog,
      );
      return { mode, title, note, validateLabel, saved };
    };

    expect(view()).toEqual({
      mode: "create",
      title: message("cards:creator.title.create"),
      note: null,
      validateLabel: message("cards:creator.validate.create"),
      saved: false,
    });
    // Une carte verrouillée reste : le bouton crée, à partir d'une copie.
    expect(view(EDITED)).toMatchObject({
      mode: "copy",
      // Une carte du jeu : son nom se traduit.
      title: message("cards:creator.title.copy", {
        label: contentMessage(`cards.${EDITED.cardId}.label`, "PoisonFlora"),
      }),
      note: message("cards:creator.note.copy"),
      validateLabel: message("cards:creator.validate.create"),
    });
    expect(
      view({
        ...EDITED,
        cardId: "custom:2",
        label: "Custom 2",
        replaceable: true,
      }),
    ).toMatchObject({
      mode: "replace",
      // Une carte créée par un joueur : son nom s'affiche tel quel.
      title: message("cards:creator.title.replace", {
        label: literal("Custom 2"),
      }),
      note: message("cards:creator.note.replace"),
      validateLabel: message("cards:creator.validate.replace"),
    });
  });

  it("shows whether the card will be saved", () => {
    const creator = openCreator();
    expect(presentCardCreator(creator, catalog).saved).toBe(false);

    creator.toggleSave();
    expect(presentCardCreator(creator, catalog).saved).toBe(true);
  });

  it("asks for a cell once the family is picked", () => {
    const creator = openCreator();
    creator.selectFamily("flora");

    expect(presentCardCreator(creator, catalog)).toMatchObject({
      hint: message("cards:creator.hint.noCell"),
      canCreate: false,
    });
  });
});
