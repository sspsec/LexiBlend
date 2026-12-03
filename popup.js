const DEFAULTS = {
  enabled: true,
  density: 0.15,
  vocabLevel: "cet46",
  mastered: [],
  notebook: [],
  customWords: [],
  disabledHosts: []
};

let currentHost = "";

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  setTimeout(() => { el.textContent = ""; }, 1800);
}

// Tab switching
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
  });
});

function renderNotebook(notebook) {
  const box = document.getElementById("notebook-list");
  document.getElementById("notebook-badge").textContent = notebook.length;
  if (!notebook.length) {
    box.innerHTML = '<div class="nb-empty">暂无生词，悬停网页中的英文词点击「+ 生词本」即可收藏</div>';
    return;
  }
  box.innerHTML = "";
  notebook.forEach((item, idx) => {
    const row = document.createElement("div");
    row.className = "nb-item";
    row.innerHTML = `<div><span class="nb-en"></span><span class="nb-zh"></span></div><button class="nb-del" title="移除">×</button>`;
    row.querySelector(".nb-en").textContent = item.en;
    row.querySelector(".nb-en").style.cursor = "pointer";
    row.querySelector(".nb-en").title = "点击发音";
    row.querySelector(".nb-en").addEventListener("click", () => {
      try {
        new Audio(`https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(item.en)}&type=2`).play();
      } catch {}
    });
    row.querySelector(".nb-zh").textContent = item.zh;
    row.querySelector(".nb-del").addEventListener("click", () => {
      notebook.splice(idx, 1);
      chrome.storage.local.set({ notebook }, () => renderNotebook(notebook));
    });
    box.appendChild(row);
  });
}

chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  try {
    currentHost = new URL(tabs[0].url).hostname;
  } catch {
    currentHost = "";
  }
  document.getElementById("host-name").textContent = currentHost || "未知";

  chrome.storage.local.get(DEFAULTS, (res) => {
    const enabledEl = document.getElementById("toggle-enabled");
    const levelEl = document.getElementById("vocab-level");
    const rangeEl = document.getElementById("density-range");
    const labelEl = document.getElementById("density-label");
    const hostBtn = document.getElementById("toggle-host");

    enabledEl.checked = res.enabled;
    levelEl.value = res.vocabLevel || "cet46";
    const pct = Math.round((res.density || 0.15) * 100);
    rangeEl.value = pct;
    labelEl.textContent = `${pct}%`;

    const masteredCount = (res.mastered || []).length;
    document.getElementById("mastered-count").textContent = masteredCount;
    document.getElementById("mastered-badge").textContent = masteredCount;
    document.getElementById("custom-count").textContent = (res.customWords || []).length;
    renderNotebook(res.notebook || []);

    const updateHostBtn = (list) => {
      const isDisabled = currentHost && list.includes(currentHost);
      hostBtn.textContent = isDisabled ? "恢复此站" : "暂停此站";
    };
    updateHostBtn(res.disabledHosts || []);

    enabledEl.addEventListener("change", () => {
      chrome.storage.local.set({ enabled: enabledEl.checked }, () => showToast("刷新页面生效"));
    });

    levelEl.addEventListener("change", () => {
      chrome.storage.local.set({ vocabLevel: levelEl.value }, () => showToast("已切换词库，刷新页面生效"));
    });

    rangeEl.addEventListener("input", () => {
      labelEl.textContent = `${rangeEl.value}%`;
    });
    rangeEl.addEventListener("change", () => {
      chrome.storage.local.set({ density: Number(rangeEl.value) / 100 }, () => showToast("已更新密度，刷新生效"));
    });

    hostBtn.addEventListener("click", () => {
      if (!currentHost) return;
      chrome.storage.local.get({ disabledHosts: [] }, (data) => {
        const list = data.disabledHosts;
        const idx = list.indexOf(currentHost);
        if (idx >= 0) list.splice(idx, 1);
        else list.push(currentHost);
        chrome.storage.local.set({ disabledHosts: list }, () => {
          updateHostBtn(list);
          showToast("刷新页面生效");
        });
      });
    });

    document.getElementById("add-word-btn").addEventListener("click", () => {
      const zh = document.getElementById("new-zh").value.trim();
      const en = document.getElementById("new-en").value.trim();
      if (!zh || !en) return;
      chrome.storage.local.get({ customWords: [] }, (data) => {
        const words = data.customWords;
        words.push([zh, en, "自定义"]);
        chrome.storage.local.set({ customWords: words }, () => {
          document.getElementById("new-zh").value = "";
          document.getElementById("new-en").value = "";
          document.getElementById("custom-count").textContent = words.length;
          showToast(`已添加：${zh} → ${en}`);
        });
      });
    });

    document.getElementById("export-notebook").addEventListener("click", () => {
      chrome.storage.local.get({ notebook: [] }, (data) => {
        if (!data.notebook.length) {
          showToast("生词本暂无内容");
          return;
        }
        const text = data.notebook.map(x => `${x.en}\t${x.zh}\t${x.phonetic || ""}`).join("\n");
        navigator.clipboard.writeText(text).then(() => showToast(`已复制 ${data.notebook.length} 个生词`));
      });
    });

    document.getElementById("download-notebook").addEventListener("click", () => {
      chrome.storage.local.get({ notebook: [] }, (data) => {
        if (!data.notebook.length) {
          showToast("生词本暂无内容");
          return;
        }
        const csvEscape = (v) => `"${String(v || "").replace(/"/g, '""')}"`;
        const lines = ["English,Chinese,Phonetic"];
        for (const x of data.notebook) {
          lines.push([csvEscape(x.en), csvEscape(x.zh), csvEscape(x.phonetic)].join(","));
        }
        const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `lexiblend-notebook-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast(`已导出 ${data.notebook.length} 个生词`);
      });
    });

    document.getElementById("clear-notebook").addEventListener("click", () => {
      chrome.storage.local.set({ notebook: [] }, () => {
        renderNotebook([]);
        showToast("已清空生词本");
      });
    });

    document.getElementById("reset-mastered").addEventListener("click", () => {
      chrome.storage.local.set({ mastered: [] }, () => {
        document.getElementById("mastered-count").textContent = "0";
        document.getElementById("mastered-badge").textContent = "0";
        showToast("已重置已掌握列表");
      });
    });
  });
});
