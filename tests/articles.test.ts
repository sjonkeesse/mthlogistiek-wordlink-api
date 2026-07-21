import { describe, expect, it } from "vitest";
import { girthCm, parseArticles, selectArticle } from "../src/articles.js";
import { MthNoFittingArticleError } from "../src/errors.js";

// Articles as returned by GetProductDetails for product 43.
const RAW_ARTICLES = [
  { Description: "Colli Gegarandeerde Brievenbuspost", Id: 159 },
  { Description: "Colli <02 kg Gordel 150cm, Lengte 100cm", Id: 166 },
  { Description: "Colli <05 kg Gordel 200cm, Lengte 125cm", Id: 169 },
  { Description: "Colli <10 kg Gordel 250cm, Lengte 150cm", Id: 164 },
  { Description: "Colli <20 kg Gordel 275cm, Lengte 200cm", Id: 165 },
  { Description: "Colli <30 kg Gordel 300cm, Lengte 250cm", Id: 167 },
  { Description: "Colli <35 kg Gordel 350cm, Lengte 275cm", Id: 168 },
  { Description: "Export <30 kg Gordel 300cm, Lengte 175cm", Id: 173 },
];

describe("parseArticles", () => {
  it("parses limits and skips special categories", () => {
    const parsed = parseArticles(RAW_ARTICLES);
    expect(parsed.map((a) => a.id)).toEqual([166, 169, 164, 165, 167, 168]);
    expect(parsed[0]).toEqual({
      id: 166,
      description: "Colli <02 kg Gordel 150cm, Lengte 100cm",
      maxWeightKg: 2,
      maxGirthCm: 150,
      maxLengthCm: 100,
    });
  });
});

describe("girthCm", () => {
  it("computes longest side + 2 * (other sides)", () => {
    expect(girthCm({ lengthCm: 150, widthCm: 10, heightCm: 10 })).toBe(190);
    // Order of sides should not matter.
    expect(girthCm({ lengthCm: 10, widthCm: 150, heightCm: 10 })).toBe(190);
  });
});

describe("selectArticle", () => {
  const articles = parseArticles(RAW_ARTICLES);

  it("picks the category from the portal example (3kg, 150x10x10)", () => {
    // The 5kg category allows only 125cm length, so 150cm falls through to <10kg.
    const picked = selectArticle(articles, [
      { weightKg: 3, lengthCm: 150, widthCm: 10, heightCm: 10 },
    ]);
    expect(picked.id).toBe(164);
  });

  it("weight limits are exclusive", () => {
    const picked = selectArticle(articles, [
      { weightKg: 2, lengthCm: 50, widthCm: 10, heightCm: 10 },
    ]);
    expect(picked.id).toBe(169); // exactly 2kg no longer fits "<02 kg"
  });

  it("all colli must fit the chosen category", () => {
    const picked = selectArticle(articles, [
      { weightKg: 1, lengthCm: 50, widthCm: 10, heightCm: 10 },
      { weightKg: 15, lengthCm: 180, widthCm: 20, heightCm: 20 },
    ]);
    expect(picked.id).toBe(165);
  });

  it("throws a helpful error when nothing fits", () => {
    expect(() =>
      selectArticle(articles, [{ weightKg: 50, lengthCm: 300, widthCm: 100, heightCm: 100 }]),
    ).toThrow(MthNoFittingArticleError);
  });
});
