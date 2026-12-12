import { applyUserPreferences, initAsciiSineWaves, initTopPanel } from "./ui.js";
import {
  ALL_SOURCES_OPTION_VALUE,
  collectSources,
  fetchAndSyncNews,
  filterItemsBySource,
  getLocalCacheState,
  normalizeSelectedSource,
  t
} from "./data.js";
import {
  renderFeed,
  renderSourceFilter,
  showEmptyFeedStatus,
  showSourceEmptyStatus,
  updateFooterTimestamp
} from "./feed.js";

// Состояние ленты: полный список новостей, readMap, известные источники и выбор фильтра
let currentItems = [];
let currentReadMap = {};
let currentSources = [];
let selectedSource = ALL_SOURCES_OPTION_VALUE;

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
}

async function initNewsFeed() {
  const now = Date.now();
  const { cachedItems, readMap, lastUpdated } = getLocalCacheState(now);

  let renderedFromCache = false;

  // Мгновенно показываем закэшированные непрочитанные новости
  if (cachedItems.length > 0) {
    setCurrentFeed(cachedItems, readMap);
    renderCurrentFeed();
    updateFooterTimestamp(lastUpdated);
    renderedFromCache = true;
  }

  // Запрашиваем свежие новости из data/news.json и объединяем с локальным кэшем
  try {
    const { updatedItems, lastUpdated: newTimestamp, sources: remoteSources } =
      await fetchAndSyncNews(cachedItems, readMap, now);
    if (updatedItems.length > 0) {
      setCurrentFeed(updatedItems, readMap, remoteSources);
      renderCurrentFeed();
      updateFooterTimestamp(newTimestamp);
    } else if (!renderedFromCache) {
      // Пустой JSON — честный empty-state, а не «все новости прочитаны»
      showEmptyFeedStatus();
    }
    return;
  } catch (err) {
    console.warn("Источник ленты недоступен, используется локальный кэш:", err);
  }

  if (!renderedFromCache) {
    showEmptyFeedStatus();
  }
}

// Обновляет состояние ленты и список источников фильтра из свежих данных
function setCurrentFeed(items, readMap, knownSources = currentSources) {
  currentItems = Array.isArray(items) ? items : [];
  currentReadMap = readMap && typeof readMap === "object" ? readMap : {};
  currentSources = collectSources(currentItems, knownSources);

  // Источник, исчезнувший после почасового обновления, мягко откатывается на «Все источники»
  selectedSource = normalizeSelectedSource(selectedSource, currentSources);
  renderSourceFilter(currentSources, selectedSource, handleSourceChange);
}

// Рендер ленты с учётом выбранного источника
function renderCurrentFeed() {
  const sourceItems = filterItemsBySource(currentItems, selectedSource);

  if (selectedSource !== ALL_SOURCES_OPTION_VALUE && sourceItems.length === 0) {
    // Понятное пустое состояние для источника без новостей
    showSourceEmptyStatus(selectedSource);
    return;
  }

  renderFeed(sourceItems, currentReadMap);
}

function handleSourceChange(value) {
  selectedSource = normalizeSelectedSource(value, currentSources);
  renderCurrentFeed();
}
