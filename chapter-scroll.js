const rulesChapter = document.querySelector("#tournament-rules");
const ruleSections = Array.from(rulesChapter.querySelectorAll(".rule"));
const chapters = [...document.querySelectorAll("main > section:not(#tournament-rules)"), ...ruleSections];
const dwellTime = 1000;
const transitionDuration = 650;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const compactNavigation = window.matchMedia("(max-width: 1179px), (max-height: 464px)");
const chapterMenu = document.querySelector(".chapter-menu");
const chapterMenuToggle = chapterMenu.querySelector(".chapter-menu-toggle");
const chapterLinks = Array.from(chapterMenu.querySelectorAll(".chapter-nav-link"));
const rulesIndex = document.querySelector(".rules-index");
const ruleMenu = rulesIndex.querySelector("ul");
const ruleLinks = new Map(Array.from(ruleMenu.querySelectorAll("a"), (link) => [link.hash.slice(1), link]));
let currentRuleLink = null;
let activeChapter = -1;
let readyAt = performance.now() + dwellTime;
let transitionFrame = null;
let departingRule = null;
let advanceAfterOpening = false;
let chapterLinkFocus = null;

function chapterTop(chapter) {
  return Math.round(chapter.getBoundingClientRect().top + window.scrollY);
}

function activateChapter(index) {
  if (index === activeChapter) return;
  const previous = chapters[activeChapter];
  const current = chapters[index];
  if (previous?.matches(".rule")) {
    previous.classList.remove("rule-active");
    previous.inert = true;
  }
  if (current.matches(".rule")) {
    current.classList.add("rule-active");
    current.inert = false;
  } else {
    current.querySelector(".rewards-inner, .rules-intro-content")?.classList.add("chapter-enter");
  }
  activeChapter = index;
  readyAt = performance.now() + dwellTime;
  updateChapterNavigation();
  updateCurrentRule();
}

function updateChapterNavigation() {
  const current = chapters[activeChapter];
  const group = current.matches(".rule") ? rulesChapter : current;
  const currentLink = chapterLinks.find((link) => link.hash === `#${group.id}`);
  const changedGroup = !currentLink.hasAttribute("aria-current");
  for (const link of chapterLinks) {
    if (link === currentLink) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
  if (changedGroup) rulesIndex.open = group === rulesChapter;
}

function chapterAtPosition(position) {
  return Math.max(0, chapters.findLastIndex((chapter) => chapterTop(chapter) <= position));
}

function chapterForAnchor(anchor) {
  const chapter = anchor?.closest(".rule, main > section");
  return chapter === rulesChapter ? ruleSections[0] : chapter;
}

function syncPosition(alignAnchor = false) {
  cancelTransition();
  advanceAfterOpening = false;
  chapterLinkFocus = null;
  const anchor = document.getElementById(window.location.hash.slice(1));
  const linkedChapter = chapterForAnchor(anchor);
  activateChapter(linkedChapter ? chapters.indexOf(linkedChapter) : chapterAtPosition(window.scrollY));
  if (alignAnchor && linkedChapter) window.scrollTo({ top: chapterTop(linkedChapter), behavior: "instant" });
}

function holdBoundary(nextTop, currentTop) {
  return Math.max(currentTop, nextTop - window.innerHeight);
}

function cancelTransition() {
  if (transitionFrame !== null) window.cancelAnimationFrame(transitionFrame);
  transitionFrame = null;
  departingRule?.classList.remove("rule-leaving");
  departingRule = null;
}

function requestAdvance(start) {
  if (chapters[activeChapter].hasAttribute("data-opening")) {
    advanceAfterOpening = true;
    const top = chapterTop(chapters[activeChapter]);
    if (window.scrollY !== top) window.scrollTo({ top, behavior: "instant" });
    return;
  }

  moveToChapter(activeChapter + 1, start);
}

chapters[0].addEventListener("hero-opening-complete", () => {
  const shouldAdvance = advanceAfterOpening && activeChapter === 0 && transitionFrame === null;
  advanceAfterOpening = false;
  if (shouldAdvance) moveToChapter(1, window.scrollY);
});

function moveToChapter(index, start, { fromEnd = false } = {}) {
  const destination = chapters[index];
  const destinationTop = () => {
    const start = chapterTop(destination);
    return fromEnd ? holdBoundary(chapterTop(chapters[index + 1]), start) : start;
  };
  const finish = () => {
    cancelTransition();
    activateChapter(index);
    window.scrollTo({ top: destinationTop(), behavior: "instant" });
    const focusDestination = chapterLinkFocus === destination;
    chapterLinkFocus = null;
    if (focusDestination) destination.focus({ preventScroll: true });
  };

  if (reducedMotion.matches) {
    finish();
    return;
  }

  const current = chapters[activeChapter];
  const withinRules = current.matches(".rule") && destination.matches(".rule");
  const skipsRulePages = withinRules && Math.abs(index - activeChapter) > 1;
  const duration = skipsRulePages ? 230 : withinRules ? 420 : transitionDuration;
  if (withinRules && current !== destination) {
    departingRule = current;
    departingRule.classList.add("rule-leaving");
  }
  const startedAt = performance.now();
  function step(now) {
    const progress = Math.min(1, (now - startedAt) / duration);
    if (progress >= 1) {
      finish();
      return;
    }
    if (!skipsRulePages) {
      const eased = progress * progress * (3 - 2 * progress);
      const top = start + (destinationTop() - start) * eased;
      window.scrollTo({ top, behavior: "instant" });
    }
    transitionFrame = window.requestAnimationFrame(step);
  }

  transitionFrame = window.requestAnimationFrame(step);
}

window.addEventListener("wheel", (event) => {
  if (event.ctrlKey || event.target.closest?.(".rules-index ul") ||
      (compactNavigation.matches && event.target.closest?.(".chapter-nav-list"))) return;
  if (transitionFrame !== null) {
    event.preventDefault();
    return;
  }
  const currentTop = chapterTop(chapters[activeChapter]);
  if (event.deltaY < 0 && activeChapter > 0 && window.scrollY <= currentTop) {
    event.preventDefault();
    if (chapters[activeChapter].matches(".rule") && performance.now() < readyAt) return;
    moveToChapter(activeChapter - 1, window.scrollY, { fromEnd: true });
    return;
  }

  const nextChapter = chapters[activeChapter + 1];
  if (!nextChapter || event.deltaY <= 0) return;
  const limit = holdBoundary(chapterTop(nextChapter), currentTop);
  if (window.scrollY < limit) return;
  event.preventDefault();
  if (performance.now() >= readyAt) requestAdvance(window.scrollY);
}, { passive: false });

window.addEventListener("scroll", () => {
  if (transitionFrame !== null) return;
  const position = Math.max(0, window.scrollY);
  const currentTop = chapterTop(chapters[activeChapter]);
  if (position < currentTop) {
    const inRules = chapters[activeChapter].matches(".rule");
    if (inRules && performance.now() < readyAt) {
      window.scrollTo({ top: currentTop, behavior: "instant" });
      return;
    }
    const previousIndex = activeChapter - 1;
    const previous = chapters[previousIndex];
    if (previous && (inRules || position > chapterTop(previous))) {
      moveToChapter(previousIndex, Math.max(position, currentTop - 32), { fromEnd: true });
    } else {
      activateChapter(chapterAtPosition(position));
    }
    return;
  }

  const nextChapter = chapters[activeChapter + 1];
  if (!nextChapter) return;
  const limit = holdBoundary(chapterTop(nextChapter), currentTop);
  if (position <= limit) return;

  if (performance.now() < readyAt) {
    window.scrollTo({ top: limit, behavior: "instant" });
    return;
  }

  // Keep a fast swipe or Page Down from skipping the incoming chapter.
  requestAdvance(Math.min(position, limit + 32));
}, { passive: true });

window.addEventListener("pageshow", (event) => {
  if (event.persisted) syncPosition();
});
window.addEventListener("hashchange", () => syncPosition(true));

document.addEventListener("focusin", (event) => {
  const focusedChapter = chapterForAnchor(event.target);
  if (!focusedChapter || focusedChapter.inert || focusedChapter === chapters[activeChapter]) return;
  cancelTransition();
  activateChapter(chapters.indexOf(focusedChapter));
});

document.addEventListener("click", (event) => {
  if (compactNavigation.matches && !chapterMenu.contains(event.target)) chapterMenu.open = false;

  const link = event.target.closest(".chapter-arrow, .chapter-menu a[href^='#']");
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;

  const topic = document.getElementById(link.hash.slice(1));
  if (!topic) return;
  event.preventDefault();
  if (compactNavigation.matches && chapterMenu.contains(link)) chapterMenu.open = false;
  if (window.location.hash !== link.hash) window.history.pushState(null, "", link.hash);
  const destinationChapter = chapterForAnchor(topic);
  const chapterIndex = chapters.indexOf(destinationChapter);
  cancelTransition();
  advanceAfterOpening = false;
  chapterLinkFocus = destinationChapter;
  if (activeChapter === 0 && chapterIndex === 1) requestAdvance(window.scrollY);
  else moveToChapter(chapterIndex, window.scrollY);
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !compactNavigation.matches || !chapterMenu.open) return;
  chapterMenu.open = false;
  if (chapterMenu.contains(event.target)) chapterMenuToggle.focus();
});

function updateCurrentRule() {
  const link = ruleLinks.get(chapters[activeChapter].id) ?? null;
  if (link === currentRuleLink) return;
  currentRuleLink?.removeAttribute("aria-current");
  link?.setAttribute("aria-current", "location");
  currentRuleLink = link;
  showCurrentRuleInMenu();
}

function showCurrentRuleInMenu() {
  if (!currentRuleLink || !rulesIndex.open || !chapterMenu.open) return;
  const { top, bottom } = currentRuleLink.getBoundingClientRect();
  const menu = ruleMenu.getBoundingClientRect();
  if (top < menu.top) ruleMenu.scrollTop += top - menu.top;
  if (bottom > menu.bottom) ruleMenu.scrollTop += bottom - menu.bottom;
}

function resetChapterMenu() {
  chapterMenu.open = !compactNavigation.matches;
}

compactNavigation.addEventListener("change", resetChapterMenu);
chapterMenu.addEventListener("toggle", showCurrentRuleInMenu);
rulesIndex.addEventListener("toggle", showCurrentRuleInMenu);
resetChapterMenu();

rulesChapter.classList.add("rules-paged");
for (const rule of ruleSections) rule.inert = true;
syncPosition(true);
