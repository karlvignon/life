import { ScreenFrame } from "@/game-v2/code/Core/components/screen-frame";
import { useTranslate } from "@/game-v2/code/Core/hooks/use-translate";
import { Button } from "@/game-v2/code/ui/button";

/** Ce que voit le joueur quand l'interface est tombée. */
export function AppErrorScreen() {
  const t = useTranslate();
  return (
    <ScreenFrame
      title={t("app:error.title")}
      subtitle={t("app:error.description")}
      width="narrow"
    >
      <Button
        size="lg"
        className="h-10 self-center px-6"
        onClick={() => window.location.reload()}
      >
        {t("app:error.reload")}
      </Button>
    </ScreenFrame>
  );
}
