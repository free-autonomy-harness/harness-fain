import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import {
  ALL_SOURCES_VALUE,
  collectSources,
  filterBySource
} from "../js/data.js";

function makeItem(id, source, publishedAt = "2026-12-12T10:00:00.000Z") {
  return {
    id,
    title: `Новость ${id}`,
    url: `https://example.com/${id}`,
    source,
    summary: `summary ${id}`,
    publishedAt
  };
}

describe("ALL_SOURCES_VALUE — маркер опции «все источники»", () => {
  it("стабильное строковое значение", () => {
    assert.strictEqual(ALL_SOURCES_VALUE, "all");
  });
});

describe("collectSources — список источников строится из данных", () => {
  it("собирает уникальные источники из item и сортирует их", () => {
    const items = [
      makeItem("1", "The Verge AI"),
      makeItem("2", "OpenAI"),
      makeItem("3", "OpenAI")
    ];
    assert.deepStrictEqual(collectSources(items), ["OpenAI", "The Verge AI"]);
  });

  it("объединяет поле sources из news.json с источниками item без дублей", () => {
    const items = [makeItem("1", "OpenAI")];
    const known = ["The Verge AI", "OpenAI", "Anthropic & Claude Radar"];
    assert.deepStrictEqual(
      collectSources(items, known),
      ["Anthropic & Claude Radar", "OpenAI", "The Verge AI"]
    );
  });

  it("названия с «&» сохраняются как есть (без HTML-экранирования)", () => {
    const items = [makeItem("1", "Anthropic & Claude Radar")];
    assert.deepStrictEqual(collectSources(items), ["Anthropic & Claude Radar"]);
  });

  it("игнорирует пустые и нестроковые источники", () => {
    const items = [
      makeItem("1", "OpenAI"),
      makeItem("2", "   "),
      { ...makeItem("3", "x"), source: 123 },
      null
    ];
    assert.deepStrictEqual(collectSources(items, [null, 42, "", "OpenAI"]), ["OpenAI"]);
  });

  it("сид news.json без источников и item — пустой список без ошибок", () => {
    assert.deepStrictEqual(collectSources([], []), []);
    assert.deepStrictEqual(collectSources(undefined, undefined), []);
  });

  it("не мутирует входные данные", () => {
    const items = [makeItem("1", "B"), makeItem("2", "A")];
    const known = ["C"];
    collectSources(items, known);
    assert.deepStrictEqual(items.map(item => item.source), ["B", "A"]);
    assert.deepStrictEqual(known, ["C"]);
  });
});

describe("filterBySource — фильтрация ленты по выбранному источнику", () => {
  const items = [
    makeItem("1", "OpenAI"),
    makeItem("2", "The Verge AI"),
    makeItem("3", "OpenAI")
  ];

  it("«все источники» — вся лента", () => {
    assert.deepStrictEqual(filterBySource(items, ALL_SOURCES_VALUE), items);
  });

  it("пустое или невалидное значение — вся лента", () => {
    assert.deepStrictEqual(filterBySource(items, ""), items);
    assert.deepStrictEqual(filterBySource(items, null), items);
    assert.deepStrictEqual(filterBySource(items, undefined), items);
  });

  it("конкретный источник — только его новости, порядок сохранён", () => {
    const filtered = filterBySource(items, "OpenAI");
    assert.deepStrictEqual(filtered, [items[0], items[2]]);
  });

  it("источник без новостей — пустой список (пустое состояние)", () => {
    assert.deepStrictEqual(filterBySource(items, "MIT Tech Review AI"), []);
  });

  it("совпадение точное, по полному названию", () => {
    assert.deepStrictEqual(filterBySource(items, "openai"), []);
    assert.deepStrictEqual(filterBySource(items, "Open"), []);
  });

  it("не-массив на входе — пустой список", () => {
    assert.deepStrictEqual(filterBySource(null, "OpenAI"), []);
    assert.deepStrictEqual(filterBySource(undefined, ALL_SOURCES_VALUE), []);
    assert.deepStrictEqual(filterBySource("nope", "OpenAI"), []);
  });

  it("не мутирует исходную ленту", () => {
    const copy = [...items];
    filterBySource(items, "OpenAI");
    assert.deepStrictEqual(items, copy);
  });
});

describe("фильтр переживает почасовое обновление news.json", () => {
  it("новый источник из обновления попадает в select и фильтруется", () => {
    // До обновления
    let items = [makeItem("1", "OpenAI")];
    let sources = collectSources(items, ["OpenAI"]);
    assert.deepStrictEqual(sources, ["OpenAI"]);
    assert.strictEqual(filterBySource(items, "OpenAI").length, 1);

    // Почасовое обновление принесло новости нового источника
    const updatedItems = [...items, makeItem("2", "Hugging Face")];
    const updatedSources = collectSources(updatedItems, [...sources, "Hugging Face"]);
    assert.deepStrictEqual(updatedSources, ["Hugging Face", "OpenAI"]);
    assert.deepStrictEqual(
      filterBySource(updatedItems, "Hugging Face").map(item => item.id),
      ["2"]
    );
    // Выбранный ранее источник продолжает работать
    assert.deepStrictEqual(
      filterBySource(updatedItems, "OpenAI").map(item => item.id),
      ["1"]
    );

    // После следующего обновления источник исчез — устаревших опций нет
    const shrunkItems = [makeItem("2", "Hugging Face")];
    const shrunkSources = collectSources(shrunkItems, []);
    assert.deepStrictEqual(shrunkSources, ["Hugging Face"]);
    assert.deepStrictEqual(filterBySource(shrunkItems, "OpenAI"), []);
  });

  it("источник из поля sources без item — пустое состояние через фильтр", () => {
    const items = [makeItem("1", "OpenAI")];
    const sources = collectSources(items, ["MIT Tech Review AI"]);
    assert.ok(sources.includes("MIT Tech Review AI"));
    assert.deepStrictEqual(filterBySource(items, "MIT Tech Review AI"), []);
  });
});
