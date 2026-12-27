import {
  CanvasTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  type Texture,
} from "three";
import {
  BEHAVIOR_ICON_IDS,
  type BehaviorIconId,
} from "@/shared/content/behaviorDisplay";

/**
 * Les icônes des comportements, côte à côte dans une texture. La scène reçoit
 * leur dessin en texte SVG : elle ne sait ni d'où il vient, ni comment
 * l'interface les dessine.
 */

/** Le SVG de chaque icône, tracé clair sur fond transparent. */
export type BehaviorIconMarkup = Readonly<Record<BehaviorIconId, string>>;

/**
 * Côté, en pixels, de la case d'une icône : assez pour la caméra la plus
 * proche. De plus loin, la carte graphique la réduit proprement.
 */
export const BEHAVIOR_ICON_PIXELS = 96;
export const BEHAVIOR_ICON_COUNT = BEHAVIOR_ICON_IDS.length;

/** Rang de la case de cette icône dans l'atlas. */
export function behaviorIconIndexOf(icon: BehaviorIconId): number {
  return BEHAVIOR_ICON_IDS.indexOf(icon);
}

/** Dessine toutes les icônes ; la texture est prête quand elles le sont. */
export async function loadBehaviorIconAtlas(
  markup: BehaviorIconMarkup,
): Promise<Texture> {
  const images = await Promise.all(
    BEHAVIOR_ICON_IDS.map((icon) => loadSvg(markup[icon])),
  );
  const canvas = document.createElement("canvas");
  canvas.width = BEHAVIOR_ICON_COUNT * BEHAVIOR_ICON_PIXELS;
  canvas.height = BEHAVIOR_ICON_PIXELS;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no 2D canvas to draw the behavior icons");
  images.forEach((image, rank) => {
    context.drawImage(
      image,
      rank * BEHAVIOR_ICON_PIXELS,
      0,
      BEHAVIOR_ICON_PIXELS,
      BEHAVIOR_ICON_PIXELS,
    );
  });
  const texture = new CanvasTexture(canvas);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  return texture;
}

async function loadSvg(svg: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  return image;
}
