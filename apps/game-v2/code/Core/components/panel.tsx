import type { ComponentProps } from "react";
import { cn } from "@/game-v2/code/ui/lib/utils";

/** Un panneau en verre dépoli : la surface de toute l'interface. */
export function Panel({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("panel p-5", className)} {...props} />;
}
