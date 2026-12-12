import { applyUserPreferences, initAsciiSineWaves, initTopPanel } from "./ui.js";
import {
  ALL_SOURCES_VALUE,
  collectSources,
  fetchAndSyncNews,
  filterBySource,
  getLocalCacheState,
  t
} from "./data.js";
import {
  getSourceFilterValue,
  populateSourceFilter,
  renderFeed,
  showEmptyFeedStatus,
  showEmptySourceStatus,
  updateFooterTimestamp
} from "./feed.js";

document.addEventListener("DOMContentLoaded", () => {
  applyUserPreferences();
  applyStaticTranslations();
  initTopPanel();
  initAsciiSineWaves();
  initNewsFeed();
});

function applyStaticTranslations() {
  const dict = t();
  document.title = dict.pageTitleFeed;

  const settingsLink = document.getElementById("nav-settings-link");
  if (settingsLink) {
    settingsLink.setAttribute("aria-label", dict.settingsAria);
    settingsLink.setAttribute("title", dict.settingsAria);
  }

  const initialStatus = document.getElementById("initial-status");
  if (initialStatus) {
    initialStatus.textContent = dict.syncing;
  }

  const updatedLabel = document.getElementById("updated-label");
  if (updatedLabel) {
    updatedLabel.textContent = dict.updated;
  }

  const sourceFilter = document.getElementById("source-filter");
  if (sourceFilter) {
    sourceFilter.setAttribute("aria-label", dict.sourceFilterAria);
    const allOption = sourceFilter.querySelector(`option[value="${ALL_SOURCES_VALUE}"]`);
    if (allOption) {
      allOption.textContent = dict.allSources;
    }
  }
}

// Полная лента (кэш ∪ data/news.json) и карта прочитанного — нужны,
// чтобы перерисовывать ленту при смене фильтра без повторной загрузки
let feedItems = [];
let feedReadMap = {};

function renderFeedWithFilter() {
  const source = getSourceFilterValue();
  const visibleItems = filterBySource(feedItems, source);

  if (source !== ALL_SOURCES_VALUE && visibleItems.length === 0) {
    // Источник выбран, но новостей в нём нет — честное пустое состояние
    showEmptySourceStatus();
    return;
  }

  if (visibleItems.length === 0) {
    // Лента пуста целиком — то же состояние, что и при начальной загрузке
    showEmptyFeedStatus();
    return;
  }

  renderFeed(visibleItems, feedReadMap);
}

async function initNewsFeed() {
  const now = Date.now();
  const { cachedItems, readMap, lastUpdated } = getLocalCacheState(now);

  let renderedFromCache = false;

  feedReadMap = readMap;

  const sourceSelect = document.getElementById("source-filter");
  if (sourceSelect) {
    sourceSelect.addEventListener("change", renderFeedWithFilter);
  }

  // Мгновенно показываем закэшированные непрочитанные новости
  if (cachedItems.length > 0) {
    feedItems = cachedItems;
    populateSourceFilter(collectSources(feedItems));
    renderFeedWithFilter();
    updateFooterTimestamp(lastUpdated);
    renderedFromCache = true;
  }

  // Запрашиваем свежие новости из data/news.json и объединяем с локальным кэшем
  try {
    const { updatedItems, lastUpdated: newTimestamp, sources: remoteSources } = await fetchAndSyncNews(
      cachedItems,
      readMap,
      now
    );

    if (updatedItems.length > 0) {
      feedItems = updatedItems;
    } else if (!renderedFromCache) {
      // Пустой JSON — честный empty-state, а не «все новости прочитаны»
      showEmptyFeedStatus();
    }

    // Список источников перестраивается из данных (поле sources news.json + item):
    // после почасового обновления фильтр не ломается, выбор сохраняется,
    // если источник ещё существует, иначе сбрасывается на «все источники»
    populateSourceFilter(collectSources(feedItems, remoteSources));

    if (updatedItems.length > 0) {
      renderFeedWithFilter();
      updateFooterTimestamp(newTimestamp);
    }
    return;
  } catch (err) {
    console.warn("Источник ленты недоступен, используется локальный кэш:", err);
  }

  if (!renderedFromCache) {
    showEmptyFeedStatus();
  }
}
