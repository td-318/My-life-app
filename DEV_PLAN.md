# 开发计划 — 个人工作生活管理 App v1.0

基于 `PRD.md` 制定，用于指导实际编码实现。本文档明确技术方案、文件结构、数据模型、开发顺序与每一步的验收方式。

---

## 一、技术方案

**原则**：本地运行、零依赖、零构建、双击/打开即用，方便你以后自己维护和修改。

- **形态**：纯静态网页（HTML + CSS + JavaScript），不使用 React/Vue 等框架，不需要 npm install / 构建打包
- **运行方式**：用浏览器直接打开 `index.html`（双击即可），或通过一个极简本地静态服务器打开；阶段 32 起可额外部署为静态网站（GitHub Pages）并安装为 PWA——本地双击仍照常可用，托管为增量而非替代
- **数据持久化**：使用浏览器 `localStorage`，以模块为单位分 key 存储 JSON 数据，每次增删改后立即写入
- **网络**：除记账模块拉取汇率（finance.js `loadFinanceRate`，fetch 一次，3s 超时静默回退默认 7.2 并缓存 1h）外，无任何其他网络请求；无登录、无云端/数据库依赖
- **代码组织**：不打包压缩，保持源码可读，方便你后续直接改代码

**技术选型的理由**：单人本地使用、不部署，用最简单的原生技术即可满足需求，也避免引入框架后你自己后续维护的门槛。

---

## 二、文件结构

```
my-life-app/
├── index.html                 # 唯一入口页面，包含左侧导航+右侧内容区骨架
├── css/
│   └── style.css               # 全局样式（布局、卡片、弹窗、表单、颜色等）
├── js/
│   ├── storage.js              # localStorage 读写封装（统一的 get/set/update 方法）
│   ├── utils.js                 # 通用工具函数（日期处理、id生成、格式化等）
│   ├── router.js                # 左侧导航切换逻辑，控制右侧内容区显示哪个模块
│   ├── modal.js                  # 通用弹窗组件（新增/编辑表单容器、二次确认删除）
│   ├── app.js                    # 应用入口，初始化各模块、绑定导航
│   └── modules/
│       ├── schedule.js           # 日程课表模块逻辑
│       ├── fitness.js            # 健身打卡模块逻辑
│       ├── diet.js               # 饮食记录模块逻辑
│       ├── anime.js              # 追番记录模块逻辑
│       ├── finance.js            # 记账模块逻辑
│       ├── todo.js               # 今日待办模块（按日期分配，首页展示）
│       └── home.js               # 首页聚合逻辑（依赖以上5个模块的数据读取函数）
└── PRD.md / DEV_PLAN.md          # 需求与计划文档，随项目保留
```

---

## 三、数据模型设计（localStorage 结构）

每个模块使用独立 key，值为 JSON 字符串。所有记录包含 `id`（时间戳+随机数生成，唯一）、`createdAt` 字段，便于排序与追溯。

### 1. `schedule_weekly`（每周固定课表）
```json
[
  { "id": "w1", "weekday": 1, "startTime": "08:00", "endTime": "09:40",
    "title": "高等数学", "note": "教学楼A303" }
]
```
`weekday`: 1-7 对应周一到周日

### 2. `schedule_temp`（临时事项）
```json
[
  { "id": "t1", "date": "2026-08-14", "startTime": "15:00", "endTime": "16:00",
    "title": "组会", "note": "带上笔记本", "createdAt": 1755000000000 }
]
```

### 3. `schedule_overrides`（单日课表调整，覆盖某天某条固定课程）
```json
[
  { "id": "o1", "weeklyId": "w1", "date": "2026-08-14", "action": "cancel", "note": "调休" }
]
```
用于支持"是否单独调整今天"的需求，不修改整周课表

### 4. `fitness_plan`（每周训练计划）
```json
[
  { "id": "fp1", "weekday": 1, "startTime": "18:00", "endTime": "19:00",
    "parts": ["胸", "三头"], "note": "" }
]
```
`weekday`: 1-7 对应周一到周日，默认每周重复。训练计划项并入"今日日程"时间轴展示。

### 4b. `fitness_plan_done`（训练计划完成记录，按日期）
```json
[ { "id": "fd1", "planId": "fp1", "date": "2026-08-14", "createdAt": 1755000000000 } ]
```
计划每周重复，但"某天是否完成"需按日期单独记录；勾选完成时写入本表，同时生成对应打卡记录（见 `fitness_records`）。

### 5. `fitness_records`（健身打卡）
```json
[
  { "id": "f1", "date": "2026-08-13", "parts": ["胸", "三头"],
    "startTime": "18:00", "duration": 60, "intensity": "适中", "note": "", "createdAt": 1755000000000 }
]
```
打卡记录也可由勾选"今日日程中的训练计划完成"自动生成（日期为当天、部位/时长/开始时间从计划带入）。

### 6. `fitness_parts`（部位标签库，预设+自定义）
```json
["胸", "背", "腿", "肩", "手臂", "核心", "有氧", "全身"]
```

### 7. `diet_records`（三餐食物记录）
```json
[
  { "id": "d1", "date": "2026-08-13", "meal": "午餐", "foodName": "鸡胸肉",
    "amount": "200g", "calories": 330, "protein": 62, "carbs": 0, "fat": 7.2,
    "createdAt": 1755000000000 }
]
```

### 8. `diet_common_foods`（常用食物库）
```json
[
  { "id": "cf1", "foodName": "鸡胸肉(每200g)", "calories": 330, "protein": 62, "carbs": 0, "fat": 7.2 }
]
```

### 9. `diet_weight`（体重记录）
```json
[ { "id": "wt1", "date": "2026-08-13", "weight": 68.5 } ]
```

### 10. `diet_goal`（每日目标设置，单条记录）
```json
{ "calories": 2000, "protein": 150, "carbs": 200, "fat": 60 }
```

### 11. `anime_items`（追番/追漫作品）
```json
[
  { "id": "a1", "name": "间谍过家家", "type": "动漫", "status": "在看",
    "progress": 12, "totalEpisodes": 25, "rating": null, "review": "",
    "createdAt": 1755000000000 }
]
```
`status`: 在看 / 想看 / 已看完 / 弃番

### 12. `finance_accounts`（账户）
```json
[ { "id": "acc1", "name": "支付宝", "balance": 1500.00 } ]
```

### 13. `finance_categories`（分类，区分收入/支出）
```json
[
  { "id": "c1", "name": "餐饮", "type": "支出" },
  { "id": "c2", "name": "工资", "type": "收入" }
]
```

### 14. `finance_records`（流水）
```json
[
  { "id": "r1", "date": "2026-08-13", "type": "支出", "amount": 35.5,
    "categoryId": "c1", "accountId": "acc1", "note": "午饭", "createdAt": 1755000000000 }
]
```
提交流水时同步更新对应账户的 `balance`（收入+，支出-）

### 15. `finance_budgets`（分类月度预算）
```json
[ { "id": "b1", "categoryId": "c1", "monthlyLimit": 1500 } ]
```

---

## 四、开发顺序与阶段任务

**原则**：先搭骨架和数据层，再按"日程课表→健身→饮食→追番→记账"的顺序逐个模块做到完整可用，最后做首页聚合和整体联调。每个模块做完立即用 PRD 第10节对应的验收标准自查。

### 阶段 0：项目骨架与基础设施（预计最先完成，是后续一切的地基）
- [x] 创建文件结构，`index.html` 搭好左侧导航（6项）+ 右侧内容区容器 + 顶部当前日期显示
- [x] `storage.js`：封装 `getData(key, default)` / `setData(key, value)` / `updateData(key, updateFn)`，统一处理 JSON 序列化
- [x] `utils.js`：日期格式化、今天/前一天/后一天计算、唯一 id 生成、星期几计算
- [x] `router.js`：点击导航项切换右侧内容区显示的模块（先用空占位内容测试切换是否正常，无刷新）
- [x] `modal.js`：通用弹窗容器（打开/关闭/表单提交回调）、通用二次确认删除弹窗
- [x] 全局样式 `style.css`：布局网格、卡片样式、按钮、表单基础样式、颜色变量
- **验收**：导航能正常切换，日期正确显示，弹窗组件能打开关闭，localStorage 读写函数可用（可用浏览器控制台手动测试）

### 阶段 1：日程课表模块（优先，因首页依赖它的"今日日程"）
- [x] 实现"每周课表"网格视图：点击格子弹窗新增/编辑固定课程，保存到 `schedule_weekly`
- [x] 实现"今日日程"时间轴视图：合并当天固定课表（按 weekday 筛出，扣 `schedule_overrides`）+ 当天临时事项（`schedule_temp`）**+ 当天健身计划项（`fitness_plan` 按 weekday）**，按时间排序渲染
- [x] 实现临时事项的增/改/删（弹窗表单：日期默认今天、开始时间、结束时间可选、标题、备注）
- [x] 实现前一天/后一天日期切换查看
- [x] 实现点击固定课表项时，提示"单日调整"选项，写入 `schedule_overrides`，今日日程渲染时过滤掉被 cancel 的项
- [x] 今日日程中的训练项显示"完成"勾选状态（读取 `fitness_plan_done`），勾选动作委托给健身模块处理（见阶段2）
- [x] 封装并导出 `getTodaySchedule(date)` 函数供首页调用：合并三来源（周课表+临时事项+健身计划），各条目标记来源类型并带完成态
- **验收**：对照 PRD 第10节"日程课表"验收标准逐一检查，并确认今日日程包含当天训练的混合排序

### 阶段 2：健身打卡模块（含每周训练计划 + 完成勾选联动）
- [x] 打卡记录列表（倒序），支持按部位筛选
- [x] 新增打卡弹窗：日期（默认今天）、开始时间、部位多选（含"新增自定义部位"入口，写入 `fitness_parts`）、时长、强度单选、备注
- [x] 编辑、删除已有记录
- [x] **每周训练计划视图**：按周几设置训练（起止时间、部位多选、备注），保存到 `fitness_plan`，增删改；计划项自动并入今日日程
- [x] **完成勾选联动**：今日日程/首页的训练项勾选"完成"→ 写 `fitness_plan_done`（planId+当天date）→ 若无对应打卡则自动往 `fitness_records` 插入当天该部位/时长/开始时间的记录（幂等，避免重复）；取消勾选则删除对应 plan_done 与自动生成的打卡
- [x] 顶部统计：本周/本月训练天数计算，7天打卡日历条渲染
- [x] 封装并导出 `getWeeklyFitnessSummary()` 供首页调用
- **验收**：对照 PRD 第10节"健身打卡"验收标准逐一检查，包含周计划并入今日日程、勾选完成自动生成且不重复打卡

### 阶段 3：饮食记录模块
- [x] 分餐次（早/午/晚/加餐）记录列表与新增，含小计计算
- [x] 新增食物弹窗：手动输入名称/份量/热量/三大营养素，或从"常用食物"中选择快速填充
- [x] "保存为常用食物"功能，写入 `diet_common_foods`
- [x] 每日汇总：合计当日热量与营养素，与 `diet_goal` 对比展示进度/剩余
- [x] 目标设置入口（弹窗设置 `diet_goal`）
- [x] 体重记录：新增当日体重，折线图展示历史趋势（可用简单 SVG/Canvas 手绘折线，不引入图表库）
- [x] 日期切换查看历史某天记录
- [x] 封装并导出 `getTodayDietSummary()` 供首页调用
- **验收**：对照 PRD 第10节"饮食记录"5条逐一检查

### 阶段 4：追番记录模块
- [x] 状态页签（全部/在看/想看/已看完/弃番）+ 作品卡片网格渲染
- [x] 新增作品弹窗：名称、类型、总集数（可空）、初始状态
- [x] 作品详情/编辑：更新进度、修改状态、评分、写短评
- [x] 按名称搜索过滤
- [x] "有更新可看"判定逻辑：状态为"在看"且 `totalEpisodes` 存在且 `progress < totalEpisodes`
- [x] 封装并导出 `getAnimeUpdateCount()` 和 `getRecentWatching()` 供首页调用
- **验收**：对照 PRD 第10节"追番记录"5条逐一检查

### 阶段 5：记账模块
- [x] 账户总览卡片渲染 + 新增/编辑/删除账户
- [x] 分类管理（新增/编辑/删除，区分收入/支出类型）
- [x] 流水记录新增弹窗：类型、金额、分类（按类型过滤可选分类）、账户、日期（默认今天）、备注；提交时同步更新账户余额
- [x] 流水列表倒序展示，编辑、删除（删除/编辑时需同步回滚或修正账户余额）
- [x] 本月统计：总收入/总支出/结余计算，分类支出占比列表
- [x] 预算设置（按分类设定月度金额），本月统计区对比"已花/预算"，超支时红色提示
- [x] 封装并导出 `getMonthlyFinanceSummary()` 供首页调用
- **验收**：对照 PRD 第10节"记账"5条逐一检查

### 阶段 6：首页总览（聚合，放在所有模块之后做）
- [x] 顶部今日日程时间轴：调用阶段1封装的 `getTodaySchedule()`，渲染简化版时间轴（含课表+临时+健身计划项），past/current 样式区分
- [x] 今日日程中的训练项同样提供"完成"勾选（复用阶段2的勾选联动，写入 `fitness_plan_done` 并自动打卡）
- [x] 四张摘要卡片：分别调用阶段2-5封装的聚合函数，渲染数值/进度/引导提示
- [x] 所有卡片和日程条目绑定点击跳转到对应模块（复用 router.js 的切换方法）
- [x] 无记录时的引导提示文案与样式
- **验收**：对照 PRD 第10节"首页"5条逐一检查

### 阶段 7：整体联调与最终验收
- [x] 全局走查一遍所有新增/编辑弹窗的二次删除确认是否生效
- [x] 重点走查健身联动：今日日程训练项勾选完成→健身模块自动多一条打卡；取消勾选→打卡与 plan_done 同步移除；重复勾选不产生重复打卡
- [x] 测试刷新页面、关闭重开浏览器、（如条件允许）重启电脑后数据是否保留
- [x] 检查是否存在任何联网请求（浏览器开发者工具 Network 面板确认无请求）
- [ ] 逐条过一遍 PRD 第10节全部验收标准，勾选确认
- [ ] 清理测试数据，正式开始日常使用

---

### 阶段 8（补充迭代）：首页增强 —— 今日待办 / 今日总开销 / 摄入热量圆环
用户反馈在首页"今日日程"时间轴之外，还需要：
- [x] **今日待办**（新模块 `todo.js`）：待办按日期分配（`todo_items: { id, date, title, done, note?, createdAt }`），只显示对应日期的首页「今日待办」卡片；可勾选完成 / 取消、删除（二次确认）、新增（新增时可选日期，默认今天）
- [x] **今日总开销**：首页卡片统计今日支出合计（同步 `finance_records`，仅支出汇总），点击跳转记账模块；无记录时显示引导文案
- [x] **摄入热量圆环**（`Utils.ringSVG` 通用空环组件）：
  - 首页「今日摄入」卡片显示**小圆环**（直径约104px），中心空心显示 `已吃/限额 kcal`
  - 饮食记录模块顶部「今日营养汇总」显示**大圆环**（直径约168px），配蛋白质/碳水/脂肪三项营养素
  - 圆环随记录热量缓慢填充；**超过每日上限（`diet_goal.calories`）时整链变红**，环中心/下方提示"已超限 X kcal"
  - 未设上限时，两处均显示"未设置"引导提示；首页圆环在设上限后、0记录时也显示空环以引导填充
- 技术：`Utils.ringSVG({ size, thickness, pct, over })` 返回 SVG 空环（stroke-dasharray 实现），页签控制大小；超限通过 `over=true` / `pct>100` 判定 → stroke 变红

### 阶段 9（补充迭代）：首页改版 —— 横向时间轴 + 四张小卡片
用户进一步要求调整首页布局，让排版更整齐：
- [x] **时间轴改为横向**：首页顶部「今日日程」从纵向时间轴改为**横向时间轴**（`.h-timeline` 横排，每项为一个小卡，顶部圆点+连线，课程/临时/训练三种标签，训练项保留"已完成"勾选），横向溢出可滚动
- [x] **四张小卡片**：时间轴下方改为**四张等宽小卡片**（`.home-quick-grid`，窄屏自动 2 列）：
  - **今日待办**（`todo.js` 卡片，可勾选/删除/添加，改版后统一用 `sc-head` 结构）
  - **今日摄入**（热量圆环）
  - **今日开销**（今日支出合计，与记账同步）
  - **今日运动**（健身周统计）
- [x] **删除多余卡片**：移除原来的「追番记录」摘要卡与「记账」整卡（`renderTodayFinanceCard` / `renderSummaryCards` 及其 CSS 已删除）；首页仅保留时间轴 + 上述四卡
- 技术：新增 `.h-timeline` / `.ht-item` / `.home-quick-grid` 等 CSS；删除 `.home-top` / `.home-finance-*` 等旧样式
- **验收**：headless Chrome 实测 0 JS 报错；首页横向时间轴展示课程/临时/训练三项；四张小卡片为 今日待办/今日摄入/今日开销/今日运动；追番与旧记账卡已移除；空数据态与有数据态均正常

### 阶段 10（补充迭代）：苹果风格时间轴 + 2×2 卡片 + 日程月历视图
用户进一步反馈：① 时间轴要更贴近苹果日历；② 强调课表要在时间轴体现；③ 首页四卡改为两排更舒展；④ 今日日程部分新增「月历」格式用于整体规划。
- [x] **苹果风格时间轴**：首页横向时间轴从「圆点+连线卡片」改成苹果日历式**事件色块 chip**（`.ht-chip`：白底圆角、无粗边框、左侧 3px 彩色条按类型区分 课程蓝/临时橙/训练绿、内置类型小标签；过去项半透明+删除线，当前项淡蓝高亮；横向可滚动）。日程模块「今日日程」的纵向时间轴（`.ts-item`/`.ts-bar`/`.ts-body`/`.ts-done`）同步套用同款 chip 样式，全站一致。
- [x] **课表在时间轴体现**：首页时间轴与今日日程均复用 `getTodaySchedule()`，课程/临时/训练三源统一按时间排序渲染，课程用蓝色条醒目显示；修正一个导致课表漏掉的 bug——`weekday` 可能以字符串存储，原 `===` 严格比较会漏掉课程，改为 `+c.weekday === +weekday`（Number 统一比较），并在时间轴上按起始时间顺序排列一天。
- [x] **首页四卡 2×2**：`.home-quick-grid` 由 `repeat(4,1fr)` 改为 `repeat(2,1fr)`（固定两排两列），卡片内边距增大，更舒展；今日摄入圆环居中。
- [x] **日程「月历」视图**：日程模块新增第三个页签 `月历`（`scheduleView:'calendar'`，状态 `calYear`/`calMonth`），与「今日日程」「每周课表」并列：
  - 以月为单位的 7 列 × 6 行（42 格）网格，周一为一周之始（与 `weekdayOf` 一致）；标题 `YYYY年M月` + 「← 上一月 / 回今天 / 下一月 →」
  - 每天格子显示日期数字（**今天**实心蓝圆白字；非本月日期置灰 `opacity:.35`），下方 `getTodaySchedule(该日)` 按类型显示**彩色小条**（`cal-bar`，课程蓝/临时橙/训练绿，最多 3 条，超出显示 `+N 更多`）
  - **点击某天 → 跳入该天「今日日程」**（`scheduleDate` 设为该日、`scheduleView='today'`），实现"提前 plan 某天计划"
- 技术：新增 `.ht-chip`/`.ht-bar`/`.ht-tag`、`.ts-bar`/`.ts-body`/`.ts-done`、`.cal-grid`/`.cal-cell`/`.cal-date`/`.cal-bar`/`.cal-more` 等 CSS；`schedule.js` 新增 `renderCalendarView`/`bindCalendarView`（注意月历按钮 id 用 `cal-prev`/`cal-next`/`cal-today`，与绑定选择器一致）
- **验收**：headless Chrome 实测 0 JS 报错；首页 chip 展示课程+临时+训练、课程蓝色条可见；四卡 2 列；日程模块三页签；月历 42 格、今天高亮、今天格内有课程蓝条；点击某天进入当天计划；翻月（上一月/下一月/回今天）正常

### 阶段 11（补充迭代）：健身模块改版 —— 运动消耗圆环 + 训练月历 + 打卡按钮上移 + 弹窗去 ✕
用户针对健身模块提出 4 点调整：
- [x] **弹窗去掉右上角 ✕**：所有新增/编辑弹窗的右上角 ✕ 与底部「取消」重复，统一移除，只保留「取消」
- [x] **打卡添加按钮上移**：健身「打卡记录」页顶部新增「+ 记录训练」按钮，替代右下角 FAB（右下角 + 已归属于记账模块），空态引导文案同步更新
- [x] **训练统计 → 运动消耗卡路里圆环**：健身模块顶部统计替换为运动消耗卡路里圆环（复用 `diet-ring`/`Utils.ringSVG`），设置今日运动目标 `fitness_goal: { calories }`，达成填满、超出变绿并提示「已达成并超出 X kcal」；本周 7 天打卡条保留
- [x] **每周计划 → 训练月历**：`fitness_plan` 由按 weekday 改为**按具体日期** `{ id, date(YYYY-MM-DD), startTime, endTime, parts[], note }`；「训练计划」页签改为**月历视图**（复用 schedule 月历的 `cal-*` 结构，42 格、今天高亮、有计划的日期显示绿色 `cal-bar.workout`，翻月/回今天按钮 `data-act="cal-prev|cal-today|cal-next"`），点击某天弹出该日「新增训练计划」；下方列出本月计划可编辑/删除
- 技术：`getPlanItemsForDay(dateStr)` 由 `p.weekday===weekday` 改为 `p.date===dateStr`；`setPlanDone`/自动打卡仍按 (planId,date) 幂等；`getTodaySchedule`/首页联动不变
- **验收**：headless Chrome 实测 0 JS 报错；打卡页有顶部按钮、无右下角 FAB；圆环显示今日消耗、超目标变绿；训练计划页签为月历、点击某天可新增、当日有绿条；新增计划出现在首页/今日日程时间轴

### 阶段 11b（修复迭代）：健身模块 5 项修复 —— 弹窗、日历名称、tab留存、日期滚动圆环、运动趋势图
用户反馈健身模块的 5 个问题，一次性修复：
- [x] **「记录训练」弹窗修复**：`fitness.js` 与 `finance.js` 都有全局 `openRecordModal`/`deleteRecord`，`finance.js` 后加载覆盖了 fitness 版本，导致点击「+ 记录训练」弹出记账页面。修复：将 fitness 的函数重命名为 `openFitnessRecordModal`/`deleteFitnessRecord`，消除全局冲突。弹窗新增「运动名称」(`exerciseName`) 和「消耗卡路里」(`calories`) 字段，保存到 `fitness_records`
- [x] **日历显示运动名称**：训练计划日历格子从绿色小点改为绿色文字标签（`.cal-bar.fit-label`），显示部位+时间，最多2条，超出显示 `+N 更多`
- [x] **保存计划后留在当前 tab**：添加 `fitnessActiveView` 状态变量，`renderFitness()` 在保存后回到最后活跃的 tab，不再跳回打卡记录
- [x] **日期滚动圆环**：圆环下方周条可点击，选中某天时圆环显示该天消耗 + 目标进度，选中日期高亮（accent 色）
- [x] **新增「运动趋势」tab**：第三个页签，SVG 折线图展示每日消耗卡路里趋势。日视图（最近 14 天）、月视图（按月查看，支持翻月）。折线+面积填充+数据点标注数值
- 技术：新增 `.cal-bar.fit-label` CSS 样式。`renderFitnessTrend()`/`bindFitnessTrend()` 绘制 SVG 折线图
- **验收**：headless Chrome 实测 0 JS 报错；「+ 记录训练」弹窗含运动名称+卡路里字段、标题为「新增打卡」；日历格子显示训练名称；保存后留在训练计划 tab；点周条某天圆环更新；运动趋势 tab 显示日/月折线图，翻月正常

### 阶段 12（补充迭代）：记账流水明细按月筛选
用户反馈：点翻月按钮时，下方「流水明细」始终显示全部月份的流水，应只显示当前所选月份的流水。
- [x] **流水明细按月过滤**：`renderFinanceBody()` 中流水列表按当前 `monthKey` 过滤（`r.date.slice(0,7) === monthKey`，空值安全），排序不变
- [x] **标题标明月份**：「流水明细」→「流水明细（YYYY-MM）」；空态文案改为「本月暂无流水记录，点击右下角 + 记一笔。」
- **验收**：翻上月/下月后流水明细只出现该月记录且标题随月份变化；无流水月份显示空态；上方统计与饼图行为不变

### 阶段 13（补充迭代）：记账月历 + 当日消费页 + 流水图片 + 默认日期修复
- [x] **首页新布局**：统计卡 → 当月消费月历 → 本月流水明细 → 支出趋势折线图 → 账户总览（挪到最后）；饼图抽取为 `buildPieHtml()` 供首页与当日页共用
- [x] **消费月历**：复用 `.cal-grid` 42 格结构（周一开头、非本月置灰、今天高亮），格内红色小字显示当天支出（CNY 口径）；翻月按钮 `data-act="fin-prev|fin-today|fin-next"` 与统计卡共用 `financeMonthOffset`，饼图/月历/流水明细同步切换
- [x] **当日消费页**：点格子进入（整页替换、非弹窗，`finView='day'`/`finDayDate`），左饼图（当日支出分类占比）右列表（收入+支出，收入绿/支出红），FAB 直接记当天一笔，← 返回保留翻月位置
- [x] **默认日期修复**：`defaultRecordDate(presetDate)`——当月→今天，其他月→同号钳制到月末；当日页 FAB 预设该日
- [x] **流水图片**：`finance_records` 新增 `image`(base64)；弹窗选图自动压缩（>800px canvas 缩放转 JPEG 0.75，>8MB 拒绝），可移除；列表/当日页行缩略图，点击放大；`Store.set` 配额失败改为抛出，保存弹窗 try/catch 提示用户
- **验收**：headless Chrome 实测（见阶段 13 验证清单）：卡片顺序、月历 42 格与金额、翻月联动、当日页饼图/列表/FAB、默认日期规则（7月默认7月14日）、图片压缩（900px→≤800px）与移除、返回保留翻月位置，全程 0 JS 报错

### 阶段 14（补充迭代）：当日消费页放大 + 支出趋势图跟随翻月可滑动
- [x] **当日消费页放大**：`buildPieHtml()` 新增 `size` 参数（默认 240），当日页传 340（size>280 图例字号升 14px）；`.fin-day-grid` 改 `1fr 1.35fr` + stretch、卡片内边距加大、行内缩略图 48px
- [x] **支出趋势图重写**：数据窗口以翻月月份为中心（前 24 个月 + 后 12 个月，共 37 月，SVG 宽 `37*56+40`）；`.trend-scroll` 容器（overflow-x:auto + grab 拖拽平移，mousedown 记录起点 + setPointerCapture，不挂 window 监听；触控板左右滑动由 overflow-x 天然支持）；中心月画虚线竖线 + accent 大圆点（该月 0 支出画空心圈），其余月维持红点；渲染后 `scrollLeft` 自动居中；标题「支出趋势（以 YYYY-MM 为中心，可左右拖动）」
- **验收**：headless Chrome 实测：默认标题「以 2026-08 为中心」且 scrollLeft 已居中；翻上月标题变 2026-07 且中心月仍在视口中央；CDP 鼠标拖拽后 scrollLeft 随之变化；当日页饼图 svg 宽 340；首页统计卡饼图仍 240；全程 0 JS 报错

### 阶段 15（新模块）：每日心情记录
用户提出新增模块：每天选一种情绪（六选一 emoji）、记录当天想法碎碎念、情绪日历回顾、首页加心情卡。
- [x] **导航与接入**：index.html 第 7 项「每日心情」（`data-module="mood"`）+ mood.js script（todo.js 之后 home.js 之前）；app.js `Router.register('mood', renderMood)`
- [x] **数据模型**：`mood_records` `{ id, date, mood(六选一 key), note, createdAt }`，**每个日期最多一条**（upsert，点选覆盖）；`Mood` API：getRecords/getByDate/moodInfo/upsert/removeDate（quota 失败 try/catch alert）；`MOODS` 常量：开心😄 伤心😢 焦虑😰 无聊😑 繁忙😫 愤怒😡
- [x] **模块首页**：「今天的心情」卡（6 个 `.mood-item` 点选立即覆盖保存、想法 textarea +「保存想法」随时编辑）+「心情日历」卡（42 格、格内 `.cal-mood` emoji、翻月 `data-act="mood-prev|mood-today|mood-next"`，懒初始化 + 跨年回绕）
- [x] **某天详情页**：日历点某天整页进入（`moodView:'day'`/`moodDate`，← 返回保留翻月位置）；可补记/修改该天情绪与想法；**未来日期显示提示不可记**；「清除该日记录」`Modal.confirm` 二次确认删除；保存/清除后 `refreshMoodView()` 留在详情页
- [x] **首页今日心情卡**：时间轴与 2×2 四卡之间整行卡（`.home-mood-card`，带 `summary-card` 类命中点击代理跳转 mood；显示 emoji + 心情 + 想法第一行，未记录显示引导）
- 技术：`Utils.esc()` 新增转义工具（mood 文本渲染防破坏 HTML）；日历 byDate **遍历全部记录不过滤月份**（置灰格也显示其 emoji，与记账月历刻意不同）
- **验收**：headless Chrome 实测：导航 7 项、首页心情卡+跳转、点选覆盖（仍 1 条）、想法保存/再编辑、日历 42 格 emoji/翻月、点格进详情补记/清除、未来日期提示、返回保留翻月位置、0 JS 报错

### 阶段 16（改版）：每日心情双栏布局（苹果备忘录风）
用户反馈：首页改为日历在左、今日心情在右；视觉参照**苹果备忘录**（先误说微信备忘录，已更正）。
- [x] **双栏布局**：`.mood-split` grid `1.5fr 1fr`（左心情日历 / 右今天的心情），`gap:16px` 等高拉伸；`@media (max-width:960px)` 堆叠为单列（日历在上）；`.mood-split .card { margin-top:0 }` 抵消 `.card + .card` 间距
- [x] **苹果备忘录风**：卡片白底细边（`#e8e6e0`）轻影圆角 12px；日历格微暖灰 `#fafaf8`；今日圈改备忘录黄 `--amber`（scoped 到 `.mood-split`，不影响记账/日程月历的蓝）；情绪选中高亮由 accent 蓝换为备忘录黄（`--amber`/`--amber-soft`，label `#c07a16`）
- [x] **暖白纸面编辑区**：`.mood-paper` 类（背景 `#fffdf6`、`min-height:240px`、`line-height:1.7`、`resize:none`、focus 加深边框）替代 `.field` 包裹；右卡 `.mood-note-card` flex 纵向使纸面撑满与日历等高；右卡标题 sub 改为当天日期 `Utils.dateTitle(today)`（选中状态由高亮本身表达）；详情页 `#mood-day-note` 同步 `.mood-paper`
- [x] **交互零改动**：所有绑定/数据逻辑/首页心情卡不动
- **验收**：headless Chrome 实测：mood-split 两列且右/左 ≈ 1/1.5、左日历右今日、纸面背景 rgb(255,253,246) 且 min-height ≥ 240、选中情绪边框 rgb(240,160,48)、今日圈同为 amber、800px 宽堆叠单列、既有 29 项回归全过、0 JS 报错

### 阶段 17（改版）：点日历日期不跳页，右栏就地切换
用户提出：点日期不用整页跳转，右栏直接变成那天的记录（苹果备忘录「左列表右笔记」交互）。已确认：回今天 = 点今天的格子；未来日期右栏提示不可记；**移除「清除该日记录」按钮**（PRD 同步删需求）；日历当前查看的天琥珀色高亮。
- [x] **右栏就地切换**：删除详情页（renderMoodDayPage/renderMoodDayBody/refreshMoodView/moodView/moodDate），新增 `moodSelDate`（'' = 今天）；右栏按 selDate 渲染（标题「`Utils.dateTitle(selDate)` 的心情」/「今天的心情」+ 日期 sub、空态/选择器/纸面/保存按钮）；未来日期右栏只显示「未来的心情，等那天再来记录吧～」
- [x] **交互**：格子点击 `moodSelDate = date; renderMood()`；picker/保存均对 selDate upsert；`#mood-note-save` 判空绑定（未来日期无按钮）；翻月与右栏选中日互相独立；`Mood.removeDate` API 保留未用
- [x] **样式**：`.mood-split .cal-cell.sel` 琥珀色高亮（浅黄底 + inset 2px 环，可与今日圆圈叠加）
- [x] **需求变更同步**：PRD 5.6 删除「可清除该天记录（二次确认）」，§10 验收同步改
- **验收**：headless Chrome 实测：点 08-05 不跳页（无「← 返回」）、右栏标题含日期、picker 预填 happy、换 anxious 就地保存；右栏无清除按钮；.cal-cell.sel 仅所选格且环含 rgb(240,160,48)；点今天格子回「今天的心情」；点未来 08-20 右栏提示且无 picker/纸面；翻月后右栏仍停留选中天；其余回归全过、0 JS 报错

### 阶段 18（改版）：全站主题切换 —— 苹果白备忘录 / 苹果夜间黑 / Notion
用户提出：保持排版与功能，只改配色与卡片质感（苹果式设计），首页右上角加设置按钮切换三套风格，选择需本地持久化。已确认：Notion 强调色浅蓝 #2383E2；夜间黑底 + 深灰卡片分层（iOS 深色）；圆角/阴影/按钮质感随主题变。
- [x] **主题架构**：`:root` 扩展语义变量（`--on-accent`/`--field-bg`/`--chip-bg`/`--modal-mask`/`--hairline`/`--amber-text`/`--hover-shadow`/`--accent-hover`/`--radius-btn`/备忘录纸感组/侧栏组）；`data-theme` 挂在 `<html>`；新建 `js/theme.js`（`THEMES` 三 key + `Theme.apply`/`menuHtml`，脚本尾部自执行，utils.js 后加载）；index.html `<head>` 防闪白内联脚本
- [x] **三套主题值**：`apple-light` = 现状色值（保持原观感）；`apple-dark` = 黑底 #000 / 卡片 #1c1c1e / 输入 #2c2c2e / accent #0a84ff；`notion` = 白底暖灰 / 圆角 6px / 无阴影 / 按钮浅灰底黑字（primary 仍 #2383e2 白字）
- [x] **质感随主题**：卡片/弹窗/日历格圆角、阴影、按钮、心情纸面全部走 var()；Notion 主题块内按钮覆写（`.btn` 浅灰底黑字无边框）
- [x] **JS 颜色替换**：SVG `stroke="#fff"`→`stroke="var(--panel)"`（finance×2/diet/fitness 共 4 处）、`color:#fff`→`var(--on-accent)`（anime 徽章、fitness 周条）、fitness tooltip 内联阴影→`var(--shadow)`、finance 饼图调色板去重 `#9b59b6`（与 var(--purple) 重复）
- [x] **首页设置按钮**：page-head 右上 `#theme-btn`（⚙️ 主题）+ 下拉 `.theme-menu`（色点+名称+当前 ✓）；document 级委托绑定（home.js 加载时挂一次）：点按钮开合、点项应用+刷新菜单+收起、点外部/Esc 收起
- **验收**：headless Chrome 实测：新 profile 默认 apple-light 且 body bg rgb(244,245,247)；切苹果黑 → data-theme=apple-dark、body rgb(0,0,0)、.card rgb(28,28,30)、mood 纸面 rgb(38,38,42)；**刷新后仍 apple-dark**（持久化+FOUC）；切 Notion → body 白、.card 圆角 6px、nav-active bg rgb(233,233,231) 文字 rgb(55,53,47)、.btn.primary rgb(35,131,226)；切回苹果白恢复正常；mood-test 40 项 + fin-v2-test 48 项回归全过、0 JS 报错

### 阶段 19（微调）：页面标题字号增大，首页标题更醒目
用户提出：首页总览字体调大并与别的区分开一点点，所有界面标题都大一点。
- [x] `.page-title` 全局 20px → **24px**（所有模块主页与详情页返回行同尺寸）
- [x] 首页标题加 `.page-title-home` 类：**28px + 字重 800**，与其他页标题区分
- **验收**：headless Chrome 实测：首页 28px/800；6 个模块标题均 24px；0 JS 报错

### 阶段 20（修复）：健身模块两处问题 —— 趋势 tab 崩溃 + 筛选行按钮挤标签
用户反馈：健身打卡里「图和字有点重叠」（后确认：筛选标签与按钮挤得太近）。排查中发现并修复：
- [x] **运动趋势 tab 崩溃**：fitness.js 与 finance.js 顶层函数重名 `renderTrendChart`（finance 后加载覆盖全局）→ 点趋势 tab 抛 `body.insertAdjacentHTML is not a function`、内容不切换。fitness 版改名 `renderFitTrendChart`（定义 + 2 调用处）
- [x] **筛选行布局**：部位筛选 chips 与「+ 新增部位 / + 记录训练」按钮原在同一 flex 流中，标签多时按钮被挤进换行中间。改为左右两组：左组 chips 自己换行（flex:1;min-width:0），右组按钮固定贴右（flex-shrink:0），组间距 14px
- **验收**：headless Chrome 实测：700/800/1000px 下按钮组与标签区无交叠、右缘无溢出；点趋势 tab 渲染出 SVG + 数据圆点且 tab 激活态正确；筛选/弹窗/月历/年视图正常；13/13 + mood 40/40 + fin 47/47 回归全过、0 JS 报错

### 阶段 21：苹果白主题换色 —— 用户参考图莫兰迪配色
用户提供参考 PDF（黑底照片拼图），要求苹果白主题改成图中莫兰迪低饱和自然色系，简约、白色底色保持、其余全改。已与用户确认 12 色 + 三个拍板项（黑字白底 / 强调色石板蓝 #6B7984 / 红琥珀用加深衍生色 / 侧栏淡鼠尾草）：
- [x] `:root` 苹果白整组换值：bg 雾白 #f3f7f8、面板白保持、边框淡鼠尾草 #d3d6c5、正文柔和黑 #1d1d1f、次级灰蓝 #8795a0、accent 石板蓝 #6b7984（hover 深橄榄 #5d624c、soft 天青 #d3e4eb）、green 橄榄 #868e76（soft #d3d6c5）、red 灰玫瑰 #a57e7c（soft 灰粉 #ddd1cf）、amber 暖沙深 #8f7d57（soft 暖沙 #e1dbcb、amber-text 同深沙）、purple 灰绿 #9ca089、侧栏 #d3d6c5、纸面 #e1dbcb；发丝线/侧栏线改橄榄调 rgba
- [x] `--amber` 从备忘录黄改为**深沙 #8f7d57**（保证星级/色条/今日圈可见），浅沙 #e1dbcb 仍作选中底色；`.mood-split .cal-cell.today .cal-date` 补 `color: var(--on-accent)` 白字
- [x] theme.js 苹果白圆点 #4f6ef7 → #6b7984；finance.js 饼图 4 个裸 hex 换为莫兰迪低饱和分类色 #c9a36b/#7fa39c/#8fa67e/#b98c8c
- **验收**：见阶段 21 测试（theme-morandi-test 色值断言 + mood/fin/fit 回归）

### 阶段 22（微调）：苹果白全站去绿 → 暖米色系
用户看过实际效果后反馈「不要绿色的，改成暖米色的」。已确认：全站所有绿色调都换（含侧栏/描边的淡鼠尾草），状态色用中暖米 #C4A97C（比深沙琥珀浅、保持区分）：
- [x] `--green` 橄榄 #868e76 → **中暖米 #c4a97c**；`--green-soft` → 浅暖米 #f0e8d5；`--border`/`--mood-card-border`/`--paper-border` 淡鼠尾草 → 暖米 #e5dcc6；`--sidebar-bg` → 暖米 #eae2d0；`--accent-hover` 深橄榄 → 暖棕 #8c7448；`--purple` 灰绿 → 暖米灰 #c9b28a；发丝线/侧栏线改暖棕调 rgba(140,116,72,·)
- [x] 暖米底上的白字改深字：anime「有更新可看」徽章 `var(--on-accent)`→`var(--text)`；fitness 训练月历已训日格文字 `isSelected?on-accent:trained?text:inherit`
- [x] finance 饼图分类色去绿：#8fa67e→#b89f73、#7fa39c→#a98f77
- **验收**：theme-morandi-test 断言更新后全过 + mood/fin/fit/theme 回归全绿

### 阶段 23（微调）：苹果白全站去冷灰/蓝灰 → 暖色
用户反馈「把灰绿色也换成暖色的」，经确认「所有的灰色都换成别的」且「石板蓝也要换」：苹果白里所有雾白/灰蓝文字/天青浅底/石板蓝强调这类冷灰蓝调全部换暖，全站无冷色（仅黑字白底 + 暖米/暖沙/暖棕点缀）：
- [x] `--accent` 石板蓝 #6b7984 → **暖棕 #8c7448**；`--accent-hover` → 深暖棕 #6e5a38；`--accent-soft` 天青 #d3e4eb → 浅暖米 #ece1cb
- [x] `--text-dim`/`--sidebar-dim` 灰蓝 #8795a0 → 暖灰棕 #9a8c78；`--paper-focus-border` → #8c7448
- [x] `--bg`/`--cal-cell-bg` 雾白 #f3f7f8 → 暖米白 #f7f3e9；`--nav-hover-bg` → 暖棕调 rgba(140,116,72,.14)
- [x] 冷影/遮罩换暖：`--shadow`/`--shadow-lift`/`--mood-card-shadow` rgba(20,28,50,·)→rgba(62,48,30,·)；`--modal-mask`→rgba(40,30,18,.45)
- [x] theme.js 苹果白圆点 #6b7984 → #8c7448；finance 饼图 `var(--accent)` 自动跟随暖棕
- [x] 主题显示名由「苹果白 · 备忘录」更名「暖米色」（theme.js label + PRD 主题名列表）
- **验收**：theme-morandi-test 断言更新后全过 + theme/mood/fin/fit 回归全绿

### 阶段 24（微调）：苹果黑主题配色微调（仅 apple-dark，浅色/Notion 不动）
用户反馈苹果黑主题 5 处刺眼/不协调颜色，要求只在苹果黑主题内调整：
- [x] 健身日期「亮绿 → 温和绿」：暗色 `--green` #30d158 → **#34d399**（温和翡翠绿），`--green-soft` 配套 rgba(52,211,153,.16)；覆盖「训练月历计划📋标签 + 7 天打卡条已训练整格」两处（蓝 `--accent` 不动）
- [x] 记账「支出/收入金额 → 白」：暗色 `.money-in`/`.money-out`/`.money-total` 文字变白（含顶部大额总额）；finance.js 顶部总额内联 `color:var(--red)` 改 `.money-total` class（浅色仍红）
- [x] 记账日历「支出 → 蓝底」：暗色 `.cal-exp` 由红字改蓝底蓝字小徽章（同健身「记录✅」标签）
- [x] 追番排名前三「浅黄底 → 黑底」：暗色 `.rank-top3` 背景由 `--amber-soft` 改 `var(--panel)`，保留琥珀边框/描边环
- [x] 心情日历「今日边框蓝 → 黄」：暗色 `.mood-split .cal-cell.today` 边框 `var(--accent)` → `var(--amber)`（今日圈/选中本就黄，不动）
- **验收**：dark-fix-test 18/18 全过（含暖米色未污染复检）+ theme/morandi/mood/fin/fit 回归全绿

### 阶段 25（微调）：Notion 更名苹果白 + 周条白字 + 追番 FAB 泄漏修复 + 取消排球清理
用户一条消息 + 四条追加，共 8 项需求；其中 5 项（记账 + / 日程 + / 健身 + / 首页 + / 心情 +）为同一根因（追番 FAB 跨模块残留）：
- [x] **Notion 健身周条白字**：7 天打卡条已训练日文字新增语义变量 `--fit-trained-text`（`:root` 沿用 `var(--text)`，notion 覆盖 `#ffffff`），fitness.js 周条三元 `var(--text)` → `var(--fit-trained-text)`
- [x] **Notion 更名「苹果白」**：theme.js `label: 'Notion · 笔记'` → `'苹果白'`（+注释），PRD 主题名列表同步
- [x] **追番 FAB 泄漏修复**（修记账 + 不响应 / 日程 + 不响应，删健身/首页/心情的冗余 +）：`ensureAnimeFab()` 上移到 `renderAnime()` 顶部，`Router.go` 切到非追番模块时移除 `#anime-add`（原挂 `#app` 且从不移除，遮挡记账/日程 FAB 并残留到无关页面右下角）
- [x] **取消「强制清理排球少年」**：`renderAnimeRank` 里 filter + `Store.set` + ranking.notes 清理三处删除（保留按 name 去重与失效排名清理）
- **验收**：stage25-test 全过 + theme/morandi/mood/fin/fit 回归全绿

### 阶段 26（修复）：追番新增「已看完」作品不显示卡片 —— 评分越界导致星级渲染崩溃
用户报告新增番剧时状态选「已看完」不显示任何卡片。根因**不是状态**而是评分：卡片星级 `'★'.repeat(i.rating)`+`'☆'.repeat(10-i.rating)`，评分输入框 `type="number" max="10"` 但保存直接读 `.value` 不校验，用户填 >10（如按 100 分制填「85」）时 `'☆'.repeat(负数)` 抛 `RangeError`，发生在 renderAnimeCards 的 forEach、早于 `body.innerHTML` 赋值 → `#anime-body` 空、0 卡片、界面无提示（报错只在 console）。「已看完」作品最常打分故误归因于状态。
- [x] **保存校验评分 1-10**：`renderAnimeDetail` 保存处理器取 `ratingVal`，越界 `alert('评分范围是 1-10')` 拦截；`saved.rating` 复用已校验值
- [x] **渲染星级钳制**：`renderAnimeCards` 里 `const r = Math.min(10, Math.max(1, Math.round(Number(i.rating)||0)))`，星级与「r分」都用 r，防历史脏数据再崩溃
- [x] **FAB 重置全部筛选**：`ensureAnimeFab` onclick 新增前清空 `animeFilter`/`animeTypeFilter`/`animeRatingFilter`/`animeSearch`（原只重置状态，类型/评分/搜索残留会隐藏新项）
- **验收**：stage26-test 全过 + stage25-test / theme-test 回归全绿

### 阶段 27（微调）：首页「今日运动」卡改为当日消耗量圆环
用户要求首页「今日运动」卡不再显示「本周训练天数」，改为显示当日运动消耗卡路里的圆环（与健身模块顶部圆环、首页「今日摄入」卡同款）。
- [x] **Fitness 新增 `getDayCalories(dateStr)`**：某日所有打卡记录 `calories` 之和，供首页复用
- [x] **首页今日运动卡重写**（home.js `renderFitnessQuickCard`）：改 `summary-card-ring` 居中圆环，`dayCal` 居中大数字、`/ goalCal kcal`（有目标时）或 `kcal`（无目标），圆环进度 `dayCal/goalCal`、超目标变绿（`var(--green)`）；无目标也无消耗时显示空态引导
- [x] **PRD 同步**：首页结构「今日运动」由「本周训练天数、最近一次训练」改为「当日消耗卡路里圆环（当日消耗 / 目标）」
- **验收**：stage27-test 全过 + stage26-test / stage25-test / theme-test 回归全绿

### 阶段 28（微调）：首页「今日开销」与「今日运动」卡对调位置
用户要求首页四卡中「今日开销」与「今日运动」换位。原顺序 今日待办 → 今日摄入 → 今日开销 → 今日运动，改为 今日待办 → 今日摄入 → 今日运动 → 今日开销。
- [x] **home.js**：`renderHome` 四卡渲染顺序中 `renderExpenseQuickCard()` 与 `renderFitnessQuickCard()` 对调（仅改调用顺序，无逻辑变化）
- [x] **PRD 同步**：首页结构四卡顺序与验收清单顺序同步对调
- **验收**：DOM 顺序断言 + 回归全绿

### 阶段 29（微调）：首页四小卡标题与今日开销内部字体放大
用户要求首页四小卡标题字体大一点、今日开销卡内部字体也大一点。
- [x] **style.css**：`.sc-main` 24px→28px（今日开销金额，`.sc-main` 仅该卡用）；新增 `.home-quick-grid .summary-card .sc-head { font-size:15px }`（四小卡标题 13→15px，scoped 不误伤今日心情标题）；新增 `.summary-card[data-module="finance"] .sc-sub { font-size:14px }`（今日开销副文案 12→14px）
- **验收**：stage29-test 全过（字号断言 + 今日心情标题仍 13px 未误伤）

### 阶段 30（功能）：自定义主题编辑器 —— 完整主题风格颜色自定义
用户要求「自定义主题风格颜色」，经方案询问选定「完整主题编辑器」：面板逐项调核心颜色，保存为「我的主题」并持久化。
- [x] **数据模型**：`app_theme` 允许值扩展 `'custom'`；新增 `app_custom_theme` = `{ base: 'apple-light'|'apple-dark'|'notion', colors: { '--bg'…'--accent' 6 核心 + '--accent-hover'/'--accent-soft'/'--on-accent' 3 派生 + base≠notion 时的 '--nav-active-text' } }`
- [x] **应用机制**：`<html data-theme>` 设为 base（未编辑次级变量取自 base 块）+ 内联 `setProperty` 覆盖 colors（内联优先级高于样式表）；`--nav-active-bg: var(--accent)` 随 accent 覆盖自动跟随
- [x] **theme.js**：新增颜色工具（hexToRgb/rgbToHex/luminance/darken/contrastOn/toHex，全挂 Theme 对象不占全局名）；`apply(key)` 支持 custom（读 app_custom_theme 设 base + 内联覆盖，非 custom 先 clearCustomOverrides）；`computeColors(base, six)` 保存时一次算派生色（accent-hover ×0.82 / accent-soft rgba(·,0.14) / on-accent 亮度≥0.5 深字否则白字 / nav-active-text 仅 base≠notion）；`previewCustom` 实时预览（不改 key/不落库）；`openEditor` 弹 Modal（底色三 chip + 6 行颜色+hex 双向同步 + 恢复默认）；`menuHtml` 追加分隔线 +「我的主题」项（已保存时）+「🎨 自定义主题…」入口
- [x] **index.html 防闪白**：head 内联脚本读 app_theme 若为 custom 再读 app_custom_theme，设 base + 逐项 setProperty，打开瞬间无闪白
- [x] **home.js**：`bindThemeMenu` 委托新增 `data-act="theme-custom"` 分支（收起菜单 + `Theme.openEditor()`），放在 `.theme-item` 分支前（编辑器项无 data-theme-key）
- [x] **style.css**：新增 `.theme-sep`/`.theme-dot-rainbow`/编辑器行与底色 chip 样式（阶段 30 块）
- **验收**：stage30-test 全过（持久化+无闪白 / 编辑器保存 / 取消还原 / 恢复默认 / base=notion 不覆盖 nav）+ theme-test 回归全绿

### 阶段 31（功能）：扩展自定义主题编辑器 —— 侧栏、语义色、心情纸面等全面可自定义
用户反馈「侧栏也要可以改颜色，几乎每个卡片都要有很高的自由度」。把可编辑主色从 6 个扩展到 22 个（分组），软色/对比色统一派生。
- [x] **可编辑主色 22 个**（`THEME_EDITABLE_GROUPS` 5 组，均为三底色主题中 hex）：基础与卡片 7（bg/panel/border/text/text-dim/field-bg/chip-bg）、强调色 1（accent）、语义色 4（green/red/amber/purple）、侧栏 3（sidebar-bg/text/dim）、心情纸面与日历 7（paper-bg/border/focus-bg/focus-border、mood-card-bg/border、cal-cell-bg）
- [x] **派生色 8 个**（`computeColors` 保存时一次算好）：accent-hover ×0.82、accent-soft/green-soft/red-soft/amber-soft = rgba(主色,0.14)、on-accent 对比、nav-active-text 仅 base≠notion、amber-text=amber
- [x] **不改**：nav-active-bg（light/dark=var(--accent) 自动跟随；notion 浅灰保持）、fit-trained-text、sidebar-line/nav-hover-bg/hairline/modal-mask（rgba 保持 base）、各 shadow、radius 尺寸
- [x] **notion 主按钮硬编码修正**：`.btn.primary` 的 #2383e2/#ffffff/#1a73c8 → var(--accent)/var(--on-accent)/var(--accent-hover)（默认 notion 无视觉变化，改后自定义强调色在 notion 底也作用于主按钮）
- **验收**：stage31-test 全过（5 组 22 行 / 侧栏与语义色落库 / 派生断言 / notion 无 nav + 主按钮跟随 accent）+ stage30-test（更新 6→22 行）/ theme-test 回归全绿

### 阶段 32（部署）：可分享、可安装的网页 App（PWA）+ GitHub Pages 托管
用户要把程序变成"真正的 app"（先适配电脑）、分享给朋友。已确认：形态=网站+可安装 PWA；数据=各用各的（无后端，每人浏览器 localStorage 各自独立）；现有数据=重新开始（不做迁移/导出导入）。
- [x] **新增 `manifest.json`**：name「我的生活」、`start_url`/`scope` 用 `./`（相对，兼容 GitHub Pages 子路径）、`display=standalone`、`background_color=#f7f3e9`、`theme_color=#8c7448`、icons 192/512(any) + 512(maskable)。用 `.json` 而非 `.webmanifest`（GitHub Pages 对 `.json` 的 MIME 稳定为 application/json）
- [x] **新增 `sw.js`**：`CACHE='my-life-v1'`，install 预缓存全部同源静态文件（`./`、index、css、manifest、js/*、js/modules/*、icons/*）+ skipWaiting；activate 清旧缓存 + claim；fetch 仅同源 GET——导航 network-first（回退缓存首页）、静态资源 cache-first（未命中联网回填）；跨域（记账汇率 API）一律放行不缓存；改版递增 CACHE 版本号
- [x] **新增 `js/sw-register.js`**：仅安全上下文注册 `./sw.js`（https 或 localhost/127.0.0.1），file:// 双击自动跳过不报错
- [x] **新增图标**：`icons/icon.svg`（暖棕渐变圆角方 + 白色小房子）+ headless Chrome 栅格化出 `icon-192/512/180.png`（svg 兼作 favicon）
- [x] **index.html**：head 增补 description、theme-color、manifest、svg favicon + png 兜底、apple-touch-icon；末尾加 `<script src="js/sw-register.js">`；不改动任何现有脚本/加载顺序/防闪白内联脚本
- [x] **部署**：仓库已公开，`gh api` 启用 GitHub Pages（source=main root），push 后访问 `https://td-318.github.io/My-life-app/`
- **验收**：本地 HTTP 冒烟（manifest 可解析、SW 注册并激活、theme-color、图标 200、0 报错）+ 上线后 URL 200 且 manifest.json 以 application/json 返回

### 阶段 33（移动端）：响应式适配 + 汉堡抽屉导航
用户要求「变成可以在手机上观看的格式」。已确认：手机导航=汉堡抽屉（顶部栏 + ☰ 滑出左侧 7 项侧栏）；范围=一次响应式改造（手机上「能用、不溢出、可点」），不重写逻辑、不改数据模型、不新增后端，数据仍各用各的 localStorage。
- [x] **index.html**：`#app` 前新增 `.topbar`（`#menu-btn` ☰ + `.topbar-title`「我的生活」）、`#app` 后新增 `.drawer-mask#drawerMask`；不动现有 `.sidebar` 结构、`.nav-item`、脚本加载顺序、防闪白内联脚本
- [x] **js/router.js**：新增 `toggleDrawer()`/`closeDrawer()`；`#menu-btn` click 切换 `.open`+遮罩、`#drawerMask` click 收起；`.nav-item` click 里 `go()` 后追加 `closeDrawer()`（桌面这些元素 display:none，无副作用）
- [x] **css/style.css**：末尾「阶段 33」块新增 `@media (max-width:768px)`——`.topbar` 显示（fixed 52px）、`.sidebar` 改 fixed off-canvas 抽屉（translateX(-100%)→.open 滑出 260px）、`.drawer-mask` 遮罩、`.main{padding:64px 16px 88px}`、`.home-quick-grid` 单列、`.cal-grid` 收窄（格 min-height 54px、字号下调）、`.week-scroll` 横向滚动 + `.week-grid{min-width:640px}`、`.diet-summary-top`/`.stat-row`/`.date-nav`/`.modal-foot`/`.field-row` flex-wrap、`.search` 占满、触控目标 ≥40px、`.trend-scroll` touch-action pan-x、`.pie`/`.ring` max-width:100%；另加 `@media (hover:none)`——`.ts-edit`/`.todo-del`/`.acc-pwd` 常显
- [x] **js/modules/finance.js**：`buildPieHtml` 的 `<svg>` 加 `class="pie"`（1 行），当日 340px 饼图不再撑破屏
- [x] **js/modules/anime.js**：筛选行内联样式加 `flex-wrap:wrap`
- [x] **js/modules/schedule.js**：周课表外包 `<div class="week-scroll">`（窄屏横向滚动）
- [x] **sw.js**：`CACHE='my-life-v1'` → `'my-life-v2'`（cache-first 静态资源，不改版本号已装 PWA 拿旧样式）
- **验收**：headless Chrome 390×844 移动视口冒烟（顶栏可见、抽屉开/关/跳转收起、无横向溢出、饼图不撑破、0 报错）+ 桌面 ≥1200px 回归全绿
- **不在本次范围**：移动端完整重设计/原生 App、数据导出导入、anime 拖拽排序触摸重构、finance 趋势 grab 拖拽

---

## 五、开发顺序说明（为什么这样排）

1. **先骨架后模块**：导航、日期、存储、弹窗是所有模块的公共依赖，必须先行
2. **日程课表排第一**：首页强依赖"今日日程"数据，且课表模块本身也是相对独立、无跨模块依赖的功能，适合打头
3. **健身→饮食→追番→记账**：按 PRD 中列出的顺序推进。注意：**健身模块依赖于日程课表已定义的 `getTodaySchedule` 合并逻辑**（训练项要并入今日日程），故健身必须在日程课表之后实现；其余模块无依赖，可以并行调整顺序，但建议按此顺序保证心智负担最小
4. **首页放最后**：首页是纯聚合层，必须等被聚合的模块都有数据结构和查询函数后才能开发，避免返工
5. **联调放最末**：所有功能就绪后统一做数据持久化和无网络化的最终检查

---

## 六、后续可选的迭代方向（不在本次v1范围内，仅供参考）

- 数据导出/导入（JSON 文件备份与恢复）
- 课表可视化美化、更丰富的图表（饼图/柱状图）
- 食物营养库、健身动作库
- 记账账户间转账
- 系统级提醒通知

---

*本计划基于 `PRD.md` v1.0 制定。开发过程中如需调整范围或数据结构，应先同步更新 PRD 与本文档，再进行代码修改。*
