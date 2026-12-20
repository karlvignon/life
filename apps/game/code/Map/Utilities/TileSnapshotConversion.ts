import type { TeamId } from "../../../../shared/contracts/Team";
import type {
  LivingCellData,
  LivingCellSnapshot,
} from "../Types/LivingCell.type";
import type { TileSnapshot } from "../Types/Map.type";

/** Conversion de migration : aucun objet Tile mutable n'est transmis à l'ECS. */
export function tileSnapshotToLivingCellData(
  snapshot: Readonly<TileSnapshot>,
  resolveTeamId: (playerId: string) => TeamId,
): LivingCellData | null {
  if (!snapshot.alive) return null;
  if (
    !snapshot.essence ||
    !snapshot.data ||
    !snapshot.provenance ||
    !snapshot.lifeId
  ) {
    throw new Error("A living tile snapshot is incomplete");
  }
  return {
    x: snapshot.x,
    y: snapshot.y,
    essenceId: snapshot.essence.id,
    life: snapshot.data.life,
    maximumLife: snapshot.data.maximumLife,
    reproductionPoints: snapshot.data.reproducibility,
    playerId: snapshot.provenance.playerId,
    teamId: resolveTeamId(snapshot.provenance.playerId),
    rotationDegrees: snapshot.rotation,
    behaviorIds: snapshot.behaviors.map(({ id }) => id),
    lifeId: snapshot.lifeId,
  };
}

export interface TileSnapshotResolvers {
  readonly resolveEssence: (
    essenceId: string,
  ) => NonNullable<TileSnapshot["essence"]>;
  readonly resolveBehaviors: (
    behaviorIds: ReadonlyArray<string>,
  ) => TileSnapshot["behaviors"];
}

export function livingCellSnapshotToTileSnapshot(
  snapshot: Readonly<LivingCellSnapshot>,
  resolvers: TileSnapshotResolvers,
): TileSnapshot {
  return {
    x: snapshot.x,
    y: snapshot.y,
    alive: true,
    essence: resolvers.resolveEssence(snapshot.essenceId),
    data: {
      life: snapshot.life,
      maximumLife: snapshot.maximumLife,
      reproducibility: snapshot.reproductionPoints,
    },
    provenance: {
      kind: "simulation-birth",
      playerId: snapshot.playerId,
    },
    behaviors: resolvers.resolveBehaviors(snapshot.behaviorIds),
    rotation: snapshot.rotationDegrees as TileSnapshot["rotation"],
    lifeId: snapshot.lifeId,
  };
}
