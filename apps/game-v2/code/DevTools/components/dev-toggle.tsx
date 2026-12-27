import { Label } from "@/game-v2/code/ui/label";
import { Switch } from "@/game-v2/code/ui/switch";

interface DevToggleProps {
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
}

/** Un réglage à deux états du panneau de debug. */
export function DevToggle({ label, checked, onChange }: DevToggleProps) {
  return (
    <Label className="justify-between gap-3 text-xs font-normal">
      {label}
      <Switch
        size="sm"
        checked={checked}
        onCheckedChange={(next) => onChange(next)}
      />
    </Label>
  );
}
