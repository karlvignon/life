import { describe, expect, it } from "vitest";
import { CONTENT_NAMESPACE, RESOURCES } from "./locales";
import { contentMessage, literal, message, type Message } from "./Message";
import { i18n, translate } from "./translate";

describe("translate", () => {
  it("gives the sentence of a key, with its values", () => {
    expect(
      translate(message("account:issue.passwordTooShort", { minimum: 8 })),
    ).toBe("The password needs at least 8 characters");
  });

  it("translates a value that is itself a message", () => {
    const nested: Message = message("account:issue.passwordTooShort", {
      minimum: literal("some"),
    });
    expect(translate(nested)).toBe(
      "The password needs at least some characters",
    );
  });

  it("leaves a literal text as it is", () => {
    expect(translate(literal("Ada <3"))).toBe("Ada <3");
  });

  it("shows the text of the game content when nothing translates it", () => {
    expect(translate(contentMessage("cards.unknown.label", "Sprout"))).toBe(
      "Sprout",
    );
  });

  it("finds the translation of a content whose id holds a colon", () => {
    i18n.addResourceBundle("en", CONTENT_NAMESPACE, {
      cards: { "flora:poison-flora": { label: "Poison flora" } },
    });
    try {
      expect(
        translate(contentMessage("cards.flora:poison-flora.label", "Fallback")),
      ).toBe("Poison flora");
    } finally {
      i18n.removeResourceBundle("en", CONTENT_NAMESPACE);
    }
  });
});

describe("locales", () => {
  it("has no empty sentence", () => {
    const empty: string[] = [];
    const visit = (node: unknown, path: string): void => {
      if (typeof node === "string") {
        if (node.trim() === "") empty.push(path);
        return;
      }
      for (const [key, child] of Object.entries(node as object)) {
        visit(child, path === "" ? key : `${path}.${key}`);
      }
    };
    visit(RESOURCES, "");
    expect(empty).toEqual([]);
  });
});
