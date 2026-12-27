import { useSyncExternalStore } from "react";
import type { ViewStore } from "@/game-v2/code/Core/Utilities/ViewStore";

/** Lit un modèle de vue, et redessine le composant quand il change. */
export function useViewStore<Value>(store: ViewStore<Value>): Value {
  return useSyncExternalStore(store.subscribe, store.get);
}
