# 数据格式

羊毛情报局的每条福利是一个 JSON 对象。示例见
[deals.sample.json](deals.sample.json)（8 条虚构示例，链接为 `example.com` 占位，
正式使用请替换为官方链接）。

## 字段表

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `id` | string | 是 | 唯一标识，建议小写英文加连字符，如 `sample-cloud-credit`；本地新增会自动生成 |
| `product` | string | 是 | 产品或活动名称 |
| `benefit` | string | 是 | 福利内容，一句话说清能拿到什么 |
| `category` | string | 是 | 分类，如 `云服务`、`AI 工具`、`学习`；筛选下拉由数据自动生成 |
| `grade` | enum | 是 | 等级：`S` / `A` / `B` / `C`，见下方分级说明 |
| `claimUrl` | string | 是 | 官方领取链接（http/https）；导入去重以此字段为准 |
| `sourceUrl` | string | 是 | 来源链接（官方公告页或核实依据），http/https |
| `deadline` | string \| null | 是 | 活动截止时间，ISO 8601，如 `2027-03-31T23:59:59+08:00`；未公布填 `null` |
| `permanent` | boolean | 是 | 领取后权益是否永久。注意：不等于活动不过期，截止已过仍会归档 |
| `cardBinding` | tri-state | 是 | 是否需要绑卡 |
| `realName` | tri-state | 是 | 是否需要实名 |
| `autoRenew` | tri-state | 是 | 是否自动续费（试用转付费等） |
| `region` | tri-state | 是 | 是否有地区限制（`yes` = 有限制） |
| `newUserOnly` | tri-state | 是 | 是否仅限新用户（`yes` = 仅新用户） |
| `conditions` | string | 是 | 领取条件，如注册、实名、完成任务等门槛 |
| `riskNote` | string | 是 | 风险提示，如自动续费、额度范围、授权边界等 |
| `verifiedAt` | string | 是 | 最近核实时间，ISO 8601；导入合并时核实更新的一条优先 |

## 枚举说明

### grade（等级）

| 值 | 含义 |
| --- | --- |
| `S` | 高价值、低门槛，优先领取 |
| `A` | 价值较高或门槛适中，值得领取 |
| `B` | 价值一般、门槛较高或信息待核实 |
| `C` | 价值较低，仅适合顺手领取 |

「热门」分区 = S + A 级且未归档。

### tri-state（五项避坑标注）

`cardBinding`、`realName`、`autoRenew`、`region`、`newUserOnly` 共用三态：

| 值 | 含义 | 卡片显示示例 |
| --- | --- | --- |
| `yes` | 是 / 需要 / 有 | 需绑卡、有自动续费 |
| `no` | 否 / 不需要 / 无 | 无需绑卡、无自动续费 |
| `unknown` | 未核实，不要默认当作没有 | 绑卡未知、自动续费未知 |

维护原则：核实不了就填 `unknown`，不要猜。`unknown` 在界面上以灰色标注，
提醒领取前逐项核对官方页。

## 派生规则（由 core.js 计算，不写入数据）

- **已归档**：`deadline` 非空且已早于当前时间。`permanent` 不豁免归档——
  它表示领取后权益永久，不表示活动一直可领。
- **临期**：未归档且在未来 72 小时内截止。
- **永久分区**：未归档且 `permanent` 为 `true`。
- **已领取 / 收藏**：本地标记（localStorage），不属于福利数据本身；
  导出文件会把标记放在 `marks` 字段中一并带出。

## 导入 / 导出格式

导入接受两种 JSON 结构：

1. 福利数组：`[ { ... }, { ... } ]`
2. 导出格式：`{ "version": 1, "exportedAt": "...", "deals": [...], "marks": { "claimed": [...], "favorites": [...] } }`

导入时会逐条校验字段（无效条目跳过并计数），再按 `claimUrl` 与现有数据
去重合并：新链接新增，重复链接保留 `verifiedAt` 更新的一条。

## 示例

```json
{
  "id": "sample-cloud-credit",
  "product": "示例：某云厂商新用户额度",
  "benefit": "示例数据：新用户注册赠送云服务额度（虚构，仅演示）",
  "category": "云服务",
  "grade": "S",
  "claimUrl": "https://example.com/claim/cloud-credit",
  "sourceUrl": "https://example.com/source/cloud-credit",
  "deadline": "2027-01-01T12:00:00+08:00",
  "permanent": false,
  "cardBinding": "no",
  "realName": "yes",
  "autoRenew": "no",
  "region": "yes",
  "newUserOnly": "yes",
  "conditions": "示例条件：新用户注册并完成实名后领取，额度有效期以官方页为准。",
  "riskNote": "示例风险：额度可能限定产品范围，领取前请核对官方页。",
  "verifiedAt": "2026-12-29T09:00:00+08:00"
}
```

请勿在数据中写入账号、密码、兑换码、邮箱等个人信息。
