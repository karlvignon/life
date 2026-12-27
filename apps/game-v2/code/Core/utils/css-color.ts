/** Une couleur du jeu (`0xrrggbb`) telle que le CSS l'écrit. */
export function toCssColor(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}
