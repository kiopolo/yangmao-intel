// app.js — 羊毛情报局的 DOM 渲染与交互层，纯逻辑在 core.js。
// 无外部请求（仅同目录 deals.json / deals.sample.json）、无追踪、无第三方 CDN。
// v5：压缩刊头、即将截止通栏、四分区、卡片固定顺序、详情面板、
// 「我的」收藏/已领取、数据管理与核验说明收进面板、手机筛选底部面板。

import {
  PITFALL_FIELDS,
  SECTIONS,
  computeStats,
  dealStatus,
  defaultSortForSection,
  formatCountdown,
  isArchived,
  keyConditions,
  latestVerifiedAt,
  listCategories,
  mergeDeals,
  queryDeals,
  soonestExpiring,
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

const MAIN_SECTIONS = SECTIONS.map((section) => section.key);
const SECTION_TITLES = {
  all: "全部福利",
  hot: "热门福利",
  expiring: "临期福利",
  longterm: "长期可领",
  favorite: "我的收藏",
  claimed: "已领取",
  archived: "历史归档",
};

const state = {
  deals: [],
  marks: { claimed: [], favorites: [] },
  section: "all",
  query: "",
  grade: "all",
  category: "all",
  sortBy: "grade",
  sortManual: false, // 用户手动改过排序后，切分区不再覆盖
  detailId: null,
};

const els = {
  updated: document.querySelector("#updated"),
  deadlineBar: document.querySelector("#deadline-bar"),
  tabs: document.querySelector("#tabs"),
  mineTabs: document.querySelector("#mine-tabs"),
  mineFavoriteCount: document.querySelector("#mine-favorite-count"),
  mineClaimedCount: document.querySelector("#mine-claimed-count"),
  search: document.querySelector("#search"),
  gradeFilter: document.querySelector("#grade-filter"),
  categoryFilter: document.querySelector("#category-filter"),
  sortBy: document.querySelector("#sort-by"),
  chips: document.querySelector("#chips"),
  listTitle: document.querySelector("#list-title"),
  cards: document.querySelector("#cards"),
  empty: document.querySelector("#empty"),
  resultCount: document.querySelector("#result-count"),
  status: document.querySelector("#status"),
  detailPanel: document.querySelector("#detail-panel"),
  detailBody: document.querySelector("#detail-body"),
  guidePanel: document.querySelector("#guide-panel"),
  dataPanel: document.querySelector("#data-panel"),
  filterPanel: document.querySelector("#filter-panel"),
  sheetCategory: document.querySelector("#sheet-category"),
  sheetGrade: document.querySelector("#sheet-grade"),
  filterApply: document.querySelector("#filter-apply"),
  toggleForm: document.querySelector("#toggle-form"),
  formSection: document.querySelector("#add-form-section"),
  form: document.querySelector("#add-form"),
  formError: document.querySelector("#form-error"),
  cancelForm: document.querySelector("#cancel-form"),
  importFile: document.querySelector("#import-file"),
  exportButton: document.querySelector("#export-button"),
  resetButton: document.querySelector("#reset-button"),
};

/* ---------- 本地存储 ---------- */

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

/* ---------- 格式化 ---------- */

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// 所有时间统一按北京时间展示并标注。
const beijingParts = new Intl.DateTimeFormat("zh-Hans-CN", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatBeijing(value) {
  const time = typeof value === "number" ? value : Date.parse(value ?? "");
  if (!Number.isFinite(time)) return "未公布";
  const parts = Object.fromEntries(
    beijingParts.formatToParts(time).map((part) => [part.type, part.value]),
  );
  const currentYear = beijingParts
    .formatToParts(Date.now())
    .find((part) => part.type === "year")?.value;
  const date =
    parts.year === currentYear
      ? `${parts.month}/${parts.day}`
      : `${parts.year}/${parts.month}/${parts.day}`;
  return `${date} ${parts.hour}:${parts.minute}`;
}

function domainOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function setStatus(message) {
  els.status.textContent = message;
}

/* ---------- 刊头与临期通栏 ---------- */

function renderUpdated() {
  const latest = latestVerifiedAt(state.deals);
  els.updated.textContent =
    latest === null
      ? "最近更新 — · 北京时间"
      : `最近更新 ${formatBeijing(latest)} · 北京时间`;
}

function renderDeadlineBar(now, stats) {
  const deal = soonestExpiring(state.deals, now);
  if (!deal) {
    els.deadlineBar.hidden = true;
    els.deadlineBar.innerHTML = "";
    return;
  }
  els.deadlineBar.hidden = false;
  els.deadlineBar.innerHTML = `
    <span class="deadline-label">即将截止</span>
    <p class="deadline-title">${escapeHtml(deal.product)}</p>
    <span class="deadline-remaining">${escapeHtml(formatCountdown(deal.deadline, now))}</span>
    ${stats.expiring > 1 ? `<button type="button" class="text-button deadline-all" data-action="view-expiring">查看全部临期</button>` : ""}
    <button type="button" class="text-button deadline-detail" data-action="open-detail" data-id="${escapeHtml(deal.id)}">查看详情 ›</button>`;
}

/* ---------- 分区 / 筛选 / 结果行 ---------- */

function renderTabs(stats) {
  const counts = {
    all: stats.total,
    hot: stats.hot,
    expiring: stats.expiring,
    longterm: stats.longterm,
  };
  const inMine = state.section === "favorite" || state.section === "claimed";
  els.tabs.hidden = inMine || state.section === "archived";
  els.tabs.innerHTML = SECTIONS.map(
    (section) => `
      <button type="button" class="tab" data-section="${section.key}"
        aria-pressed="${state.section === section.key}">
        ${escapeHtml(section.label)}<span class="tab-count">${counts[section.key] ?? 0}</span>
      </button>`,
  ).join("");
  els.mineTabs.hidden = !inMine;
  els.mineFavoriteCount.textContent = String(stats.favorite);
  els.mineClaimedCount.textContent = String(stats.claimed);
  els.mineTabs.querySelectorAll("[data-mine]").forEach((button) => {
    button.setAttribute(
      "aria-pressed",
      String(state.section === button.dataset.mine),
    );
  });
}

function categoryOptionsHtml() {
  return (
    `<option value="all">全部分类</option>` +
    listCategories(state.deals)
      .map(
        (category) =>
          `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`,
      )
      .join("")
  );
}

function renderFilterControls() {
  const categories = listCategories(state.deals);
  if (!categories.includes(state.category)) state.category = "all";
  const options = categoryOptionsHtml();
  els.categoryFilter.innerHTML = options;
  els.sheetCategory.innerHTML = options;
  els.categoryFilter.value = state.category;
  els.sheetCategory.value = state.category;
  els.gradeFilter.value = state.grade;
  els.sheetGrade.value = state.grade;
  els.sortBy.value = state.sortBy;
}

function renderChips() {
  const chips = [];
  if (!MAIN_SECTIONS.includes(state.section)) {
    chips.push(
      `<button type="button" class="back-chip" data-action="view-all">← 返回全部福利</button>`,
    );
  }
  if (state.query.trim() !== "") {
    chips.push(
      `<span class="chip">搜索「${escapeHtml(state.query.trim())}」<button type="button" data-action="clear-query" aria-label="清除搜索">×</button></span>`,
    );
  }
  if (state.category !== "all") {
    chips.push(
      `<span class="chip">分类：${escapeHtml(state.category)}<button type="button" data-action="clear-category" aria-label="清除分类筛选">×</button></span>`,
    );
  }
  if (state.grade !== "all") {
    chips.push(
      `<span class="chip">${escapeHtml(state.grade)} 级<button type="button" data-action="clear-grade" aria-label="清除等级筛选">×</button></span>`,
    );
  }
  els.chips.hidden = chips.length === 0;
  els.chips.innerHTML = chips.join("");
}

function visibleDeals(now) {
  return queryDeals(state.deals, {
    section: state.section,
    query: state.query,
    grade: state.grade,
    category: state.category,
    sortBy: state.sortBy,
    marks: state.marks,
    now,
  });
}

function hasActiveFilters() {
  return (
    state.query.trim() !== "" || state.category !== "all" || state.grade !== "all"
  );
}

function renderEmpty() {
  let message;
  let actions = "";
  if (hasActiveFilters()) {
    message = "没有找到符合当前条件的福利。试试去掉一个筛选条件。";
    actions = `
      <div class="empty-actions">
        <button type="button" class="primary" data-action="clear-filters">清除筛选</button>
        <button type="button" data-action="view-all">查看全部</button>
      </div>`;
  } else if (state.section === "expiring") {
    message = "未来 72 小时没有已确认截止的福利。";
    actions = `<div class="empty-actions"><button type="button" class="primary" data-action="view-all">查看全部</button></div>`;
  } else if (state.section === "favorite") {
    message = "还没有收藏。可以在福利卡右上角收藏想晚点看的项目。";
    actions = `<div class="empty-actions"><button type="button" class="primary" data-action="view-all">去看看福利</button></div>`;
  } else if (state.section === "claimed") {
    message = "还没有标记领取的福利。领到之后可以在卡片上标记，方便日后核对续费。";
    actions = `<div class="empty-actions"><button type="button" class="primary" data-action="view-all">去看看福利</button></div>`;
  } else if (state.section === "archived") {
    message = "暂无已归档福利。截止已过的条目会移到这里保留记录。";
    actions = `<div class="empty-actions"><button type="button" class="primary" data-action="view-all">查看全部</button></div>`;
  } else {
    message = "这个分区暂时没有福利。";
    actions = `<div class="empty-actions"><button type="button" class="primary" data-action="view-all">查看全部</button></div>`;
  }
  els.empty.innerHTML = `<p>${escapeHtml(message)}</p>${actions}`;
}

/* ---------- 卡片 ---------- */

function conditionsHtml(deal) {
  const { required, unknown } = keyConditions(deal);
  const parts = [];
  if (required.length > 0) {
    parts.push(
      `<span class="cond-required">${required.map(escapeHtml).join(" · ")}</span>`,
    );
  }
  if (unknown.length > 0) {
    parts.push(
      `<span class="cond-unknown">未确认：${unknown.map(escapeHtml).join("、")}</span>`,
    );
  }
  if (parts.length === 0) {
    parts.push(
      `<span class="cond-clear">已核：无需绑卡、实名，无自动续费</span>`,
    );
  }
  return `<p class="card-conditions">${parts.join("　")}</p>`;
}

function deadlineHtml(deal, now) {
  const status = dealStatus(deal, now);
  if (status === "archived") {
    return `<span class="card-deadline">已截止 ${escapeHtml(formatBeijing(deal.deadline))} · 北京时间</span>`;
  }
  if (status === "expiring") {
    return `<span class="card-deadline is-expiring">${escapeHtml(formatCountdown(deal.deadline, now))} · ${escapeHtml(formatBeijing(deal.deadline))} 截止（北京时间）</span>`;
  }
  if (deal.deadline) {
    const permanent = deal.permanent
      ? ` <span class="card-permanent">· 领取后权益永久</span>`
      : "";
    return `<span class="card-deadline">领取截止 ${escapeHtml(formatBeijing(deal.deadline))} · 北京时间</span>${permanent}`;
  }
  if (deal.permanent) {
    return `<span class="card-deadline">长期可领</span> <span class="card-permanent">· 领取后权益永久</span>`;
  }
  return `<span class="card-deadline">截止未公布</span>`;
}

function cardHtml(deal, now) {
  const archived = isArchived(deal, now);
  const claimed = state.marks.claimed.includes(deal.id);
  const favorite = state.marks.favorites.includes(deal.id);
  return `
    <article class="card${archived ? " archived" : ""}">
      <div class="card-top">
        <span class="grade-pill grade-${escapeHtml(deal.grade)}">${escapeHtml(deal.grade)} 级</span>
        <span class="card-category">${escapeHtml(deal.category)}</span>
        ${claimed ? `<span class="claimed-pill">已领取</span>` : ""}
        <button type="button" class="bookmark" data-action="toggle-favorite" data-id="${escapeHtml(deal.id)}"
          aria-pressed="${favorite}" aria-label="${favorite ? "取消收藏" : "收藏"}「${escapeHtml(deal.product)}」">${favorite ? "★" : "☆"}</button>
      </div>
      <h3>${escapeHtml(deal.product)}</h3>
      <p class="card-benefit">${escapeHtml(deal.benefit)}</p>
      ${conditionsHtml(deal)}
      <p class="card-meta">
        ${deadlineHtml(deal, now)}<br>
        最近核实 ${escapeHtml(formatBeijing(deal.verifiedAt))}
      </p>
      <div class="card-actions">
        <a class="btn-primary${archived ? " is-archived" : ""}" href="${escapeHtml(deal.claimUrl)}"
          target="_blank" rel="noopener noreferrer">${archived ? "查看官方页 ↗" : "前往官方页 ↗"}</a>
        <button type="button" class="btn-detail" data-action="open-detail" data-id="${escapeHtml(deal.id)}">条件与核实记录</button>
      </div>
      <div class="card-subactions">
        <button type="button" class="claim-toggle" data-action="toggle-claimed" data-id="${escapeHtml(deal.id)}"
          aria-pressed="${claimed}">${claimed ? "✓ 已领取 · 撤销" : "标记已领取"}</button>
        <span class="card-domain">${escapeHtml(domainOf(deal.claimUrl))}</span>
      </div>
    </article>`;
}

/* ---------- 详情面板 ---------- */

const STATUS_TEXT = {
  claimable: "可领取",
  expiring: "临期",
  "no-deadline": "截止未公布",
  archived: "已截止",
};

function conditionValueText(key, value) {
  if (value === "unknown") return "未确认";
  const yesText = {
    cardBinding: "需要",
    realName: "需要",
    autoRenew: "有",
    region: "有",
    newUserOnly: "是",
  };
  const noText = {
    cardBinding: "不需要",
    realName: "不需要",
    autoRenew: "无",
    region: "无",
    newUserOnly: "否",
  };
  return value === "yes" ? yesText[key] : noText[key];
}

function detailHtml(deal, now) {
  const status = dealStatus(deal, now);
  const archived = status === "archived";
  const claimed = state.marks.claimed.includes(deal.id);
  const favorite = state.marks.favorites.includes(deal.id);
  const statusText =
    status === "no-deadline" && deal.permanent
      ? "长期可领"
      : STATUS_TEXT[status];
  const deadlineText = deal.deadline
    ? `${formatBeijing(deal.deadline)} · 北京时间${status === "expiring" ? `（${formatCountdown(deal.deadline, now)}）` : ""}`
    : deal.permanent
      ? "长期可领（官方未公布截止）"
      : "截止未公布";
  const benefitValidity = deal.permanent
    ? "领取后权益永久"
    : "未公布，以官方页为准";
  const conditionItems = PITFALL_FIELDS.map(({ key, label }) => {
    const value = deal[key];
    const cls = value === "yes" ? " is-yes" : value === "unknown" ? " is-unknown" : "";
    return `<li><span>${escapeHtml(label)}</span><span class="condition-value${cls}">${escapeHtml(conditionValueText(key, value))}</span></li>`;
  }).join("");

  return `
    <div class="detail-top">
      <span class="grade-pill grade-${escapeHtml(deal.grade)}">${escapeHtml(deal.grade)} 级</span>
      <span class="card-category">${escapeHtml(deal.category)}</span>
      <span class="detail-status is-${status}">${escapeHtml(statusText)}</span>
      ${claimed ? `<span class="claimed-pill">已领取</span>` : ""}
    </div>
    <h2 id="detail-title">${escapeHtml(deal.product)}</h2>
    <p class="detail-benefit">${escapeHtml(deal.benefit)}</p>

    <div class="detail-cta">
      <a class="btn-primary${archived ? " is-archived" : ""}" href="${escapeHtml(deal.claimUrl)}"
        target="_blank" rel="noopener noreferrer">${archived ? "查看官方页（已截止）↗" : "前往官方页 ↗"}</a>
    </div>
    <div class="detail-personal">
      <button type="button" data-action="toggle-favorite" data-id="${escapeHtml(deal.id)}"
        aria-pressed="${favorite}">${favorite ? "★ 已收藏 · 撤销" : "☆ 收藏"}</button>
      <button type="button" data-action="toggle-claimed" data-id="${escapeHtml(deal.id)}"
        aria-pressed="${claimed}">${claimed ? "✓ 已领取 · 撤销" : "标记已领取"}</button>
    </div>

    <section class="detail-section">
      <h3>领取条件</h3>
      <ul class="condition-list">${conditionItems}</ul>
      <p class="detail-conditions-text">${escapeHtml(deal.conditions)}</p>
    </section>

    <section class="detail-section">
      <h3>领取路径</h3>
      <p>前往官方站 <strong>${escapeHtml(domainOf(deal.claimUrl))}</strong>，按官方页提示的入口领取。情报局不代领、不绑卡、不填个人信息。</p>
    </section>

    <section class="detail-section">
      <h3>时间</h3>
      <dl>
        <div class="detail-kv"><dt>领取截止</dt><dd>${escapeHtml(deadlineText)}</dd></div>
        <div class="detail-kv"><dt>权益有效期</dt><dd>${escapeHtml(benefitValidity)}</dd></div>
        <div class="detail-kv"><dt>最近核验</dt><dd>${escapeHtml(formatBeijing(deal.verifiedAt))} · 北京时间</dd></div>
      </dl>
    </section>

    <section class="detail-section detail-links">
      <h3>核验记录</h3>
      <p>官方规则：<a href="${escapeHtml(deal.claimUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(deal.claimUrl)}</a></p>
      <p>线索来源：<a href="${escapeHtml(deal.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(deal.sourceUrl)}</a></p>
      <p class="detail-risk">${escapeHtml(deal.riskNote)}</p>
    </section>`;
}

function renderDetail() {
  const deal = state.deals.find((item) => item.id === state.detailId);
  if (!deal) return;
  els.detailBody.innerHTML = detailHtml(deal, Date.now());
}

/* ---------- 面板开关与焦点管理 ---------- */

let lastTrigger = null;

function openPanel(panel, trigger) {
  lastTrigger = trigger ?? document.activeElement;
  if (!panel.open) panel.showModal();
  panel.querySelector("[data-close]")?.focus();
}

function closePanel(panel) {
  if (panel.open) panel.close();
}

document.querySelectorAll("dialog.panel").forEach((panel) => {
  panel.addEventListener("click", (event) => {
    // 点击 backdrop（dialog 本体区域外）关闭
    if (event.target === panel) closePanel(panel);
    const closeButton = event.target.closest("[data-close]");
    if (closeButton) closePanel(panel);
  });
  panel.addEventListener("close", () => {
    if (panel === els.detailPanel) state.detailId = null;
    if (lastTrigger && document.contains(lastTrigger)) lastTrigger.focus();
    lastTrigger = null;
  });
});

function openDetail(id, trigger) {
  state.detailId = id;
  renderDetail();
  els.detailBody.scrollTop = 0;
  openPanel(els.detailPanel, trigger);
}

/* ---------- 主渲染 ---------- */

function render() {
  const now = Date.now();
  const stats = computeStats(state.deals, state.marks, now);
  renderUpdated();
  renderDeadlineBar(now, stats);
  renderTabs(stats);
  renderFilterControls();
  renderChips();

  const visible = visibleDeals(now);
  els.listTitle.textContent = SECTION_TITLES[state.section] ?? "全部福利";
  els.resultCount.textContent = `找到 ${visible.length} 条`;
  els.cards.innerHTML = visible.map((deal) => cardHtml(deal, now)).join("");
  els.empty.hidden = visible.length > 0;
  if (visible.length === 0) renderEmpty();
  if (els.detailPanel.open) renderDetail();
  updateFilterApplyLabel(now);
}

function updateFilterApplyLabel(now = Date.now()) {
  els.filterApply.textContent = `查看 ${visibleDeals(now).length} 条`;
}

function setSection(section) {
  state.section = section;
  if (!state.sortManual) {
    state.sortBy = defaultSortForSection(section);
  }
  render();
}

function clearFilters() {
  state.query = "";
  state.category = "all";
  state.grade = "all";
  els.search.value = "";
}

function toggleMark(listName, id) {
  const list = state.marks[listName];
  const index = list.indexOf(id);
  if (index >= 0) list.splice(index, 1);
  else list.push(id);
  saveMarks();
  render();
  // 详情里切换收藏/已领取后 DOM 重建，把焦点还给同名按钮
  if (els.detailPanel.open) {
    const action = listName === "claimed" ? "toggle-claimed" : "toggle-favorite";
    els.detailBody
      .querySelector(`[data-action="${action}"]`)
      ?.focus({ preventScroll: true });
  }
}

/* ---------- 数据管理 ---------- */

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
  closePanel(els.dataPanel);
  setSection("all");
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
    closePanel(els.dataPanel);
    render();
    setStatus(
      `导入完成：新增 ${added} 条，更新 ${updated} 条，` +
        `因领取链接重复跳过 ${skipped} 条，字段无效跳过 ${invalidCount} 条。`,
    );
  } catch (error) {
    setStatus(`导入失败：${error instanceof Error ? error.message : "文件无法解析"}，原有数据未改动。`);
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
  closePanel(els.dataPanel);
  setSection("all");
  setStatus("已恢复示例数据。");
}

/* ---------- 事件绑定 ---------- */

function handleAction(action, id, trigger) {
  if (action === "toggle-claimed") toggleMark("claimed", id);
  else if (action === "toggle-favorite") toggleMark("favorites", id);
  else if (action === "open-detail") openDetail(id, trigger);
  else if (action === "view-expiring") setSection("expiring");
  else if (action === "view-all") {
    clearFilters();
    setSection("all");
  } else if (action === "clear-filters") {
    clearFilters();
    render();
  } else if (action === "clear-query") {
    state.query = "";
    els.search.value = "";
    render();
  } else if (action === "clear-category") {
    state.category = "all";
    render();
  } else if (action === "clear-grade") {
    state.grade = "all";
    render();
  }
}

function bindEvents() {
  els.tabs.addEventListener("click", (event) => {
    const button = event.target.closest("[data-section]");
    if (button) setSection(button.dataset.section);
  });

  els.mineTabs.addEventListener("click", (event) => {
    const button = event.target.closest("[data-mine]");
    if (button) setSection(button.dataset.mine);
  });

  els.search.addEventListener("input", (event) => {
    state.query = event.target.value;
    render();
  });
  els.gradeFilter.addEventListener("change", (event) => {
    state.grade = event.target.value;
    render();
  });
  els.categoryFilter.addEventListener("change", (event) => {
    state.category = event.target.value;
    render();
  });
  els.sortBy.addEventListener("change", (event) => {
    state.sortBy = event.target.value;
    state.sortManual = true;
    render();
  });

  // 卡片、通栏、chips、空状态、详情里的动作统一走 data-action
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    handleAction(button.dataset.action, button.dataset.id, button);
  });

  document.querySelector("#open-guide").addEventListener("click", (event) => {
    openPanel(els.guidePanel, event.currentTarget);
  });
  document.querySelector("#open-guide-footer").addEventListener("click", (event) => {
    openPanel(els.guidePanel, event.currentTarget);
  });
  document.querySelector("#open-mine").addEventListener("click", () => {
    setSection("favorite");
    document.querySelector(".browse-tools")?.scrollIntoView({ block: "start" });
  });
  document.querySelector("#open-data").addEventListener("click", (event) => {
    openPanel(els.dataPanel, event.currentTarget);
  });
  const goArchive = () => {
    closePanel(els.dataPanel);
    setSection("archived");
    document.querySelector(".browse-tools")?.scrollIntoView({ block: "start" });
  };
  document.querySelector("#open-archive").addEventListener("click", goArchive);
  document.querySelector("#open-archive-data").addEventListener("click", goArchive);

  document.querySelector("#open-filter").addEventListener("click", (event) => {
    renderFilterControls();
    updateFilterApplyLabel();
    openPanel(els.filterPanel, event.currentTarget);
  });
  els.sheetCategory.addEventListener("change", (event) => {
    state.category = event.target.value;
    render();
  });
  els.sheetGrade.addEventListener("change", (event) => {
    state.grade = event.target.value;
    render();
  });
  document.querySelector("#filter-reset").addEventListener("click", () => {
    state.category = "all";
    state.grade = "all";
    render();
  });
  els.filterApply.addEventListener("click", () => closePanel(els.filterPanel));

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
