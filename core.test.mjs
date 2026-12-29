// core.test.mjs — 运行：node --test core.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import {
  computeStats,
  dealStatus,
  dedupeByClaimUrl,
  defaultSortForSection,
  filterDeals,
  formatCountdown,
  isArchived,
  isExpiringSoon,
  isLongTerm,
  keyConditions,
  latestVerifiedAt,
  listCategories,
  matchesSection,
  mergeDeals,
  pitfallText,
  queryDeals,
  soonestExpiring,
  sortDeals,
  validateDeal,
} from "./core.js";

const NOW = Date.parse("2026-12-29T20:00:00+08:00");

function makeDeal(overrides = {}) {
  return {
    id: "deal-1",
    product: "示例产品",
    benefit: "示例福利",
    category: "云服务",
    grade: "A",
    claimUrl: "https://example.com/claim/1",
    sourceUrl: "https://example.com/source/1",
    deadline: "2027-06-30T23:59:59+08:00",
    permanent: false,
    cardBinding: "no",
    realName: "no",
    autoRenew: "no",
    region: "no",
    newUserOnly: "no",
    conditions: "示例条件",
    riskNote: "示例风险",
    verifiedAt: "2026-12-29T09:00:00+08:00",
    ...overrides,
  };
}

const sample = JSON.parse(
  await readFile(new URL("./deals.sample.json", import.meta.url), "utf8"),
);

test("示例数据共 8 条且全部通过校验", () => {
  assert.equal(sample.length, 8);
  for (const deal of sample) {
    const { valid, errors } = validateDeal(deal);
    assert.equal(valid, true, `${deal.id}: ${errors.join("; ")}`);
  }
});

test("validateDeal 拦截缺字段、坏枚举、坏链接", () => {
  assert.equal(validateDeal(makeDeal()).valid, true);
  assert.equal(validateDeal(makeDeal({ product: "" })).valid, false);
  assert.equal(validateDeal(makeDeal({ grade: "D" })).valid, false);
  assert.equal(validateDeal(makeDeal({ cardBinding: "maybe" })).valid, false);
  assert.equal(validateDeal(makeDeal({ claimUrl: "javascript:alert(1)" })).valid, false);
  assert.equal(validateDeal(makeDeal({ deadline: "不是日期" })).valid, false);
  assert.equal(validateDeal(makeDeal({ deadline: null })).valid, true);
  assert.equal(validateDeal(null).valid, false);
});

test("过期自动归档，permanent 不豁免", () => {
  const expired = makeDeal({ deadline: "2026-12-01T00:00:00+08:00", permanent: true });
  assert.equal(isArchived(expired, NOW), true);
  const future = makeDeal({ deadline: "2027-01-10T00:00:00+08:00" });
  assert.equal(isArchived(future, NOW), false);
  const noDeadline = makeDeal({ deadline: null });
  assert.equal(isArchived(noDeadline, NOW), false);
});

test("临期判断：72 小时窗口内且未过期", () => {
  const soon = makeDeal({ deadline: "2027-01-01T12:00:00+08:00" }); // 约 64 小时后
  assert.equal(isExpiringSoon(soon, NOW), true);
  const later = makeDeal({ deadline: "2027-01-10T00:00:00+08:00" });
  assert.equal(isExpiringSoon(later, NOW), false);
  const past = makeDeal({ deadline: "2026-12-01T00:00:00+08:00" });
  assert.equal(isExpiringSoon(past, NOW), false);
  assert.equal(isExpiringSoon(makeDeal({ deadline: null }), NOW), false);
});

test("分区匹配：全部排除归档，已领取/收藏保留历史", () => {
  const marks = { claimed: ["old"], favorites: ["hot-one"] };
  const old = makeDeal({ id: "old", deadline: "2026-12-01T00:00:00+08:00" });
  const hotOne = makeDeal({ id: "hot-one", grade: "S" });
  const plain = makeDeal({ id: "plain", grade: "C", permanent: true });

  assert.equal(matchesSection(old, "all", marks, NOW), false);
  assert.equal(matchesSection(old, "archived", marks, NOW), true);
  assert.equal(matchesSection(old, "claimed", marks, NOW), true);
  assert.equal(matchesSection(hotOne, "hot", marks, NOW), true);
  assert.equal(matchesSection(hotOne, "favorite", marks, NOW), true);
  assert.equal(matchesSection(plain, "hot", marks, NOW), false);
  assert.equal(matchesSection(plain, "permanent", marks, NOW), true);
});

test("统计：总数只数未归档，热门为 S+A", () => {
  const marks = { claimed: ["sample-expired-demo"], favorites: ["sample-ai-trial"] };
  const stats = computeStats(sample, marks, NOW);
  assert.equal(stats.total, 7);
  assert.equal(stats.archived, 1);
  assert.equal(stats.hot, 4); // S×2 + A×2，均未归档
  assert.equal(stats.expiring, 1); // 2027-01-01 截止的那条
  assert.equal(stats.permanent, 3); // 未归档的 permanent
  assert.equal(stats.claimed, 1);
  assert.equal(stats.favorite, 1);
});

test("筛选：搜索、等级、分类可组合", () => {
  const byQuery = filterDeals(sample, { query: "云", now: NOW });
  assert.ok(byQuery.length >= 2);
  assert.ok(byQuery.every((deal) => !isArchived(deal, NOW)));

  const byGrade = filterDeals(sample, { grade: "S", now: NOW });
  assert.equal(byGrade.length, 2);

  const byCategory = filterDeals(sample, { category: "学习", now: NOW });
  assert.equal(byCategory.length, 1);
  assert.equal(byCategory[0].id, "sample-course-certificate");

  const archivedOnly = filterDeals(sample, { section: "archived", now: NOW });
  assert.deepEqual(
    archivedOnly.map((deal) => deal.id),
    ["sample-expired-demo"],
  );

  const none = filterDeals(sample, { query: "不存在的关键词xyz", now: NOW });
  assert.equal(none.length, 0);
});

test("排序：截止升序无截止最后，等级 S 在前，核实新在前", () => {
  const deals = [
    makeDeal({ id: "no-deadline", deadline: null, grade: "C" }),
    makeDeal({ id: "late", deadline: "2027-12-31T00:00:00+08:00", grade: "S" }),
    makeDeal({ id: "early", deadline: "2027-01-05T00:00:00+08:00", grade: "B" }),
  ];
  assert.deepEqual(
    sortDeals(deals, "deadline").map((deal) => deal.id),
    ["early", "late", "no-deadline"],
  );
  assert.deepEqual(
    sortDeals(deals, "grade").map((deal) => deal.id),
    ["late", "early", "no-deadline"],
  );

  const verified = [
    makeDeal({ id: "old-check", verifiedAt: "2026-12-20T09:00:00+08:00" }),
    makeDeal({ id: "new-check", verifiedAt: "2026-12-29T09:00:00+08:00" }),
  ];
  assert.deepEqual(
    sortDeals(verified, "verifiedAt").map((deal) => deal.id),
    ["new-check", "old-check"],
  );

  // 同级：最近核实优先；核实时间相同再按截止近在前、无截止最后
  const sameGrade = [
    makeDeal({ id: "a-none", grade: "A", deadline: null }),
    makeDeal({ id: "a-late", grade: "A", deadline: "2027-06-01T00:00:00+08:00" }),
    makeDeal({
      id: "a-early-old",
      grade: "A",
      deadline: "2027-02-01T00:00:00+08:00",
      verifiedAt: "2026-12-20T09:00:00+08:00",
    }),
    makeDeal({
      id: "a-early-new",
      grade: "A",
      deadline: "2027-02-01T00:00:00+08:00",
      verifiedAt: "2026-12-29T09:00:00+08:00",
    }),
    makeDeal({ id: "s-none", grade: "S", deadline: null }),
  ];
  assert.deepEqual(
    sortDeals(sameGrade, "grade").map((deal) => deal.id),
    ["s-none", "a-early-new", "a-late", "a-none", "a-early-old"],
  );
  // 默认排序即等级高→低（不传 sortBy / queryDeals 不传 sortBy）
  assert.deepEqual(
    sortDeals(deals).map((deal) => deal.id),
    ["late", "early", "no-deadline"],
  );
  assert.deepEqual(
    queryDeals(deals, { now: NOW }).map((deal) => deal.id),
    ["late", "early", "no-deadline"],
  );

  // queryDeals = 筛选 + 排序，且不改原数组顺序
  const before = deals.map((deal) => deal.id);
  queryDeals(deals, { sortBy: "grade", now: NOW });
  assert.deepEqual(
    deals.map((deal) => deal.id),
    before,
  );
});

test("按 claimUrl 去重：保留核实更新的一条", () => {
  const older = makeDeal({ id: "older", verifiedAt: "2026-12-20T09:00:00+08:00" });
  const newer = makeDeal({ id: "newer", verifiedAt: "2026-12-29T09:00:00+08:00" });
  const other = makeDeal({ id: "other", claimUrl: "https://example.com/claim/2" });
  const result = dedupeByClaimUrl([older, newer, other]);
  assert.deepEqual(
    result.map((deal) => deal.id),
    ["newer", "other"],
  );
});

test("导入合并：新增、更新、跳过分别计数", () => {
  const existing = [makeDeal({ id: "a", verifiedAt: "2026-12-20T09:00:00+08:00" })];
  const incoming = [
    // 同 claimUrl 且核实更新 → 更新
    makeDeal({ id: "a2", verifiedAt: "2026-12-29T09:00:00+08:00" }),
    // 同 claimUrl 且核实更旧 → 跳过
    makeDeal({ id: "a3", verifiedAt: "2026-12-01T09:00:00+08:00" }),
    // 新链接 → 新增
    makeDeal({ id: "b", claimUrl: "https://example.com/claim/b" }),
  ];
  const { deals, added, updated, skipped } = mergeDeals(existing, incoming);
  assert.equal(added, 1);
  assert.equal(updated, 1);
  assert.equal(skipped, 1);
  assert.equal(deals.length, 2);
  assert.equal(deals[0].id, "a2");
  assert.equal(existing.length, 1); // 入参不被修改
});

test("分类列表去重", () => {
  const categories = listCategories(sample);
  assert.equal(new Set(categories).size, categories.length);
  assert.ok(categories.includes("云服务"));
  assert.ok(categories.includes("学习"));
});

test("倒计时与避坑文案", () => {
  assert.equal(formatCountdown(null, NOW), "未公布截止");
  assert.equal(formatCountdown("2026-12-01T00:00:00+08:00", NOW), "已截止");
  assert.match(formatCountdown("2027-01-01T12:00:00+08:00", NOW), /还剩 \d+ 小时/);
  assert.match(formatCountdown("2027-06-30T00:00:00+08:00", NOW), /还剩 \d+ 天/);

  assert.equal(pitfallText("cardBinding", "yes"), "需绑卡");
  assert.equal(pitfallText("cardBinding", "no"), "无需绑卡");
  assert.equal(pitfallText("autoRenew", "yes"), "有自动续费");
  assert.equal(pitfallText("region", "unknown"), "地区限制未知");
});

test("长期可领分区：permanent 或无截止，归档的不算", () => {
  const perm = makeDeal({ id: "perm", permanent: true });
  const noDeadline = makeDeal({ id: "no-dl", deadline: null });
  const plain = makeDeal({ id: "plain" });
  const expiredPerm = makeDeal({
    id: "expired-perm",
    permanent: true,
    deadline: "2026-12-01T00:00:00+08:00",
  });
  assert.equal(isLongTerm(perm), true);
  assert.equal(isLongTerm(noDeadline), true);
  assert.equal(isLongTerm(plain), false);
  assert.equal(matchesSection(perm, "longterm", {}, NOW), true);
  assert.equal(matchesSection(noDeadline, "longterm", {}, NOW), true);
  assert.equal(matchesSection(plain, "longterm", {}, NOW), false);
  assert.equal(matchesSection(expiredPerm, "longterm", {}, NOW), false);
  const stats = computeStats([perm, noDeadline, plain, expiredPerm], {}, NOW);
  assert.equal(stats.longterm, 2);
  assert.equal(stats.total, 3);
});

test("临期分区默认最早截止优先，其余分区默认等级", () => {
  assert.equal(defaultSortForSection("expiring"), "deadline");
  assert.equal(defaultSortForSection("all"), "grade");
  assert.equal(defaultSortForSection("hot"), "grade");
  const deals = [
    makeDeal({ id: "s-later", grade: "S", deadline: "2027-01-01T00:00:00+08:00" }),
    makeDeal({ id: "b-sooner", grade: "B", deadline: "2026-12-30T08:00:00+08:00" }),
    makeDeal({ id: "a-mid", grade: "A", deadline: "2026-12-31T08:00:00+08:00" }),
  ];
  // 临期默认：剩约 12 小时的 B 级排在剩约 2 天的 S 级前面
  assert.deepEqual(
    queryDeals(deals, { section: "expiring", now: NOW }).map((deal) => deal.id),
    ["b-sooner", "a-mid", "s-later"],
  );
  // 全部默认：等级高 → 低
  assert.deepEqual(
    queryDeals(deals, { section: "all", now: NOW }).map((deal) => deal.id),
    ["s-later", "a-mid", "b-sooner"],
  );
  // 显式指定排序时尊重指定值
  assert.deepEqual(
    queryDeals(deals, { section: "expiring", sortBy: "grade", now: NOW }).map(
      (deal) => deal.id,
    ),
    ["s-later", "a-mid", "b-sooner"],
  );
});

test("最近更新与最临期条目", () => {
  const deals = [
    makeDeal({ id: "old", verifiedAt: "2026-12-20T09:00:00+08:00" }),
    makeDeal({ id: "new", verifiedAt: "2026-12-29T18:30:00+08:00" }),
    makeDeal({ id: "bad", verifiedAt: "不是日期" }),
  ];
  assert.equal(latestVerifiedAt(deals), Date.parse("2026-12-29T18:30:00+08:00"));
  assert.equal(latestVerifiedAt([]), null);

  const expiring = [
    makeDeal({ id: "later", deadline: "2027-01-01T00:00:00+08:00" }),
    makeDeal({ id: "soonest", deadline: "2026-12-29T21:00:00+08:00" }),
    makeDeal({ id: "expired", deadline: "2026-12-29T19:00:00+08:00" }),
    makeDeal({ id: "far", deadline: "2027-06-30T00:00:00+08:00" }),
  ];
  assert.equal(soonestExpiring(expiring, NOW)?.id, "soonest");
  assert.equal(soonestExpiring([expiring[3]], NOW), null);
});

test("关键条件拆分：已确认门槛与未确认名单分开", () => {
  const deal = makeDeal({
    realName: "yes",
    region: "yes",
    cardBinding: "unknown",
    autoRenew: "unknown",
    newUserOnly: "no",
  });
  assert.deepEqual(keyConditions(deal), {
    required: ["需实名认证", "有地区限制"],
    unknown: ["绑卡", "自动续费"],
  });
  assert.deepEqual(keyConditions(makeDeal()), { required: [], unknown: [] });
});

test("条目状态：已截止 / 临期 / 截止未公布 / 可领取", () => {
  assert.equal(
    dealStatus(makeDeal({ deadline: "2026-12-01T00:00:00+08:00" }), NOW),
    "archived",
  );
  assert.equal(
    dealStatus(makeDeal({ deadline: "2026-12-30T20:00:00+08:00" }), NOW),
    "expiring",
  );
  assert.equal(dealStatus(makeDeal({ deadline: null }), NOW), "no-deadline");
  assert.equal(
    dealStatus(makeDeal({ deadline: "2027-06-30T00:00:00+08:00" }), NOW),
    "claimable",
  );
});

test("搜索可匹配官方链接域名且忽略大小写", () => {
  const deals = [
    makeDeal({ id: "qiniu", claimUrl: "https://www.qiniu.com/ai/free" }),
    makeDeal({ id: "other", claimUrl: "https://example.com/claim/2" }),
  ];
  assert.deepEqual(
    filterDeals(deals, { query: "QINIU", now: NOW }).map((deal) => deal.id),
    ["qiniu"],
  );
});
