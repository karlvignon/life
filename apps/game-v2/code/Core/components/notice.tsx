import { TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/game-v2/code/ui/lib/utils";

interface NoticeProps {
  readonly className?: string;
  readonly children: ReactNode;
}

/** Pourquoi la dernière demande n'a pas abouti. */
export function Notice({ className, children }: NoticeProps) {
  return (
    <p
      role="alert"
      className={cn(
        "flex items-center gap-2 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning",
        className,
      )}
    >
      <TriangleAlert className="size-4 shrink-0" aria-hidden />
      {children}
    </p>
  );
}
