import { describe, expect, test } from "bun:test";
import { orderBuilders, type Builder } from "../../../pipeline/core/registry";

const b = (id: string, requires: string[], produces: string[]): Builder => ({ id, requires, produces, build: async () => {} });

describe("orderBuilders", () => {
  test("orderBuilders sorts by requires", () => {
    const lenses = b("lenses", ["provinces.json", "world.json"], ["lenses.json"]);
    const provinces = b("provinces", ["src:nesdc-gpp", "world.json"], ["provinces.json"]);
    const world = b("world", ["src:geoboundaries-adm1"], ["world.json"]);
    expect(orderBuilders([lenses, provinces, world]).map((x) => x.id)).toEqual(["world", "provinces", "lenses"]);
  });

  test("orderBuilders throws on cycle", () => {
    expect(() => orderBuilders([b("a", ["b.json"], ["a.json"]), b("b", ["a.json"], ["b.json"])])).toThrow(/cycle/);
  });

  test("orderBuilders throws on unknown requirement", () => {
    expect(() => orderBuilders([b("a", ["nowhere.json"], ["a.json"])])).toThrow(/nowhere\.json/);
  });
});
