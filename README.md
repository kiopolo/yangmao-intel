# 羊毛情报局 · Yangmao Intel

把免费福利（云额度、AI 试用、课程证书、开发工具授权等）先核官方页、再按
**S / A / B / C 分级**整理成一张可筛选的情报板：绑卡、实名、自动续费、地区限制、
新用户限定逐项标注，临期自动提醒，过期自动归档。

**在线演示：[kiopolo.github.io/yangmao-intel](https://kiopolo.github.io/yangmao-intel/)**（数据每天三轮更新）

![羊毛情报局首页](screenshot.png)

这是一个由个人维护的开源项目。维护方式：每日核对官方页面，确认福利仍可领取、
条件与风险标注无误后更新核实时间；按价值与门槛做 S/A/B/C 分级
（S 为高价值低门槛，C 为价值一般或门槛较高）；过期活动自动进入归档区，不再混在
可领取列表里。

> 安全边界：本项目只提供信息整理与官方链接，**不代领、不绑卡、不填写任何个人信息**，
> 不收集账号、密码或兑换码。领取前请以官方页最新规则为准。

**English summary:** Yangmao Intel is a dependency-free, static web board for
tracking free-tier deals (cloud credits, AI trials, course certificates, dev-tool
licenses). Each deal is graded S/A/B/C and annotated for pitfalls — card binding,
real-name verification, auto-renewal, region limits, and new-user restrictions.
Deals expiring within 72 hours are highlighted, expired ones are auto-archived,
and claimed/favorite marks stay in your browser's localStorage. No tracking, no
third-party requests, no backend.

## 功能

- **简报式首页**：黑金刊头带最近更新时间，「即将截止」通栏置顶最临期一条，
  福利直接进入首屏
- **分区标签**：全部 / 热门（S+A）/ 临期（72 小时内截止）/ 长期可领，计数在按钮上；
  收藏与已领取在「我的」，新增与导入导出在「数据管理」
- **搜索与筛选**：按产品 / 福利 / 分类 / 官方域名搜索，按等级、分类筛选
  （手机为底部筛选面板）；全部默认按等级高→低排序（同级最近核实），
  临期默认最早截止优先，也可切换截止时间 / 最近核实
- **卡片信息**：固定顺序显示等级、分类、标题、权益摘要、关键领取条件
  （实名 / 绑卡 / 自动续费等，未确认明说）、领取截止与最近核实；
  点「条件与核实记录」打开详情面板（桌面侧栏、手机全屏），
  看五项避坑标注（yes / no / unknown 三态）、风险提示、官方与来源链接
- **本地标记**：已领取 / 收藏存入浏览器 localStorage（键带版本号），刷新保留
- **过期自动归档**：截止时间已过即归档；`permanent` 指「领取后权益永久」，
  不等于活动不过期，不豁免归档
- **导入 / 导出 JSON**：导入时校验字段、按官方领取链接去重合并；
  导出包含当前数据与本地标记，可备份或迁移
- **新增福利表单**：本地添加，字段与数据格式一致，带必填校验，只存本地浏览器
- **零依赖**：无外部请求、无追踪、无第三方 CDN；响应式布局、键盘可达、
  语义化标签，深色 / 浅色跟随系统

## 快速开始

纯静态站点，推荐用本地服务器打开（ES module 与 `fetch` 示例数据在
`file://` 下受浏览器限制）：

```bash
# 在仓库根目录执行，然后打开 http://localhost:8000
python3 -m http.server 8000
```

也可以直接双击 `index.html` 打开：此时读取 `deals.sample.json` 可能失败，
页面会自动改用 `app.js` 内置的同一份示例数据兜底，功能不受影响。

运行测试（需要 Node.js 22+，无第三方依赖）：

```bash
node --test core.test.mjs
```

仓库自带 8 条**虚构示例数据**（`deals.sample.json`），产品均为「示例：…」、
链接指向 `example.com` 占位，用于演示临期、永久、归档等逻辑。
正式使用时请替换为真实福利的官方链接，并逐项核对条件与风险标注。

## 数据格式

每条福利是一个 JSON 对象，字段如下（完整说明见 [DATA_FORMAT.md](DATA_FORMAT.md)）：

| 字段 | 说明 |
| --- | --- |
| `id` | 唯一标识 |
| `product` / `benefit` / `category` | 产品、福利内容、分类 |
| `grade` | 等级：`S` / `A` / `B` / `C` |
| `claimUrl` / `sourceUrl` | 官方领取链接 / 来源链接（去重以 `claimUrl` 为准） |
| `deadline` | 截止时间（ISO 8601）或 `null`（未公布） |
| `permanent` | 领取后权益是否永久（不豁免过期归档） |
| `cardBinding` / `realName` / `autoRenew` / `region` / `newUserOnly` | 五项避坑标注，取 `yes` / `no` / `unknown` |
| `conditions` / `riskNote` | 领取条件 / 风险提示 |
| `verifiedAt` | 最近核实时间（ISO 8601） |

导入文件可以是福利数组，或导出格式 `{ "version": 1, "deals": [...], "marks": {...} }`。

## 隐私说明

- 页面不发送任何外部请求（仅同目录读取示例 JSON），无统计、无追踪、无第三方 CDN
- 已领取 / 收藏标记、本地新增与导入的数据只保存在你浏览器的 localStorage，
  不上传任何服务器
- 导出文件包含你的本地标记，分享前请自行确认内容
- 请勿把账号、密码、兑换码等敏感信息写入福利数据或提交到仓库

## 项目结构

```
index.html          页面结构
styles.css          样式（跟随系统深色/浅色）
core.js             纯逻辑：筛选、分区、排序、归档判断、去重、统计、校验
app.js              DOM 渲染与交互（导入 core.js，含示例数据兜底）
deals.sample.json   8 条虚构示例数据
core.test.mjs       core.js 单元测试（node --test）
DATA_FORMAT.md      数据字段与枚举说明
```

## 路线图

- [ ] 数据源改为可订阅的 JSON 订阅源（仍保持纯静态、无追踪）
- [ ] 临期福利的浏览器本地通知（可选、默认关闭）
- [ ] 按分类 / 等级的 RSS 或静态订阅页生成
- [ ] 多语言界面（中 / 英切换）

## 贡献

欢迎提交福利线索、纠错与代码改进，见 [CONTRIBUTING.md](CONTRIBUTING.md)。
提交福利时请附官方链接与核实时间，不要提交兑换码或个人信息。

## 支持

如果这个项目对你有帮助，欢迎在[爱发电](https://afdian.com/a/kiocaspollux)请作者喝杯咖啡。
打赏纯属自愿，不解锁任何内容，也不影响福利分级与排序。

## 许可证

[MIT](LICENSE) © 2026 kiopolo
