// app.js — 羊毛情报局的 DOM 渲染与交互层，纯逻辑在 core.js。
// 无外部请求（仅同目录 deals.json / deals.sample.json）、无追踪、无第三方 CDN。

import {
  PITFALL_FIELDS,
  SECTIONS,
  computeStats,
  formatCountdown,
  isArchived,
  isExpiringSoon,
  listCategories,
  mergeDeals,
  pitfallText,
  queryDeals,
  validateDeal,
} from "./core.js";

// localStorage 键带版本号，方便将来迁移数据结构。
const STORAGE_KEYS = {
  deals: "yangmao-intel:v1:deals",
  marks: "yangmao-intel:v1:marks",
};

// 内置默认数据：与 deals.sample.json 内容相同。
// 直接用 file:// 打开时 fetch 受限，失败后用这份兜底。
const DEFAULT_DEALS = [
    {
      "autoRenew": "no",
      "benefit": "示例数据：新用户注册赠送云服务额度（虚构，仅演示）",
      "cardBinding": "no",
      "category": "云服务",
      "claimUrl": "https://example.com/claim/cloud-credit",
      "conditions": "示例条件：新用户注册并完成实名后领取，额度有效期以官方页为准。",
      "deadline": "2027-01-01T12:00:00+08:00",
      "grade": "S",
      "id": "sample-cloud-credit",
      "newUserOnly": "yes",
      "permanent": false,
      "product": "示例：某云厂商新用户额度",
      "realName": "yes",
      "region": "yes",
      "riskNote": "示例风险：额度可能限定产品范围，领取前请核对官方页；链接为占位，请替换为官方链接。",
      "sourceUrl": "https://example.com/source/cloud-credit",
      "verifiedAt": "2026-12-29T09:00:00+08:00"
    },
    {
      "autoRenew": "yes",
      "benefit": "示例数据：免费试用高级版一段时间（虚构，仅演示）",
      "cardBinding": "yes",
      "category": "AI 工具",
      "claimUrl": "https://example.com/claim/ai-trial",
      "conditions": "示例条件：开通试用需绑卡，试用期结束自动续费，可提前取消。",
      "deadline": "2027-03-31T23:59:59+08:00",
      "grade": "S",
      "id": "sample-ai-trial",
      "newUserOnly": "yes",
      "permanent": false,
      "product": "示例：某 AI 工具免费试用",
      "realName": "no",
      "region": "unknown",
      "riskNote": "示例风险：自动续费是主要坑，领取后建议立即在官方页关闭续费并截图留存。",
      "sourceUrl": "https://example.com/source/ai-trial",
      "verifiedAt": "2026-12-29T09:05:00+08:00"
    },
    {
      "autoRenew": "no",
      "benefit": "示例数据：符合条件者可领取长期授权（虚构，仅演示）",
      "cardBinding": "no",
      "category": "开发工具",
      "claimUrl": "https://example.com/claim/dev-tool-license",
      "conditions": "示例条件：提交身份证明审核通过后发放，领取后权益永久有效。",
      "deadline": "2027-06-30T23:59:59+08:00",
      "grade": "A",
      "id": "sample-dev-tool-license",
      "newUserOnly": "no",
      "permanent": true,
      "product": "示例：某开发工具教育授权",
      "realName": "yes",
      "region": "no",
      "riskNote": "示例风险：注意 permanent 指领取后权益永久，活动本身仍有截止日期，过期未领同样归档。",
      "sourceUrl": "https://example.com/source/dev-tool-license",
      "verifiedAt": "2026-12-28T15:00:00+08:00"
    },
    {
      "autoRenew": "no",
      "benefit": "示例数据：完成课程与测验后发放电子证书（虚构，仅演示）",
      "cardBinding": "no",
      "category": "学习",
      "claimUrl": "https://example.com/claim/course-certificate",
      "conditions": "示例条件：学完全部章节并通过测验，证书以本人姓名发放。",
      "deadline": "2027-09-15T23:59:59+08:00",
      "grade": "A",
      "id": "sample-course-certificate",
      "newUserOnly": "no",
      "permanent": true,
      "product": "示例：某在线课程免费证书",
      "realName": "no",
      "region": "no",
      "riskNote": "示例风险：确认证书是否完全免费、是否另收发证费，以官方页说明为准。",
      "sourceUrl": "https://example.com/source/course-certificate",
      "verifiedAt": "2026-12-28T15:10:00+08:00"
    },
    {
      "autoRenew": "unknown",
      "benefit": "示例数据：活动期内开通团队版享折扣（虚构，仅演示）",
      "cardBinding": "unknown",
      "category": "办公",
      "claimUrl": "https://example.com/claim/office-plan",
      "conditions": "示例条件：活动规则未完全核实，绑卡与续费情况待确认。",
      "deadline": "2027-12-31T23:59:59+08:00",
      "grade": "B",
      "id": "sample-office-plan",
      "newUserOnly": "no",
      "permanent": false,
      "product": "示例：某办公软件团队版活动",
      "realName": "unknown",
      "region": "yes",
      "riskNote": "示例风险：三项标注为未知，领取前务必逐项核对官方页，不要默认免费。",
      "sourceUrl": "https://example.com/source/office-plan",
      "verifiedAt": "2026-12-27T10:00:00+08:00"
    },
    {
      "autoRenew": "no",
      "benefit": "示例数据：完成任务扩容存储空间，扩容后长期有效（虚构，仅演示）",
      "cardBinding": "no",
      "category": "云存储",
      "claimUrl": "https://example.com/claim/storage-space",
      "conditions": "示例条件：官方未公布截止时间，做完任务即到账。",
      "deadline": null,
      "grade": "B",
      "id": "sample-storage-space",
      "newUserOnly": "no",
      "permanent": true,
      "product": "示例：某网盘扩容活动",
      "realName": "no",
      "region": "no",
      "riskNote": "示例风险：无截止日期不等于永久活动，官方可能随时下线，建议尽早领取。",
      "sourceUrl": "https://example.com/source/storage-space",
      "verifiedAt": "2026-12-27T10:05:00+08:00"
    },
    {
      "autoRenew": "no",
      "benefit": "示例数据：限时免费下载素材包（虚构，仅演示）",
      "cardBinding": "no",
      "category": "设计",
      "claimUrl": "https://example.com/claim/design-assets",
      "conditions": "示例条件：登录后下载，素材授权范围以官方页为准。",
      "deadline": "2027-05-20T23:59:59+08:00",
      "grade": "C",
      "id": "sample-design-assets",
      "newUserOnly": "unknown",
      "permanent": false,
      "product": "示例：某设计素材限免包",
      "realName": "no",
      "region": "unknown",
      "riskNote": "示例风险：注意素材商用授权边界，免费下载不等于可商用。",
      "sourceUrl": "https://example.com/source/design-assets",
      "verifiedAt": "2026-12-26T12:00:00+08:00"
    },
    {
      "autoRenew": "no",
      "benefit": "示例数据：截止日期已过，用于演示自动归档（虚构，仅演示）",
      "cardBinding": "no",
      "category": "娱乐",
      "claimUrl": "https://example.com/claim/expired-demo",
      "conditions": "示例条件：活动已结束，不可再领取。",
      "deadline": "2026-12-01T23:59:59+08:00",
      "grade": "C",
      "id": "sample-expired-demo",
      "newUserOnly": "yes",
      "permanent": true,
      "product": "示例：已过期活动（归档演示）",
      "realName": "no",
      "region": "no",
      "riskNote": "示例风险：即使 permanent 为 true，截止已过仍会归档——权益永久不等于活动不过期。",
      "sourceUrl": "https://example.com/source/expired-demo",
      "verifiedAt": "2026-12-01T09:00:00+08:00"
    }
  ];

const state = {
  deals: [],
  marks: { claimed: [], favorites: [] },
  section: "all",
  query: "",
  grade: "all",
  category: "all",
  sortBy: "grade",
  expanded: new Set(), // 展开详情的卡片 id，仅内存，刷新回折叠
};

const els = {
  stats: document.querySelector("#stats"),
  tabs: document.querySelector("#tabs"),
  search: document.querySelector("#search"),
  gradeFilter: document.querySelector("#grade-filter"),
  categoryFilter: document.querySelector("#category-filter"),
  sortBy: document.querySelector("#sort-by"),
  cards: document.querySelector("#cards"),
  empty: document.querySelector("#empty"),
  resultCount: document.querySelector("#result-count"),
  status: document.querySelector("#status"),
  toggleForm: document.querySelector("#toggle-form"),
  formSection: document.querySelector("#add-form-section"),
  form: document.querySelector("#add-form"),
  formError: document.querySelector("#form-error"),
  cancelForm: document.querySelector("#cancel-form"),
  importFile: document.querySelector("#import-file"),
  exportButton: document.querySelector("#export-button"),
  resetButton: document.querySelector("#reset-button"),
};

function storageGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // 隐私模式等场景下静默失败，页面功能不受影响。
  }
}

function storageRemove(key) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // 同上。
  }
}

function loadMarks() {
  try {
    const parsed = JSON.parse(storageGet(STORAGE_KEYS.marks) ?? "null");
    if (parsed && Array.isArray(parsed.claimed) && Array.isArray(parsed.favorites)) {
      return {
        claimed: parsed.claimed.filter((id) => typeof id === "string"),
        favorites: parsed.favorites.filter((id) => typeof id === "string"),
      };
    }
  } catch {
    // 损坏的本地数据直接忽略。
  }
  return { claimed: [], favorites: [] };
}

function saveMarks() {
  storageSet(STORAGE_KEYS.marks, JSON.stringify(state.marks));
}

function saveDeals() {
  storageSet(STORAGE_KEYS.deals, JSON.stringify(state.deals));
}

function validDeals(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((deal) => validateDeal(deal).valid);
}

async function fetchDealsFile(name) {
  const response = await fetch(name, { cache: "no-cache" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const deals = validDeals(await response.json());
  if (deals.length === 0) throw new Error(`${name} 为空`);
  return deals;
}

async function loadDeals() {
  let storedDeals = [];
  const stored = storageGet(STORAGE_KEYS.deals);
  if (stored) {
    try {
      // 示例条目不算本地数据，避免旧示例盖住仓库真实数据。
      storedDeals = validDeals(JSON.parse(stored)).filter(
        (deal) => !String(deal.id).startsWith("sample-"),
      );
    } catch {
      // 本地数据损坏时忽略，继续走仓库数据。
    }
  }
  // 优先仓库维护的 deals.json（每日更新），本地导入/新增的条目合并保留。
  for (const name of ["deals.json", "deals.sample.json"]) {
    try {
      const remote = await fetchDealsFile(name);
      return storedDeals.length > 0
        ? mergeDeals(remote, storedDeals).deals
        : remote;
    } catch {
      // 继续尝试下一个数据源。
    }
  }
  return storedDeals.length > 0 ? storedDeals : validDeals(DEFAULT_DEALS);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const dateFormatter = new Intl.DateTimeFormat("zh-Hans-CN", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatDate(value) {
  const time = Date.parse(value ?? "");
  return Number.isFinite(time) ? dateFormatter.format(time) : "未公布";
}

function setStatus(message) {
  els.status.textContent = message;
}

function renderStats(now) {
  const stats = computeStats(state.deals, state.marks, now);
  const items = [
    ["总数", stats.total],
    ["热门 S+A", stats.hot],
    ["临期 72 小时", stats.expiring],
    ["永久", stats.permanent],
    ["已领取", stats.claimed],
    ["收藏", stats.favorite],
    ["已归档", stats.archived],
  ];
  els.stats.innerHTML = items
    .map(
      ([label, value]) =>
        `<div class="stat"><dt>${escapeHtml(label)}</dt><dd>${value}</dd></div>`,
    )
    .join("");
  return stats;
}

function renderTabs(stats) {
  const counts = {
    all: stats.total,
    hot: stats.hot,
    expiring: stats.expiring,
    permanent: stats.permanent,
    claimed: stats.claimed,
    favorite: stats.favorite,
    archived: stats.archived,
  };
  els.tabs.innerHTML = SECTIONS.map(
    (section) => `
      <button type="button" class="tab" data-section="${section.key}"
        aria-pressed="${state.section === section.key}">
        ${escapeHtml(section.label)}
        <span class="tab-count">${counts[section.key] ?? 0}</span>
      </button>`,
  ).join("");
}

function renderCategoryOptions() {
  const current = state.category;
  const categories = listCategories(state.deals);
  els.categoryFilter.innerHTML =
    `<option value="all">全部分类</option>` +
    categories
      .map(
        (category) =>
          `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`,
      )
      .join("");
  els.categoryFilter.value = categories.includes(current) ? current : "all";
  state.category = els.categoryFilter.value;
}

function pitfallList(deal) {
  const items = PITFALL_FIELDS.map(({ key }) => {
    const value = deal[key];
    return `<li class="pitfall ${escapeHtml(value)}">${escapeHtml(pitfallText(key, value))}</li>`;
  }).join("");
  return `<ul class="pitfalls" aria-label="避坑标注">${items}</ul>`;
}

function cardHtml(deal, now, index) {
  const archived = isArchived(deal, now);
  const expiring = !archived && isExpiringSoon(deal, now);
  const claimed = state.marks.claimed.includes(deal.id);
  const favorite = state.marks.favorites.includes(deal.id);
  const badges = [
    `<span class="grade-badge grade-${escapeHtml(deal.grade)}" aria-label="${escapeHtml(deal.grade)} 级">${escapeHtml(deal.grade)}</span>`,
    `<span class="category">${escapeHtml(deal.category)}</span>`,
    deal.permanent ? `<span class="permanent-badge">权益永久</span>` : "",
    expiring ? `<span class="expiring-badge">临期</span>` : "",
    archived ? `<span class="archived-badge">已归档</span>` : "",
  ].join("");

  const expanded = state.expanded.has(deal.id);
  const detailsId = `card-details-${index}`;

  return `
    <article class="card${archived ? " archived" : ""}${expanded ? " expanded" : ""}">
      <div class="card-head">${badges}</div>
      <h3>${escapeHtml(deal.product)}</h3>
      <p class="benefit">${escapeHtml(deal.benefit)}</p>
      <button type="button" class="details-toggle" data-action="toggle-details"
        data-id="${escapeHtml(deal.id)}" aria-expanded="${expanded}"
        aria-controls="${detailsId}">
        <span class="details-toggle-label">${expanded ? "收起" : "展开详情"}</span>
        <span class="details-chevron" aria-hidden="true"></span>
      </button>
      <div class="card-details" id="${detailsId}">
        <div class="card-details-inner">
          <p class="conditions">条件：${escapeHtml(deal.conditions)}</p>
          <p class="risk">风险：${escapeHtml(deal.riskNote)}</p>
          ${pitfallList(deal)}
        </div>
      </div>
      <p class="card-meta">
        截止：${deal.deadline ? escapeHtml(formatDate(deal.deadline)) : "未公布"}
        （${escapeHtml(formatCountdown(deal.deadline, now))}）<br>
        核实：${escapeHtml(formatDate(deal.verifiedAt))}
      </p>
      <div class="card-links">
        <a href="${escapeHtml(deal.claimUrl)}" target="_blank" rel="noopener noreferrer">官方领取链接</a>
        <a href="${escapeHtml(deal.sourceUrl)}" target="_blank" rel="noopener noreferrer">来源</a>
      </div>
      <div class="card-actions">
        <button type="button" data-action="toggle-claimed" data-id="${escapeHtml(deal.id)}"
          aria-pressed="${claimed}">${claimed ? "✓ 已领取" : "标记已领取"}</button>
        <button type="button" data-action="toggle-favorite" data-id="${escapeHtml(deal.id)}"
          aria-pressed="${favorite}">${favorite ? "★ 已收藏" : "收藏"}</button>
      </div>
    </article>`;
}

function render() {
  const now = Date.now();
  const stats = renderStats(now);
  renderTabs(stats);
  renderCategoryOptions();

  const visible = queryDeals(state.deals, {
    section: state.section,
    query: state.query,
    grade: state.grade,
    category: state.category,
    sortBy: state.sortBy,
    marks: state.marks,
    now,
  });

  els.cards.innerHTML = visible.map((deal, index) => cardHtml(deal, now, index)).join("");
  els.empty.hidden = visible.length > 0;
  const sectionLabel = SECTIONS.find((item) => item.key === state.section)?.label ?? "全部";
  els.resultCount.textContent = `${sectionLabel}分区共 ${visible.length} 条`;
}

function toggleMark(listName, id) {
  const list = state.marks[listName];
  const index = list.indexOf(id);
  if (index >= 0) list.splice(index, 1);
  else list.push(id);
  saveMarks();
  render();
}

function setFormVisible(visible) {
  els.formSection.hidden = !visible;
  els.toggleForm.setAttribute("aria-expanded", String(visible));
  if (visible) {
    els.form.querySelector("#f-product")?.focus();
  }
}

function makeId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `local-${crypto.randomUUID()}`;
  }
  return `local-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

function handleAddSubmit(event) {
  event.preventDefault();
  const data = new FormData(els.form);
  const deadlineRaw = String(data.get("deadline") ?? "").trim();
  const deal = {
    id: makeId(),
    product: String(data.get("product") ?? "").trim(),
    benefit: String(data.get("benefit") ?? "").trim(),
    category: String(data.get("category") ?? "").trim(),
    grade: String(data.get("grade") ?? "A"),
    claimUrl: String(data.get("claimUrl") ?? "").trim(),
    sourceUrl: String(data.get("sourceUrl") ?? "").trim(),
    deadline: deadlineRaw ? new Date(deadlineRaw).toISOString() : null,
    permanent: data.get("permanent") === "on",
    cardBinding: String(data.get("cardBinding") ?? "unknown"),
    realName: String(data.get("realName") ?? "unknown"),
    autoRenew: String(data.get("autoRenew") ?? "unknown"),
    region: String(data.get("region") ?? "unknown"),
    newUserOnly: String(data.get("newUserOnly") ?? "unknown"),
    conditions: String(data.get("conditions") ?? "").trim(),
    riskNote: String(data.get("riskNote") ?? "").trim(),
    verifiedAt: new Date().toISOString(),
  };

  const { valid, errors } = validateDeal(deal);
  if (!valid) {
    els.formError.textContent = `保存失败：${errors.join("；")}`;
    return;
  }
  if (state.deals.some((item) => item.claimUrl.trim() === deal.claimUrl)) {
    els.formError.textContent = "保存失败：这个官方领取链接已经存在，未重复添加。";
    return;
  }

  state.deals = [...state.deals, deal];
  saveDeals();
  els.form.reset();
  els.formError.textContent = "";
  setFormVisible(false);
  state.section = "all";
  render();
  setStatus(`已新增「${deal.product}」，只保存在本地浏览器。`);
}

async function handleImport(event) {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;

  try {
    const parsed = JSON.parse(await file.text());
    const incomingRaw = Array.isArray(parsed) ? parsed : parsed?.deals;
    if (!Array.isArray(incomingRaw)) {
      throw new Error("文件里没有福利数组（应为数组，或含 deals 字段的对象）");
    }
    const incoming = validDeals(incomingRaw);
    const invalidCount = incomingRaw.length - incoming.length;
    const { deals, added, updated, skipped } = mergeDeals(state.deals, incoming);
    state.deals = deals;

    const importedMarks = Array.isArray(parsed) ? null : parsed?.marks;
    if (importedMarks) {
      for (const key of ["claimed", "favorites"]) {
        if (Array.isArray(importedMarks[key])) {
          state.marks[key] = [
            ...new Set([
              ...state.marks[key],
              ...importedMarks[key].filter((id) => typeof id === "string"),
            ]),
          ];
        }
      }
      saveMarks();
    }

    saveDeals();
    render();
    setStatus(
      `导入完成：新增 ${added} 条，更新 ${updated} 条，` +
        `因领取链接重复跳过 ${skipped} 条，字段无效跳过 ${invalidCount} 条。`,
    );
  } catch (error) {
    setStatus(`导入失败：${error instanceof Error ? error.message : "文件无法解析"}`);
  }
}

function handleExport() {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    deals: state.deals,
    marks: state.marks,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "yangmao-intel-export.json";
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  setStatus(`已导出 ${state.deals.length} 条福利及本地标记。`);
}

async function handleReset() {
  const confirmed = window.confirm(
    "恢复示例数据会清除本地新增/导入的福利和已领取/收藏标记，确定吗？",
  );
  if (!confirmed) return;
  storageRemove(STORAGE_KEYS.deals);
  storageRemove(STORAGE_KEYS.marks);
  state.marks = { claimed: [], favorites: [] };
  state.deals = await loadDeals();
  state.section = "all";
  render();
  setStatus("已恢复示例数据。");
}

function bindEvents() {
  els.tabs.addEventListener("click", (event) => {
    const button = event.target.closest("[data-section]");
    if (!button) return;
    state.section = button.dataset.section;
    state.expanded.clear();
    render();
  });

  els.search.addEventListener("input", (event) => {
    state.query = event.target.value;
    state.expanded.clear();
    render();
  });
  els.gradeFilter.addEventListener("change", (event) => {
    state.grade = event.target.value;
    state.expanded.clear();
    render();
  });
  els.categoryFilter.addEventListener("change", (event) => {
    state.category = event.target.value;
    state.expanded.clear();
    render();
  });
  els.sortBy.addEventListener("change", (event) => {
    state.sortBy = event.target.value;
    state.expanded.clear();
    render();
  });

  els.cards.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const { action, id } = button.dataset;
    if (action === "toggle-details") {
      // 只切换当前卡片 DOM，不重渲染，避免入场动画重播/错位
      const card = button.closest(".card");
      const expanded = !state.expanded.has(id);
      if (expanded) state.expanded.add(id);
      else state.expanded.delete(id);
      card?.classList.toggle("expanded", expanded);
      button.setAttribute("aria-expanded", String(expanded));
      const label = button.querySelector(".details-toggle-label");
      if (label) label.textContent = expanded ? "收起" : "展开详情";
    }
    if (action === "toggle-claimed") toggleMark("claimed", id);
    if (action === "toggle-favorite") toggleMark("favorites", id);
  });

  els.toggleForm.addEventListener("click", () => {
    setFormVisible(els.formSection.hidden);
  });
  els.cancelForm.addEventListener("click", () => setFormVisible(false));
  els.form.addEventListener("submit", handleAddSubmit);
  els.importFile.addEventListener("change", handleImport);
  els.exportButton.addEventListener("click", handleExport);
  els.resetButton.addEventListener("click", handleReset);
}

async function init() {
  state.marks = loadMarks();
  state.deals = await loadDeals();
  bindEvents();
  render();
}

init();
