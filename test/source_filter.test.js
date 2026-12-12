import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import {
  ALL_SOURCES_OPTION_VALUE,
  I18N,
  collectSources,
  filterItemsBySource,
  normalizeSelectedSource
} from "../js/data.js";

const items = [
  { id: "1", title: "A", url: "https://a.example/1", source: "OpenAI", publishedAt: "2026-12-07T10:00:00Z", summary: "s" },
  { id: "2", title: "B", url: "https://b.example/2", source: "The Verge AI", publishedAt: "2026-12-07T09:00:00Z", summary: "s" },
  { id: "3", title: "C", url: "https://c.example/3", source: "OpenAI", publishedAt: "2026-12-06T10:00:00Z", summary: "s" }
];

describe("collectSources — список источников строится из данных", () => {
  it("уникальные источники из items, отсортированные по алфавиту", () => {
    assert.deepStrictEqual(collectSources(items), ["OpenAI", "The Verge AI"]);
  });

  it("объединяет источники items с полем sources из data/news.json", () => {
    assert.deepStrictEqual(
      collectSources(items, ["Anthropic & Claude Radar", "OpenAI"]),
      ["Anthropic & Claude Radar", "OpenAI", "The Verge AI"]
    );
  });

  it("игнорирует невалидные имена источников и не-массивы", () => {
    const messy = [
      ...items,
      { id: "4", title: "D", url: "https://d.example/4", source: "", publishedAt: "2026-12-06T10:00:00Z", summary: "s" },
      { id: "5", title: "E", url: "https://e.example/5", source: "   ", publishedAt: "2026-12-06T10:00:00Z", summary: "s" },
      { id: "6", title: "F", url: "https://f.example/6", publishedAt: "2026-12-06T10:00:00Z", summary: "s" },
      null
    ];
    assert.deepStrictEqual(collectSources(messy), ["OpenAI", "The Verge AI"]);
    assert.deepStrictEqual(collectSources(messy, [null, 42, "", "MIT Tech Review AI"]), [
      "MIT Tech Review AI",
      "OpenAI",
      "The Verge AI"
    ]);
    assert.deepStrictEqual(collectSources(null), []);
    assert.deepStrictEqual(collectSources(undefined, null), []);
  });

  it("пустые сид-данные дают пустой список без ошибок", () => {
    assert.deepStrictEqual(collectSources([], []), []);
  });
});

describe("filterItemsBySource — фильтрация ленты по источнику", () => {
  it("дефолт «Все источники» возвращает всю ленту", () => {
    assert.deepStrictEqual(filterItemsBySource(items, ALL_SOURCES_OPTION_VALUE), items);
    assert.deepStrictEqual(filterItemsBySource(items, ""), items);
    assert.deepStrictEqual(filterItemsBySource(items, null), items);
    assert.deepStrictEqual(filterItemsBySource(items, undefined), items);
  });

  it("выбранный источник оставляет только его новости", () => {
    const filtered = filterItemsBySource(items, "OpenAI");
    assert.deepStrictEqual(filtered, [items[0], items[2]]);
    assert.ok(filtered.every(item => item.source === "OpenAI"));
    assert.deepStrictEqual(filterItemsBySource(items, "The Verge AI"), [items[1]]);
  });

  it("источник без новостей — пустой результат, исходный массив не мутируется", () => {
    assert.deepStrictEqual(filterItemsBySource(items, "Нет такого источника"), []);
    assert.deepStrictEqual(filterItemsBySource([], "OpenAI"), []);
    assert.deepStrictEqual(filterItemsBySource("не массив", "OpenAI"), []);

    const snapshot = structuredClone(items);
    filterItemsBySource(items, "OpenAI");
    assert.deepStrictEqual(items, snapshot);
  });
});

describe("normalizeSelectedSource — выбор фильтра после обновления данных", () => {
  const available = collectSources(items);

  it("валидный выбранный источник сохраняется", () => {
    assert.strictEqual(normalizeSelectedSource("OpenAI", available), "OpenAI");
  });

  it("исчезнувший после обновления источник мягко откатывается на «Все источники»", () => {
    assert.strictEqual(normalizeSelectedSource("Удалённый источник", available), ALL_SOURCES_OPTION_VALUE);
    assert.strictEqual(normalizeSelectedSource("", available), ALL_SOURCES_OPTION_VALUE);
    assert.strictEqual(normalizeSelectedSource(ALL_SOURCES_OPTION_VALUE, available), ALL_SOURCES_OPTION_VALUE);
    assert.strictEqual(normalizeSelectedSource(null, available), ALL_SOURCES_OPTION_VALUE);
    assert.strictEqual(normalizeSelectedSource(42, available), ALL_SOURCES_OPTION_VALUE);
    assert.strictEqual(normalizeSelectedSource("OpenAI", []), ALL_SOURCES_OPTION_VALUE);
  });

  it("пустой список источников — всегда «Все источники»", () => {
    assert.strictEqual(normalizeSelectedSource("OpenAI", collectSources([])), ALL_SOURCES_OPTION_VALUE);
  });
});

describe("фильтр источников на реальных data/news.json", () => {
  const raw = JSON.parse(readFileSync(new URL("../data/news.json", import.meta.url), "utf8"));
  const realSources = collectSources(raw.items, raw.sources);

  it("каждый источник из данных попадает в select", () => {
    assert.ok(realSources.length > 0, "в данных должны быть источники");
    for (const item of raw.items) {
      assert.ok(realSources.includes(item.source), `источник ${item.source} отсутствует в списке`);
    }
    for (const source of raw.sources ?? []) {
      assert.ok(realSources.includes(source), `источник ${source} из поля sources отсутствует в списке`);
    }
  });

  it("выбор источника показывает только его новости, «Все источники» — всю ленту", () => {
    const bySource = new Map();
    for (const item of raw.items) {
      bySource.set(item.source, [...(bySource.get(item.source) ?? []), item]);
    }

    for (const [source, expected] of bySource) {
      const filtered = filterItemsBySource(raw.items, source);
      assert.strictEqual(filtered.length, expected.length, source);
      assert.ok(filtered.every(item => item.source === source), source);
    }

    assert.strictEqual(filterItemsBySource(raw.items, ALL_SOURCES_OPTION_VALUE).length, raw.items.length);
  });

  it("источник из поля sources без новостей даёт пустой результат (пустое состояние)", () => {
    const itemsBySource = new Set(raw.items.map(item => item.source));
    const withoutItems = (raw.sources ?? []).filter(source => !itemsBySource.has(source));
    for (const source of withoutItems) {
      assert.deepStrictEqual(filterItemsBySource(raw.items, source), []);
    }
  });
});

describe("i18n — строки фильтра источника есть во всех языках", () => {
  it("allSources, sourceFilterAria и sourceEmpty заданы для ru/en/zh", () => {
    for (const lang of ["ru", "en", "zh"]) {
      const dict = I18N[lang];
      assert.ok(dict.allSources, `${lang}: allSources`);
      assert.ok(dict.sourceFilterAria, `${lang}: sourceFilterAria`);
      assert.ok(dict.sourceEmpty.includes("{source}"), `${lang}: sourceEmpty содержит плейсхолдер {source}`);
    }
  });
});
