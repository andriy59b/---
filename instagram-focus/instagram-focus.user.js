// ==UserScript==
// @name         Instagram Focus
// @namespace    instagram-focus
// @version      1.0.0
// @description  Тільки підписки: без Reels, Explore і рекомендацій. Стрічка закінчується.
// @match        https://www.instagram.com/*
// @match        https://instagram.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  // ---------- Налаштування ----------
  const CONFIG = {
    // Завжди відкривати стрічку "Підписки" замість алгоритмічної.
    forceFollowingFeed: true,
    // Блокувати вкладку Reels (/reels/) і Explore (/explore/).
    blockReelsTab: true,
    blockExplore: true,
    // Блокувати окремі рілси за прямим посиланням (/reel/ID).
    // false — щоб можна було відкрити рілс, який вам надіслали в Direct.
    blockSingleReels: false,
    // Ховати блоки "Suggested for you" / рекомендовані дописи.
    hideSuggestions: true,
  };

  // Тексти, за якими шукаємо рекомендації (Instagram міняє формулювання — додавайте свої).
  const SUGGESTION_PATTERNS = [
    /^suggested for you$/i,
    /^suggested posts?$/i,
    /^suggested reels?$/i,
    /^suggestions for you$/i,
    /^рекомендації для вас$/i,
    /^рекомендовано для вас$/i,
    /^рекомендовані дописи$/i,
    /^рекомендовані reels$/i,
    /^рекомендации для вас$/i,
  ];

  const FOLLOWING_URL = '/?variant=following';

  // ---------- Перенаправлення ----------
  function targetFor(loc) {
    const path = loc.pathname;
    if (CONFIG.blockReelsTab && /^\/reels(\/|$)/.test(path)) return FOLLOWING_URL;
    if (CONFIG.blockExplore && /^\/explore(\/|$)/.test(path)) return FOLLOWING_URL;
    if (CONFIG.blockSingleReels && /^\/reels?\/[^/]+/.test(path)) return FOLLOWING_URL;
    if (CONFIG.forceFollowingFeed && path === '/') {
      const params = new URLSearchParams(loc.search);
      if (params.get('variant') !== 'following') return FOLLOWING_URL;
    }
    return null;
  }

  let lastHref = '';
  function checkUrl() {
    if (location.href === lastHref) return;
    lastHref = location.href;
    const target = targetFor(location);
    if (target) location.replace(target);
  }

  // Instagram — односторінковий застосунок: стежимо за зміною адреси без перезавантаження.
  for (const fn of ['pushState', 'replaceState']) {
    const orig = history[fn];
    history[fn] = function () {
      const res = orig.apply(this, arguments);
      checkUrl();
      return res;
    };
  }
  window.addEventListener('popstate', checkUrl);
  setInterval(checkUrl, 500);
  checkUrl();

  // ---------- Приховування елементів ----------
  const css = [];
  if (CONFIG.blockReelsTab) css.push('a[href="/reels/"]', 'a[href^="/reels/?"]');
  if (CONFIG.blockExplore) css.push('a[href="/explore/"]', 'a[href^="/explore/?"]');
  if (CONFIG.blockSingleReels) css.push('a[href^="/reel/"]', 'a[href^="/reels/"]');
  // Перемикач "Для вас / Підписки" більше не потрібен.
  if (CONFIG.forceFollowingFeed) css.push('a[href="/?variant=home"]');

  function injectCss() {
    const parent = document.head || document.documentElement;
    if (!css.length || !parent || document.getElementById('ig-focus-style')) return;
    const style = document.createElement('style');
    style.id = 'ig-focus-style';
    style.textContent = css.join(',\n') + ' { display: none !important; }';
    parent.appendChild(style);
  }

  function isSuggestionLabel(text) {
    const t = text.trim();
    return t.length > 0 && t.length < 40 && SUGGESTION_PATTERNS.some((re) => re.test(t));
  }

  // Знаходимо контейнер, який треба сховати: допис (article) або блок-карусель.
  function containerFor(el) {
    const article = el.closest('article');
    if (article) return article;
    // Блок рекомендацій поза article: піднімаємося, поки не знайдемо досить великий контейнер.
    let node = el;
    for (let i = 0; i < 8 && node.parentElement && node.parentElement !== document.body; i++) {
      node = node.parentElement;
      // Не чіпаємо контейнери, що містять звичайні дописи, навігацію чи всю сторінку.
      if (node.matches('main, nav') || node.querySelector('main, nav, article')) return null;
      if (node.querySelectorAll('a[href^="/"]').length >= 3) return node;
    }
    return null;
  }

  function hideSuggestions(root) {
    if (!CONFIG.hideSuggestions || !root.querySelectorAll) return;
    const candidates = root.querySelectorAll('span, h2, h3, h4, div[role="heading"]');
    for (const el of candidates) {
      if (el.dataset.igFocusChecked) continue;
      if (el.children.length > 1) continue;
      const text = el.textContent || '';
      if (!text.trim()) continue; // текст може з'явитися пізніше — перевіримо ще раз
      el.dataset.igFocusChecked = '1';
      if (!isSuggestionLabel(text)) continue;
      const box = containerFor(el);
      if (box && box !== document.body) {
        box.style.setProperty('display', 'none', 'important');
      }
    }
  }

  function start() {
    injectCss();
    hideSuggestions(document.body);
    new MutationObserver((mutations) => {
      for (const m of mutations) {
        // m.target — елемент, у якому щось змінилося (або текстовий вузол).
        const el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
        if (el) hideSuggestions(el.parentElement || el);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  injectCss();
  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start, { once: true });
})();
