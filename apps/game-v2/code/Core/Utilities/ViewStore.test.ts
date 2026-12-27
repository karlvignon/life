import { expect, it, vi } from "vitest";
import { ViewStore } from "./ViewStore";

it("wakes its listeners only when the value changes", () => {
  const store = new ViewStore(1);
  const listener = vi.fn();
  store.subscribe(listener);

  store.set(1);
  expect(listener).not.toHaveBeenCalled();

  store.set(2);
  expect(listener).toHaveBeenCalledTimes(1);
  expect(store.get()).toBe(2);
});

it("uses the given equality to ignore an equal view model", () => {
  const store = new ViewStore(
    { life: 3 },
    (previous, next) => previous.life === next.life,
  );
  const first = store.get();
  const listener = vi.fn();
  store.subscribe(listener);

  store.set({ life: 3 });

  expect(listener).not.toHaveBeenCalled();
  expect(store.get()).toBe(first);
});

it("stops waking a listener that unsubscribed", () => {
  const store = new ViewStore(0);
  const listener = vi.fn();
  const unsubscribe = store.subscribe(listener);

  unsubscribe();
  store.set(1);

  expect(listener).not.toHaveBeenCalled();
});
