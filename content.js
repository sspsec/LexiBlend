(() => {
  const SKIP_TAGS = new Set([
    "SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT",
    "CODE", "PRE", "KBD", "SAMP", "SVG", "CANVAS", "VIDEO", "AUDIO",
    "FIGCAPTION", "BUTTON", "NAV", "TITLE"
  ]);

  const DEFAULT_SETTINGS = {
    enabled: true,
    density: 0.15,
    vocabLevel: "cet46",
    mastered: [],
    notebook: [],
    customWords: [],
    disabledHosts: []
  };

  let state = { ...DEFAULT_SETTINGS };
  let tooltipEl = null;
  let activeSpan = null;
  let hideTimer = null;
  let vocabCache = null;
  const usedWordsOnPage = new Set();

  function isContextValid() {
    try {
      return (
        typeof chrome !== "undefined" &&
        Boolean(chrome.runtime && chrome.runtime.id && chrome.storage && chrome.storage.local)
      );
    } catch {
      return false;
    }
  }

  function safeStorageGet(keys, cb) {
    if (!isContextValid()) return false;
    try {
      chrome.storage.local.get(keys, cb);
      return true;
    } catch {
      return false;
    }
  }

  function safeStorageSet(obj, cb) {
    if (!isContextValid()) return false;
    try {
      chrome.storage.local.set(obj, cb);
      return true;
    } catch {
      return false;
    }
  }

  function buildVocabMap() {
    if (vocabCache) return vocabCache;
    const masteredSet = new Set((state.mastered || []).map(w => w.toLowerCase()));
    const level = state.vocabLevel || "cet46";
    const sources = [];
    if (level === "ielts" || level === "all") {
      sources.push(window.CONTEXT_VOCAB_IELTS || []);
    }
    if (level === "cet6" || level === "cet46" || level === "all") {
      sources.push(window.CONTEXT_VOCAB_CET6 || []);
    }
    if (level === "cet4" || level === "cet46" || level === "all") {
      sources.push(window.CONTEXT_VOCAB_CET4 || []);
    }
    sources.push(window.CONTEXT_VOCAB_DICT || []);
    sources.push(state.customWords || []);

    const map = new Map();
    let maxLen = 4;
    for (const list of sources) {
      for (const [zh, en, phonetic] of list) {
        if (!zh || !en) continue;
        if (masteredSet.has(en.toLowerCase())) continue;
        map.set(zh, { zh, en, phonetic: phonetic || "" });
        if (zh.length > maxLen) maxLen = zh.length;
      }
    }
    vocabCache = { map, maxLen };
    return vocabCache;
  }

  function findMatchesFast(text, map, maxLen) {
    const matches = [];
    let i = 0;
    while (i < text.length) {
      const ch = text[i];
      if (ch < "\u4e00" || ch > "\u9fa5") {
        i++;
        continue;
      }
      let matched = null;
      const upper = Math.min(maxLen, text.length - i);
      for (let len = upper; len >= 2; len--) {
        const sub = text.slice(i, i + len);
        const entry = map.get(sub);
        if (entry) {
          matched = { zh: sub, index: i, entry };
          break;
        }
      }
      if (matched) {
        matches.push(matched);
        i += matched.zh.length;
      } else {
        i++;
      }
    }
    return matches;
  }

  function hasChinese(str) {
    return /[\u4e00-\u9fa5]/.test(str);
  }

  function isSkippedNode(node) {
    let cur = node.parentElement;
    while (cur) {
      const tag = cur.tagName ? cur.tagName.toUpperCase() : "";
      if (SKIP_TAGS.has(tag)) return true;
      if (cur.isContentEditable) return true;
      if (cur.getAttribute && (cur.getAttribute("role") === "img" || cur.getAttribute("aria-hidden") === "true")) return true;
      if (cur.classList && (cur.classList.contains("cv-word") || cur.id === "cv-tooltip")) return true;
      cur = cur.parentElement;
    }
    return false;
  }

  function speakFallbackTTS(word) {
    if (!("speechSynthesis" in window) || !word) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(word);
    utter.lang = "en-US";
    utter.rate = 0.92;
    const voices = window.speechSynthesis.getVoices() || [];
    const preferred =
      voices.find(v => /Google US English/i.test(v.name)) ||
      voices.find(v => /Samantha|Ava|Allison|Daniel|Karen/i.test(v.name)) ||
      voices.find(v => /^en[-_](US|GB)/i.test(v.lang) && !/compact/i.test(v.name));
    if (preferred) utter.voice = preferred;
    window.speechSynthesis.speak(utter);
  }

  function speakWord(word) {
    if (!word) return;
    try {
      const audio = new Audio(`https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(word)}&type=2`);
      audio.play().catch(() => speakFallbackTTS(word));
    } catch {
      speakFallbackTTS(word);
    }
  }

  function createTooltip() {
    if (tooltipEl) return tooltipEl;
    tooltipEl = document.createElement("div");
    tooltipEl.id = "cv-tooltip";
    tooltipEl.innerHTML = `
      <div class="cv-tt-head">
        <div class="cv-tt-left">
          <span class="cv-tt-en"></span>
          <span class="cv-tt-pos"></span>
        </div>
        <button class="cv-btn-speak" title="发音">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>
        </button>
      </div>
      <div class="cv-tt-zh"></div>
      <div class="cv-tt-divider"></div>
      <div class="cv-tt-actions">
        <button class="cv-btn-master">✓ 已掌握</button>
        <button class="cv-btn-save">+ 生词本</button>
      </div>
    `;
    document.body.appendChild(tooltipEl);

    tooltipEl.addEventListener("mouseenter", () => {
      if (hideTimer) clearTimeout(hideTimer);
    });
    tooltipEl.addEventListener("mouseleave", scheduleHideTooltip);

    tooltipEl.querySelector(".cv-btn-speak").addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const en = tooltipEl.dataset.en || activeSpan?.dataset.en;
      if (en) speakWord(en);
    });

    tooltipEl.querySelector(".cv-btn-master").addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const en = tooltipEl.dataset.en || activeSpan?.dataset.en;
      const zh = tooltipEl.dataset.zh || activeSpan?.dataset.zh;
      if (!en) return;
      const ok = safeStorageGet({ mastered: [], notebook: [] }, (res) => {
        const list = Array.isArray(res.mastered) ? res.mastered : [];
        if (!list.some((w) => w.toLowerCase() === en.toLowerCase())) {
          list.push(en);
        }
        const nb = Array.isArray(res.notebook) ? res.notebook : [];
        const nextNb = nb.filter((item) => (item.en || "").toLowerCase() !== en.toLowerCase());
        state.mastered = list;
        state.notebook = nextNb;
        vocabCache = null;
        safeStorageSet({ mastered: list, notebook: nextNb });
      });
      if (!ok) {
        tooltipEl.querySelector(".cv-btn-master").textContent = "请刷新网页";
        return;
      }
      document.querySelectorAll(`.cv-word[data-en="${CSS.escape(en)}"]`).forEach((el) => {
        el.replaceWith(document.createTextNode(zh || en));
      });
      hideTooltip();
    });

    tooltipEl.querySelector(".cv-btn-save").addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const en = tooltipEl.dataset.en || activeSpan?.dataset.en;
      const zh = tooltipEl.dataset.zh || activeSpan?.dataset.zh || "";
      const phonetic = tooltipEl.dataset.phonetic || activeSpan?.dataset.phonetic || "";
      if (!en) return;

      const btn = tooltipEl.querySelector(".cv-btn-save");
      const ok = safeStorageGet({ notebook: [] }, (res) => {
        const list = Array.isArray(res.notebook) ? res.notebook : [];
        if (!list.some((item) => (item.en || "").toLowerCase() === en.toLowerCase())) {
          list.push({ en, zh, phonetic });
          state.notebook = list;
          safeStorageSet({ notebook: list }, () => {
            btn.textContent = "已加入 ✓";
          });
        } else {
          state.notebook = list;
          btn.textContent = "已在生词本 ✓";
        }
      });
      if (!ok) {
        btn.textContent = "请刷新网页";
      }
    });

    return tooltipEl;
  }

  function isDarkBackground() {
    if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      return true;
    }
    for (const el of [document.body, document.documentElement]) {
      if (!el) continue;
      const bg = getComputedStyle(el).backgroundColor;
      const m = bg && bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (m) {
        const alpha = m[4] === undefined ? 1 : parseFloat(m[4]);
        if (alpha > 0.2) {
          const lum = 0.299 * +m[1] + 0.587 * +m[2] + 0.114 * +m[3];
          return lum < 128;
        }
      }
    }
    return false;
  }

  function showTooltip(span) {
    if (hideTimer) clearTimeout(hideTimer);
    activeSpan = span;
    const tip = createTooltip();
    const dark = isDarkBackground();
    tip.classList.toggle("cv-dark", dark);
    document.documentElement.classList.toggle("cv-dark", dark);
    const en = span.dataset.en || "";
    const zh = span.dataset.zh || "";
    const phonetic = span.dataset.phonetic || "";
    tip.dataset.en = en;
    tip.dataset.zh = zh;
    tip.dataset.phonetic = phonetic;

    tip.querySelector(".cv-tt-en").textContent = en;
    tip.querySelector(".cv-tt-pos").textContent = phonetic;
    tip.querySelector(".cv-tt-zh").textContent = zh;

    const saveBtn = tip.querySelector(".cv-btn-save");
    const saved = (state.notebook || []).some((item) => (item.en || "").toLowerCase() === en.toLowerCase());
    saveBtn.textContent = saved ? "已在生词本 ✓" : "+ 生词本";

    const rect = span.getBoundingClientRect();
    tip.style.display = "block";
    const tipRect = tip.getBoundingClientRect();
    let left = rect.left;
    let top = rect.bottom + 3;
    if (left + tipRect.width > window.innerWidth - 12) {
      left = window.innerWidth - tipRect.width - 12;
    }
    if (top + tipRect.height > window.innerHeight - 12) {
      top = rect.top - tipRect.height - 3;
    }
    tip.style.left = `${Math.max(8, left)}px`;
    tip.style.top = `${Math.max(8, top)}px`;
  }

  function scheduleHideTooltip() {
    hideTimer = setTimeout(hideTooltip, 300);
  }

  function hideTooltip() {
    if (tooltipEl) tooltipEl.style.display = "none";
    activeSpan = null;
  }

  function processRoot(rootEl) {
    if (!rootEl || !state.enabled) return;
    if ((state.disabledHosts || []).includes(location.hostname)) return;

    const { map, maxLen } = buildVocabMap();
    if (map.size === 0) return;

    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    let n;
    while ((n = walker.nextNode())) {
      if (n.nodeValue && n.nodeValue.trim().length >= 4 && hasChinese(n.nodeValue) && !isSkippedNode(n)) {
        textNodes.push(n);
      }
    }

    for (const textNode of textNodes) {
      const text = textNode.nodeValue;
      const matches = findMatchesFast(text, map, maxLen);
      if (matches.length === 0) continue;

      const maxReplacements = Math.max(1, Math.floor((text.length / 18) * (state.density / 0.15)));
      const frag = document.createDocumentFragment();
      let lastIdx = 0;
      let replacedCount = 0;

      for (const m of matches) {
        const zh = m.zh;
        const idx = m.index;
        const entry = m.entry;

        if (replacedCount >= maxReplacements) break;
        if (usedWordsOnPage.has(entry.en) && Math.random() > 0.25) continue;
        if (Math.random() > Math.min(0.9, state.density * 3.5)) continue;

        if (idx > lastIdx) {
          frag.appendChild(document.createTextNode(text.slice(lastIdx, idx)));
        }

        const span = document.createElement("span");
        span.className = "cv-word";
        span.textContent = entry.en;
        span.dataset.en = entry.en;
        span.dataset.zh = entry.zh;
        span.dataset.phonetic = entry.phonetic;
        span.dataset.mode = "en";

        span.addEventListener("mouseenter", () => showTooltip(span));
        span.addEventListener("mouseleave", scheduleHideTooltip);
        span.addEventListener("click", (e) => {
          e.stopPropagation();
          if (span.dataset.mode === "en") {
            span.textContent = span.dataset.zh;
            span.dataset.mode = "zh";
            span.classList.add("cv-revealed");
          } else {
            span.textContent = span.dataset.en;
            span.dataset.mode = "en";
            span.classList.remove("cv-revealed");
          }
        });

        frag.appendChild(span);
        usedWordsOnPage.add(entry.en);
        lastIdx = idx + zh.length;
        replacedCount++;
      }

      if (replacedCount > 0 && textNode.parentNode) {
        if (lastIdx < text.length) {
          frag.appendChild(document.createTextNode(text.slice(lastIdx)));
        }
        textNode.parentNode.replaceChild(frag, textNode);
      }
    }
  }

  function observeDynamicContent() {
    let pendingRoots = new Set();
    let timer = null;
    const observer = new MutationObserver((mutations) => {
      for (const mut of mutations) {
        for (const node of mut.addedNodes) {
          if (node.nodeType === Node.ELEMENT_NODE && node.id !== "cv-tooltip" && !node.classList?.contains("cv-word")) {
            pendingRoots.add(node);
          }
        }
      }
      if (pendingRoots.size > 0) {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          const roots = Array.from(pendingRoots);
          pendingRoots.clear();
          for (const r of roots) {
            if (document.body.contains(r)) processRoot(r);
          }
        }, 400);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes.notebook) state.notebook = changes.notebook.newValue || [];
    if (changes.mastered) {
      state.mastered = changes.mastered.newValue || [];
      vocabCache = null;
    }
  });

  chrome.storage.local.get(DEFAULT_SETTINGS, (res) => {
    state = { ...DEFAULT_SETTINGS, ...res };
    if (isDarkBackground()) document.documentElement.classList.add("cv-dark");
    processRoot(document.body);
    observeDynamicContent();
  });
})();
