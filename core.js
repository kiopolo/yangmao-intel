// core.js — 羊毛情报局的纯逻辑层。
// 不依赖 DOM、不发网络请求，可在浏览器和 Node 测试中复用。

export const GRADES = ["S", "A", "B", "C"];
export const GRADE_RANK = { S: 0, A: 1, B: 2, C: 3 };
export const TRI_STATES = ["yes", "no", "unknown"];

// 五项避坑标注的字段顺序与中文名。
export const PITFALL_FIELDS = [
  { key: "cardBinding", label: "绑卡" },
  { key: "realName", label: "实名" },
  { key: "autoRenew", label: "自动续费" },
  { key: "region", label: "地区限制" },
  { key: "newUserOnly", label: "新用户限定" },
];

// 首页四个浏览分区。收藏 / 已领取收进「我的」，已归档走历史归档入口，
// matchesSection 仍支持 claimed / favorite / archived / permanent 旧键。
export const SECTIONS = [
  { key: "all", label: "全部" },
  { key: "hot", label: "热门" },
  { key: "expiring", label: "临期" },
  { key: "longterm", label: "长期可领" },
];

export const SORT_OPTIONS = [
  { key: "deadline", label: "截止时间" },
  { key: "grade", label: "等级" },
  { key: "verifiedAt", label: "最近核实" },
];

export const EXPIRING_WINDOW_MS = 72 * 60 * 60 * 1000;

const REQUIRED_STRING_FIELDS = [
  "id",
  "product",
  "benefit",
  "category",
  "claimUrl",
  "sourceUrl",
  "conditions",
  "riskNote",
  "verifiedAt",
];

/** 把任意输入转成毫秒时间戳；无效或空值返回 null。 */
export function toTime(value) {
  if (value === null || value === undefined || value === "") return null;
  const time =
    value instanceof Date
      ? value.getTime()
      : typeof value === "number"
        ? value
        : Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * 校验一条福利数据。
 * 返回 { valid, errors }，errors 为中文说明数组。
 */
export function validateDeal(deal) {
  const errors = [];
  if (!deal || typeof deal !== "object" || Array.isArray(deal)) {
    return { valid: false, errors: ["数据不是对象"] };
  }

  for (const field of REQUIRED_STRING_FIELDS) {
    if (typeof deal[field] !== "string" || deal[field].trim() === "") {
      errors.push(`${field} 为必填字符串`);
    }
  }

  if (!GRADES.includes(deal.grade)) {
    errors.push("grade 必须是 S / A / B / C 之一");
  }

  for (const field of ["claimUrl", "sourceUrl"]) {
    if (typeof deal[field] === "string" && deal[field].trim() !== "" && !isHttpUrl(deal[field])) {
      errors.push(`${field} 必须是 http/https 链接`);
    }
  }

  if (deal.deadline !== null && deal.deadline !== undefined && toTime(deal.deadline) === null) {
    errors.push("deadline 必须是 ISO 日期时间或 null");
  }

  if (typeof deal.permanent !== "boolean") {
    errors.push("permanent 必须是布尔值");
  }

  for (const { key } of PITFALL_FIELDS) {
    if (!TRI_STATES.includes(deal[key])) {
      errors.push(`${key} 必须是 yes / no / unknown 之一`);
    }
  }

  if (
    typeof deal.verifiedAt === "string" &&
    deal.verifiedAt.trim() !== "" &&
    toTime(deal.verifiedAt) === null
  ) {
    errors.push("verifiedAt 必须是 ISO 日期时间");
  }

  return { valid: errors.length === 0, errors };
}

/**
 * 是否已归档：只看 deadline 是否已过。
 * permanent 表示「领取后权益永久」，不等于活动不过期，因此不豁免归档。
 * deadline 为 null（未公布截止）时不归档。
 */
export function isArchived(deal, now = Date.now()) {
  const deadline = toTime(deal?.deadline);
  if (deadline === null) return false;
  return deadline < toTime(now);
}

/** 是否临期：未过期且在未来 72 小时内截止。 */
export function isExpiringSoon(deal, now = Date.now(), windowMs = EXPIRING_WINDOW_MS) {
  const deadline = toTime(deal?.deadline);
  const current = toTime(now);
  if (deadline === null || current === null) return false;
  return deadline >= current && deadline - current <= windowMs;
}

export function isHot(deal) {
  return deal?.grade === "S" || deal?.grade === "A";
}

/** 长期可领：领取后权益永久，或官方未公布截止。归档判断另算。 */
export function isLongTerm(deal) {
  return deal?.permanent === true || toTime(deal?.deadline) === null;
}

function markSet(marks, key) {
  const value = marks?.[key];
  if (value instanceof Set) return value;
  return new Set(Array.isArray(value) ? value : []);
}

/**
 * 判断一条数据是否属于某个分区。
 * marks 形如 { claimed: [id...], favorites: [id...] }（也接受 Set）。
 * 「全部 / 热门 / 临期 / 永久」只含未归档项；
 * 「已领取 / 收藏」保留历史记录，包含后来归档的项；「已归档」只含过期项。
 */
export function matchesSection(deal, section, marks = {}, now = Date.now()) {
  const archived = isArchived(deal, now);
  switch (section) {
    case "all":
      return !archived;
    case "hot":
      return !archived && isHot(deal);
    case "expiring":
      return !archived && isExpiringSoon(deal, now);
    case "longterm":
      return !archived && isLongTerm(deal);
    case "permanent":
      return !archived && deal.permanent === true;
    case "claimed":
      return markSet(marks, "claimed").has(deal.id);
    case "favorite":
      return markSet(marks, "favorites").has(deal.id);
    case "archived":
      return archived;
    default:
      return !archived;
  }
}

/** 分区计数。total / hot / expiring / longterm / permanent 只数未归档项。 */
export function computeStats(deals, marks = {}, now = Date.now()) {
  const claimed = markSet(marks, "claimed");
  const favorites = markSet(marks, "favorites");
  const stats = {
    total: 0,
    hot: 0,
    expiring: 0,
    longterm: 0,
    permanent: 0,
    claimed: 0,
    favorite: 0,
    archived: 0,
  };
  for (const deal of deals ?? []) {
    if (claimed.has(deal.id)) stats.claimed += 1;
    if (favorites.has(deal.id)) stats.favorite += 1;
    if (isArchived(deal, now)) {
      stats.archived += 1;
      continue;
    }
    stats.total += 1;
    if (isHot(deal)) stats.hot += 1;
    if (isExpiringSoon(deal, now)) stats.expiring += 1;
    if (isLongTerm(deal)) stats.longterm += 1;
    if (deal.permanent === true) stats.permanent += 1;
  }
  return stats;
}

/** 数据里最新的一次核验时间（毫秒），无数据返回 null。刊头「最近更新」用。 */
export function latestVerifiedAt(deals) {
  let latest = null;
  for (const deal of deals ?? []) {
    const time = toTime(deal?.verifiedAt);
    if (time !== null && (latest === null || time > latest)) latest = time;
  }
  return latest;
}

/** 剩余时间最短的一条未过期福利（临期通栏用），没有返回 null。 */
export function soonestExpiring(deals, now = Date.now()) {
  let best = null;
  let bestTime = null;
  for (const deal of deals ?? []) {
    if (!isExpiringSoon(deal, now)) continue;
    const time = toTime(deal.deadline);
    if (bestTime === null || time < bestTime) {
      best = deal;
      bestTime = time;
    }
  }
  return best;
}

/** 数据中出现过的分类（去重、按中文排序）。 */
export function listCategories(deals) {
  const categories = new Set();
  for (const deal of deals ?? []) {
    if (typeof deal?.category === "string" && deal.category.trim() !== "") {
      categories.add(deal.category.trim());
    }
  }
  return [...categories].sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));
}

function matchesQuery(deal, query) {
  const needle = String(query ?? "").trim().toLowerCase();
  if (needle === "") return true;
  // 产品 / 福利 / 分类，外加官方链接域名（平台名如 qiniu、epicgames 也能搜到）。
  let host = "";
  try {
    host = new URL(deal.claimUrl).hostname;
  } catch {
    host = "";
  }
  const haystack = [deal.product, deal.benefit, deal.category, host]
    .filter((value) => typeof value === "string")
    .join(" ")
    .toLowerCase();
  return haystack.includes(needle);
}

/**
 * 按分区 + 搜索词 + 等级 + 分类筛选。不修改原数组。
 * options: { section, query, grade, category, marks, now }
 * grade / category 传 "all" 或空表示不限。
 */
export function filterDeals(deals, options = {}) {
  const {
    section = "all",
    query = "",
    grade = "all",
    category = "all",
    marks = {},
    now = Date.now(),
  } = options;
  return (deals ?? []).filter((deal) => {
    if (!matchesSection(deal, section, marks, now)) return false;
    if (grade !== "all" && grade !== "" && deal.grade !== grade) return false;
    if (category !== "all" && category !== "" && deal.category !== category) return false;
    return matchesQuery(deal, query);
  });
}

function compareDeadline(a, b) {
  const timeA = toTime(a.deadline);
  const timeB = toTime(b.deadline);
  if (timeA === null && timeB === null) return 0;
  if (timeA === null) return 1; // 无截止时间的排最后
  if (timeB === null) return -1;
  return timeA - timeB;
}

function compareGrade(a, b) {
  return (GRADE_RANK[a.grade] ?? 99) - (GRADE_RANK[b.grade] ?? 99);
}

function compareVerifiedDesc(a, b) {
  return (toTime(b.verifiedAt) ?? 0) - (toTime(a.verifiedAt) ?? 0);
}

/**
 * 排序，返回新数组。
 * grade（默认）：等级高 → 低，同级最近核实的靠前，再同按截止越近越靠前（无截止最后）；
 * deadline：最早截止优先，无截止最后，同截止按等级；
 * verifiedAt：最近核实的靠前。
 */
export function sortDeals(deals, sortBy = "grade") {
  const sorted = [...(deals ?? [])];
  const comparators = {
    deadline: (a, b) => compareDeadline(a, b) || compareGrade(a, b),
    grade: (a, b) =>
      compareGrade(a, b) || compareVerifiedDesc(a, b) || compareDeadline(a, b),
    verifiedAt: (a, b) => compareVerifiedDesc(a, b) || compareGrade(a, b),
  };
  sorted.sort(comparators[sortBy] ?? comparators.grade);
  return sorted;
}

/** 分区默认排序：临期最早截止优先，其余等级高 → 低。 */
export function defaultSortForSection(section) {
  return section === "expiring" ? "deadline" : "grade";
}

/** 筛选 + 排序一步完成。未指定 sortBy 时按分区默认排序。 */
export function queryDeals(deals, options = {}) {
  return sortDeals(
    filterDeals(deals, options),
    options.sortBy ?? defaultSortForSection(options.section ?? "all"),
  );
}

function claimKey(deal) {
  return typeof deal?.claimUrl === "string" ? deal.claimUrl.trim() : "";
}

/**
 * 按 claimUrl 去重：同一领取链接只保留一条。
 * 冲突时保留 verifiedAt 更新的一条；时间相同保留先出现的。
 * 没有 claimUrl 的数据原样保留（校验层会另外拦截）。
 */
export function dedupeByClaimUrl(deals) {
  const byKey = new Map();
  const result = [];
  for (const deal of deals ?? []) {
    const key = claimKey(deal);
    if (key === "") {
      result.push(deal);
      continue;
    }
    const existingIndex = byKey.get(key);
    if (existingIndex === undefined) {
      byKey.set(key, result.length);
      result.push(deal);
      continue;
    }
    const existing = result[existingIndex];
    if ((toTime(deal.verifiedAt) ?? 0) > (toTime(existing.verifiedAt) ?? 0)) {
      result[existingIndex] = deal;
    }
  }
  return result;
}

/**
 * 把导入数据合并进现有数据，按 claimUrl 去重。
 * 导入项核实时间更新时替换旧项（计入 updated），否则跳过（计入 skipped）。
 * 返回 { deals, added, updated, skipped }，不修改入参。
 */
export function mergeDeals(existing, incoming) {
  const deals = [...(existing ?? [])];
  const indexByKey = new Map();
  deals.forEach((deal, index) => {
    const key = claimKey(deal);
    if (key !== "" && !indexByKey.has(key)) indexByKey.set(key, index);
  });

  let added = 0;
  let updated = 0;
  let skipped = 0;
  for (const deal of incoming ?? []) {
    const key = claimKey(deal);
    const index = key === "" ? undefined : indexByKey.get(key);
    if (index === undefined) {
      if (key !== "") indexByKey.set(key, deals.length);
      deals.push(deal);
      added += 1;
      continue;
    }
    if ((toTime(deal.verifiedAt) ?? 0) > (toTime(deals[index].verifiedAt) ?? 0)) {
      deals[index] = deal;
      updated += 1;
    } else {
      skipped += 1;
    }
  }
  return { deals, added, updated, skipped };
}

/** 截止倒计时文案。deadline 为 null 返回「未公布截止」。 */
export function formatCountdown(deadline, now = Date.now()) {
  const target = toTime(deadline);
  const current = toTime(now);
  if (target === null || current === null) return "未公布截止";
  const diff = target - current;
  if (diff < 0) return "已截止";
  const minutes = Math.floor(diff / 60000);
  if (minutes < 60) return `还剩 ${Math.max(minutes, 1)} 分钟`;
  const hours = Math.floor(minutes / 60);
  if (hours < 72) return `还剩 ${hours} 小时`;
  const days = Math.floor(hours / 24);
  return `还剩 ${days} 天`;
}

/** 五项避坑标注的三态文案，如「需绑卡 / 无需绑卡 / 绑卡未知」。 */
export function pitfallText(fieldKey, value) {
  const field = PITFALL_FIELDS.find((item) => item.key === fieldKey);
  const label = field ? field.label : fieldKey;
  if (value === "yes") {
    return fieldKey === "cardBinding" || fieldKey === "realName"
      ? `需${label}`
      : `有${label}`;
  }
  if (value === "no") {
    return fieldKey === "cardBinding" || fieldKey === "realName"
      ? `无需${label}`
      : `无${label}`;
  }
  return `${label}未知`;
}

// 卡片关键条件行：值为 yes 的逐项强提示，unknown 的合并成「未确认」名单。
const REQUIRED_TEXT = {
  cardBinding: "需绑卡",
  realName: "需实名认证",
  autoRenew: "可能自动续费",
  region: "有地区限制",
  newUserOnly: "新用户限定",
};

/**
 * 拆五项避坑标注：required 为已确认的门槛文案数组，
 * unknown 为未确认项的短名数组。两者都为空表示已核无额外门槛。
 */
export function keyConditions(deal) {
  const required = [];
  const unknown = [];
  for (const { key, label } of PITFALL_FIELDS) {
    if (deal?.[key] === "yes") required.push(REQUIRED_TEXT[key]);
    else if (deal?.[key] !== "no") unknown.push(label);
  }
  return { required, unknown };
}

/**
 * 条目当前状态：archived 已截止 / expiring 临期（72 小时内）/
 * no-deadline 截止未公布（含长期可领）/ claimable 可领取。
 */
export function dealStatus(deal, now = Date.now()) {
  if (isArchived(deal, now)) return "archived";
  if (isExpiringSoon(deal, now)) return "expiring";
  if (toTime(deal?.deadline) === null) return "no-deadline";
  return "claimable";
}
