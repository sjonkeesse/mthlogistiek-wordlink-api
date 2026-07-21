import { MthNoFittingArticleError } from "./errors.js";
import type { ColloInput, ProductArticle, ProductDetailsResponse } from "./types.js";

/**
 * The portal's shipment size categories ("articles") encode their limits in
 * the description, e.g. "Colli <10 kg Gordel 250cm, Lengte 150cm":
 * max weight 10 kg, max girth (length + 2*(width+height)) 250 cm, max longest
 * side 150 cm. We parse those limits so the right category can be selected
 * automatically from the actual parcel dimensions.
 */

export interface ParsedArticle {
  id: number;
  description: string;
  maxWeightKg: number;
  maxGirthCm: number;
  maxLengthCm: number;
}

const LIMITS_RE = /<\s*(\d+)\s*kg\s+Gordel\s+(\d+)\s*cm,\s*Lengte\s+(\d+)\s*cm/i;

export function parseArticles(items: ProductArticle[]): ParsedArticle[] {
  const parsed: ParsedArticle[] = [];
  for (const item of items) {
    // Only regular domestic parcel categories are auto-selectable; skip
    // special ones like "Gegarandeerde Brievenbuspost" and "Export ...".
    if (!item.Description.trim().toLowerCase().startsWith("colli <")) continue;
    const match = item.Description.match(LIMITS_RE);
    if (!match) continue;
    parsed.push({
      id: item.Id,
      description: item.Description,
      maxWeightKg: Number(match[1]),
      maxGirthCm: Number(match[2]),
      maxLengthCm: Number(match[3]),
    });
  }
  return parsed.sort((a, b) => a.maxWeightKg - b.maxWeightKg);
}

export function articlesFromProductDetails(details: ProductDetailsResponse): ParsedArticle[] {
  return parseArticles(details.OptionGroupList.Items.flatMap((g) => g.Articles.Items));
}

export function girthCm(collo: Pick<ColloInput, "lengthCm" | "widthCm" | "heightCm">): number {
  const sides = [collo.lengthCm, collo.widthCm, collo.heightCm].sort((a, b) => b - a);
  const [longest = 0, b = 0, c = 0] = sides;
  return longest + 2 * (b + c);
}

/**
 * Pick the smallest category that fits every collo. Weight limits are
 * exclusive ("<10 kg"), size limits inclusive.
 */
export function selectArticle(articles: ParsedArticle[], colli: ColloInput[]): ParsedArticle {
  const fits = articles.find((a) =>
    colli.every(
      (c) =>
        c.weightKg < a.maxWeightKg &&
        girthCm(c) <= a.maxGirthCm &&
        Math.max(c.lengthCm, c.widthCm, c.heightCm) <= a.maxLengthCm,
    ),
  );
  if (!fits) {
    const dims = colli
      .map((c) => `${c.weightKg}kg ${c.lengthCm}x${c.widthCm}x${c.heightCm}cm (gordel ${girthCm(c)}cm)`)
      .join(", ");
    throw new MthNoFittingArticleError(
      `No shipment size category fits colli: ${dims}. ` +
        `Pass an explicit articleId (e.g. for Brievenbuspost or Export) if this is intentional.`,
    );
  }
  return fits;
}
