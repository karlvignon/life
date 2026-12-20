export interface GameDomainEventMap {
  "simulation:cycle-advanced": { readonly cycle: number };
  "simulation:season-progressed": {
    readonly cycle: number;
    readonly season: string;
  };
  "simulation:weather-changed": {
    readonly cycle: number;
    readonly weather: string;
  };
  "ui:input-received": { readonly command: string };
  "debug:frame-completed": { readonly frame: number };
}
