# 项目 CLAUDE.md — 个人工作生活管理 App

本地静态单页应用。进入本项目时，**不要依赖任何一份会过期的记忆快照**，而是从以下"源头"实时重构当前状态：

## 一、状态入口（实时刷新）
1. **需求** → 读 `PRD.md`（产品需求 v1.0，含全部 7 模块与交互规则）
2. **实现计划与当前进度** → 读 `DEV_PLAN.md`（各阶段勾选状态即当前进度）
3. **最近的改动与提交记录** → 运行 `git log --oneline -15`（本地仓库，main 分支，身份 `daiya` / `daiya@local`）
4. **代码真实结构** → 直接读 `index.html` + `js/` + `css/`

## 二、跨会话续写同步规则（用户硬性要求）
- 每次改**代码或文档**后，**同一轮里**同步更新对应文件：
  - 改代码 → 更新 `DEV_PLAN.md` 对应阶段勾选
  - 涉及数据结构/模块行为/跨模块联动/需求决定 → 同步更新项目记忆 `my-life-app` 与索引 `MEMORY.md`
- 若某改动让记忆中的某段描述过时 → 顺手修正或删除该段，不留过期信息

## 三、本项目的"不变量"关键点（这些从源码/PRD 不易立即推出，需记忆）
- **运行方式**：用户明确拍板"纯双击打开"，不用本地服务器，不用构建；阶段 32 起可**额外**部署为静态网站（GitHub Pages）并安装为 PWA——file:// 双击仍照常可用（SW 在 file:// 下自动跳过），托管为增量而非替代
- **唯一跨模块联动**：健身计划 `fitness_plan`（**date**/起止/parts，**按具体日期而非 weekday**）并入今日日程 `getTodaySchedule()` 时间轴（schedule.js 三来源合并：周课表 + 临时事项 + 健身计划）
- 时间轴上训练项可勾"完成"，`Fitness.setPlanDone()` → 写 `fitness_plan_done` + 自动生成 `fitness_records`(source:'auto')，以 (planId,date) 幂等
- **健身计划是日期制**：`fitness_plan` 记录 `{ date: 'YYYY-MM-DD', ... }`（用户已弃用每周 weekday 计划，改用「训练月历」点某天添加），`getPlanItemsForDay(dateStr)` 用 `p.date === dateStr` 匹配
- **联动注意**：`schedule_weekly.weekday` 可能存为字符串或数字，`getTodaySchedule` 必须用 `+c.weekday === +weekday`（Number 统一比较），用 `===` 会漏课
- 阶段 8/9 首页增强：苹果风格 chip 时间轴 + 2×2 四卡（今日待办/今日摄入/今日开销/今日运动）；阶段 10：日程模块新增"月历"页签（`scheduleView:'calendar'`，`calYear`/`calMonth`，点日期进当日）；月历翻月按钮 id 为 `cal-prev`/`cal-next`/`cal-today`（kebab-case），须与 `bindCalendarView` 选择器一致
- 阶段 12：记账「流水明细」按 `financeMonthOffset` 所选月份过滤（`r.date.slice(0,7) === monthKey`），标题显示「流水明细（YYYY-MM）」，空态文案「本月暂无流水记录」；翻月按钮与上方统计/饼图共用同一 `monthKey`
- 阶段 13：记账首页顺序=统计卡(饼图) → 消费月历(42格，格内红色 ¥金额) → 流水明细 → 支出趋势 → 账户总览；月历与统计卡翻月按钮共用 `data-act="fin-prev|fin-today|fin-next"`；点格子进「当日消费页」（`finView:'day'`+`finDayDate`，左饼图右列表，FAB 预设该日，← 返回保留翻月位置）；新增流水默认日期规则：当月→今天，其他月→同号钳制到月末；流水图片 `image`(base64) 压缩规则：最长边>800px 转 JPEG(0.75)，>8MB 拒绝；`Store.set` 配额失败会抛出（finance 保存时 try/catch 提示用户）
- 阶段 14：当日消费页放大（`buildPieHtml` size 参数，当日页 340 / 首页 240，>280 图例字号 14px；`.fin-day-grid` 1fr/1.35fr stretch、缩略图 48px）；支出趋势图以翻月月份为中心（±24/+12 共 37 月，SVG 宽 `37*56+40`），`.trend-scroll` 容器（overflow-x:auto+grab，mousedown+setPointerCapture 拖拽改 scrollLeft，不挂 window 监听），中心月虚线竖线+accent 大圆点（0 支出画空心圈），渲染后 scrollLeft 自动居中；标题「支出趋势（以 YYYY-MM 为中心，可左右拖动）」
- 阶段 15：每日心情模块（第 7 导航项 `data-module="mood"`，mood.js 在 todo.js 后 home.js 前加载）；`mood_records` **每日最多一条**（upsert 点选覆盖）；`MOODS` 常量六选一 key/emoji：happy😄 sad😢 anxious😰 bored😑 busy😫 angry😡；**未来日期不可记**（右栏提示）；日历格 emoji **遍历全部记录不过滤月份**（置灰格也显示，与记账月历不同）；首页时间轴与 2×2 四卡之间有整行「今日心情」卡（必须带 `summary-card` 类才能命中 home.js 点击代理）；`Utils.esc()` 为 mood 文本渲染新增
- 阶段 16：心情模块首页双栏（`.mood-split` 1.5fr/1fr 左心情日历右今天的心情，960px 以下堆叠）；苹果备忘录风：选中情绪与今日圈为备忘录黄 `--amber`（`.mood-item.selected` 全局 + `.mood-split .cal-cell.today .cal-date` scoped，不污染其他月历的蓝）、想法区为暖白纸面 `.mood-paper`（flex:1 撑满右栏与日历等高）；`.mood-split .card { margin-top:0 }` 抵消 `.card + .card` 间距
- 阶段 17：点日历格子**不跳页**，右栏就地切换为那天的记录（`moodSelDate` 状态，'' = 今天，详情页已整体删除）；回今天 = 点日历里今天的格子（无按钮）；未来日期右栏只显示「未来的心情…」提示、无选择器/纸面/保存按钮；「清除该日记录」UI 已移除（`Mood.removeDate` API 保留未用，PRD 同步删了清除需求）；`.cal-cell.sel` 琥珀色高亮（浅黄底 + inset 环）可与今日圆圈叠加；右栏标题：今天 =「今天的心情」+ 日期 sub，其他天 =「`Utils.dateTitle(selDate)` 的心情」；翻月与右栏选中日互相独立
- 阶段 18：全站主题切换。`THEMES` 三 key：`apple-light`（默认，=现状色值）/ `apple-dark` / `notion`；`data-theme` 挂在 `<html>`，三套变量分别定义在 style.css 的 `:root` 与 `:root[data-theme='apple-dark'|'notion']` 块；index.html `<head>` 有防闪白内联脚本（读 `app_theme` 先挂属性）；`js/theme.js` 在 utils.js 后加载、脚本尾部自执行 `Theme.init()`；主题菜单（⚙️ 按钮 + `.theme-menu`）**仅在首页** page-head 右上角，document 级委托绑定在 home.js 加载时挂一次；JS 侧颜色全是 `var(--xxx)` 字符串、无颜色判断（finance 饼图 4 个裸 hex 为图表分类色，深浅底均可用）
- 阶段 20 教训：**所有模块脚本共享全局作用域**（经典 script 非 module），顶层函数名必须全站唯一——fitness 与 finance 曾同时定义 `renderTrendChart`，后加载者（finance）覆盖全局，导致健身「运动趋势」tab 点击崩溃（内容不切换）。健身版已改名 `renderFitTrendChart`；新增顶层函数前先 grep 全 js/ 查重
- 阶段 21：苹果白=莫兰迪低饱和配色（取自用户参考图 12 色）：黑字白底为主体（text #1d1d1f 柔和黑）、accent #6b7984 石板蓝（hover 曾 #5d624c，阶段 22 改 #8c7448）、red #a57e7c 灰玫瑰（soft #ddd1cf）、**--amber 与 --amber-text 同值深沙 #8f7d57**（soft 暖沙 #e1dbcb，仅作选中底色；星级/色条/今日圈用深沙保证可见）、paper #e1dbcb；`.mood-split .cal-cell.today .cal-date` 因底变深沙补了白字 `color: var(--on-accent)`；theme.js 苹果白圆点 #6b7984。apple-dark/notion 两块不变
- 阶段 22：用户拍板**全站去绿换暖米**。green #868e76→中暖米 #c4a97c（soft #f0e8d5）、border/mood-card-border/paper-border→暖米 #e5dcc6、sidebar→暖米 #eae2d0、accent-hover→暖棕 #8c7448、purple→暖米灰 #c9b28a、hairline/sidebar-line 改暖棕调；finance 饼图 #8fa67e→#b89f73、#7fa39c→#a98f77；**暖米底上的白字改深字**：anime「有更新可看」徽章与 fitness 训练月历已训日格文字（`isSelected ? var(--on-accent) : (trained ? var(--text) : 'inherit')`），因 #c4a97c 上白字对比不足 2.3:1
- 阶段 23：用户拍板**全站去冷灰/蓝灰换暖**（「所有灰色换别的」+「石板蓝也要换」）。accent 石板蓝 #6b7984→暖棕 #8c7448（accent-hover→深暖棕 #6e5a38）、accent-soft 天青 #d3e4eb→浅暖米 #ece1cb、text-dim/sidebar-dim 灰蓝 #8795a0→暖灰棕 #9a8c78、bg/cal-cell 雾白 #f3f7f8→暖米白 #f7f3e9、paper-focus-border→#8c7448、nav-hover→暖棕调、阴影 rgba(20,28,50,·)/遮罩 rgba(15,20,35,·) 全换暖棕调；theme.js 苹果白圆点 #8c7448；apple-dark/notion 不动；主题显示名由「苹果白 · 备忘录」更名「暖米色」
- 阶段 24：苹果黑主题配色微调（**仅 apple-dark，浅色/Notion 不动**）。暗色 `--green` #30d158→**#34d399**、`--green-soft`→rgba(52,211,153,.16)（健身日期温和绿，蓝 --accent 不动）；`.money-in`/`.money-out`/`.money-total` 暗色白字（finance.js 顶部总额内联 `color:var(--red)` 改 `.money-total` class，浅色仍红）；`.cal-exp` 暗色蓝底蓝字小徽章（同健身记录✅）；`.rank-top3` 暗色底 `--amber-soft`→`var(--panel)` 保琥珀边框；`.mood-split .cal-cell.today` 暗色边框 `--accent`→`--amber`。以上暗色覆盖集中在 style.css 末尾「阶段 24」块

- 阶段 25：notion 主题更名「苹果白」（theme.js label，PRD 主题名同步）；notion 健身 7 天打卡条已训练日文字改白——新增 `--fit-trained-text`（`:root` 沿用 var(--text)、notion 覆盖 #ffffff，fitness.js 周条三元用该变量）；**追番 FAB 泄漏修复**：`ensureAnimeFab()` 从 renderAnimeCards 上移到 `renderAnime()` 顶部，`Router.go` 切非追番模块时移除 `#anime-add`（原挂 `#app` 从不移除，跨模块残留遮挡记账/日程 FAB 并出现在首页/健身/心情右下角）；取消「强制清理排球少年」（renderAnimeRank 里 filter+Store.set+notes 清理删除）
- 阶段 26：追番新增「已看完」作品不显示卡片 = 评分越界崩溃。评分输入 `type="number" max="10"` 但保存直接读 `.value` 不校验，>10 时卡片星级 `'☆'.repeat(10-rating)` 抛 `RangeError` 在 renderAnimeCards 的 forEach 里、早于 `body.innerHTML` 赋值 → `#anime-body` 空、0 卡片、界面无提示。修复：保存校验 1-10（越界 alert 拦截）+ 渲染星级钳制 `Math.min(10,Math.max(1,Math.round(Number(r)||0)))`（防历史脏数据）+ FAB 新增前重置四类筛选（`animeFilter`/`animeTypeFilter`/`animeRatingFilter`/`animeSearch`，原来只重置状态，类型/评分/搜索残留会隐藏新项）
- 阶段 27：首页「今日运动」卡由「本周训练天数/最近训练」改为**当日消耗量圆环**（与「今日摄入」卡同款 `summary-card-ring` + `Utils.ringSVG`）。新增 `Fitness.getDayCalories(dateStr)`（某日 `fitness_records` 的 `calories` 之和）；home.js `renderFitnessQuickCard` 显示 `dayCal` 居中大数字、`/ goalCal kcal`（目标来自 `fitness_goals[今天]`，无目标则显示 `kcal`），圆环进度 `dayCal/goalCal`、超目标变 `var(--green)`（健身「超额=好」语义，与饮食「超额=红」相反，故不用 `.diet-ring-num.over` 红色类、用内联 green）；无目标也无消耗时空态引导。`getWeeklyFitnessSummary` 已无调用方（保留未删）
- 阶段 28：首页四卡顺序由 待办→摄入→开销→运动 改为 待办→摄入→运动→开销（「今日开销」与「今日运动」对调，home.js `renderHome` 仅改两行调用顺序，无逻辑变化）
- 阶段 29：首页四小卡标题放大（`.home-quick-grid .summary-card .sc-head` 13→15px，scoped 不误伤今日心情标题）+ 今日开销卡内部放大（`.sc-main` 24→28px，`.sc-main` 仅今日开销用；`.summary-card[data-module="finance"] .sc-sub` 12→14px）
- 阶段 30：自定义主题编辑器。`app_theme` 增 `'custom'`，新增 `app_custom_theme` = `{base, colors}`（6 核心色 + accent 派生 3 色 + base≠notion 时 nav-active-text）。应用=设 `data-theme=base`（未编辑次级变量取自 base 块）+ 内联 `setProperty` 覆盖 colors（内联优先级高）；`--nav-active-bg: var(--accent)` 随覆盖自动跟随，notion 浅灰底不跟 accent 故不覆盖 nav 文字。**派生逻辑只在 theme.js `computeColors`（保存时）一处**，防闪白脚本与 `apply` 只照抄 colors 无颜色计算；颜色工具全挂 `Theme` 对象不新增顶层全局名（阶段 20 教训）。编辑器经首页主题菜单「🎨 自定义主题…」打开（`data-act="theme-custom"` 委托分支在 `.theme-item` 前），Modal 内底色三 chip + color+hex 双向同步 + 实时预览（`previewCustom` 不落库）+ 恢复默认；保存落库并 `apply('custom')`，取消 `apply(prevKey)` 还原。`apply` 末尾 `refreshMenu()` 刷新首页主题菜单勾选
- 阶段 31：扩展编辑器可编辑主色 6→22（`THEME_EDITABLE_GROUPS` 5 组：基础 7/强调 1/语义 4/侧栏 3/心情纸面日历 7，均为三底色主题里 hex），软色统一 `rgba(主色,0.14)` 派生、对比/hover 派生（`computeColors` 一处）；`THEME_CUSTOM_VARS = THEME_EDITABLE_KEYS.concat(THEME_DERIVED_KEYS)` 自动生成清除列表。不改 nav-active-bg（light/dark=var(--accent) 自动跟随、notion 浅灰保持）/fit-trained-text/rgba 细线遮罩/shadow/radius。**notion 主按钮硬编码修正**：`.btn.primary` 的 #2383e2/#ffffff/#1a73c8 → var(--accent)/var(--on-accent)/var(--accent-hover)（默认 notion 无视觉变化，改后自定义强调色在 notion 底也作用于主按钮）
- 阶段 32：可分享可安装的 PWA + GitHub Pages 托管。新增 `manifest.json`（name 我的生活、start_url/scope=`./`、display=standalone、bg#f7f3e9/theme#8c7448、icons 192/512 any + 512 maskable，用 `.json` 保 MIME）、`sw.js`（CACHE 版本号、install 预缓存同源静态文件、导航 network-first/静态 cache-first、跨域放行、改版递增版本）、`js/sw-register.js`（仅 https/localhost 注册，file:// 跳过）、`icons/icon.svg` + 栅格化 192/512/180 png。index.html head 加 manifest/图标/theme-color/description、末尾加 sw-register；不改任何现有脚本/加载顺序/防闪白脚本。仍零构建零依赖，本地 file:// 双击照常可用；部署到 `https://td-318.github.io/My-life-app/`（仓库公开，gh api 启用 Pages）。**运行时唯一网络请求**=记账汇率 fetch（finance.js `loadFinanceRate`，3s 超时回退默认 7.2、缓存 finance_rate 1h），SW 不缓存跨域
- 阶段 33：移动端响应式 + 汉堡抽屉导航。`@media (max-width:768px)` 断点：`.sidebar` 从固定 208px 列改为 fixed off-canvas 抽屉（`translateX(-100%)` + `.open` 滑出 260px）、顶部 `.topbar`（☰ `#menu-btn` + 标题，桌面 `display:none`）、`.drawer-mask` 遮罩；`.main` padding 让出顶栏/FAB；`.home-quick-grid` 单列、`.cal-grid` 收窄（7 列整月仍可见）、`.week-grid` 包 `.week-scroll` 横向滚动（min-width 640px）、`.diet-summary-top`/`.stat-row`/`.date-nav`/`.modal-foot`/`.field-row` flex-wrap、`.search` 占满、触控目标 ≥40px、`.trend-scroll`/`.week-scroll` touch-action pan-x、`.pie`/`.ring` max-width:100% 收缩。`@media (hover:none)`：`.ts-edit`/`.todo-del`/`.acc-pwd` 常显（密码直接明文）。**路由抽屉逻辑**：router.js `toggleDrawer()`/`closeDrawer()`，`#menu-btn` 切换、`#drawerMask` 收起、`.nav-item` 点击 `go()` 后 `closeDrawer()`。finance.js `buildPieHtml` svg 加 `class="pie"`、anime.js 筛选行加 flex-wrap、schedule.js 周课表包 `.week-scroll`。**SW 版本随静态资源改动递增**：`my-life-v1`→`my-life-v2`（cache-first 静态资源不改版本号则已装 PWA 拿旧样式）。不改数据模型/脚本加载顺序；anime 拖拽排序触摸重构、finance 趋势 grab 拖拽不在本次范围

## 四、数据模型（localStorage keys）
全部记录含 `id`+`createdAt`，按模块分 key 存 JSON：
- `schedule_weekly`：周课表 `{weekday 1-7, startTime, endTime, title, note}`
- `schedule_temp`：临时事项 `{date, startTime, endTime?, title, note}`
- `schedule_overrides`：单日课表调整 `{weeklyId, date, action:'cancel', note}`
- `fitness_plan`：训练计划（**日期制** `{date: 'YYYY-MM-DD', startTime, endTime, parts[], note}`）
- `fitness_plan_done`：计划完成 `{planId, date}`
- `fitness_records`：打卡 `{date, parts[], startTime, duration, intensity, note}`（勾选自动生成时带 source 标记）
- `fitness_goals`：每日运动目标 `{ 'YYYY-MM-DD': <calories> }`（健身顶部圆环用，每日期可独立设置，取代旧 `fitness_goal`）
- `fitness_parts`：部位标签库（预设 胸/背/腿/肩/手臂/核心/有氧/全身 + 自定义）
- `diet_records`：食物 `{date, meal 早午晚加餐, foodName, amount, calories, protein, carbs, fat}`
- `diet_common_foods`：常用食物库
- `diet_weight`：体重 `{date, weight}`
- `diet_goal`：每日目标 `{calories(X蛋白X碳水X脂肪X)}`
- `anime_items`：作品 `{name, type 动漫/漫画, status 在看/想看/已看完/弃番, progress, totalEpisodes?, rating, review}`
- `finance_accounts`：账户 `{name, balance}`（各账户独立）
- `finance_categories`：分类 `{name, type 收入/支出}`
- `finance_records`：流水 `{date, type, amount, currency, categoryId, accountId, note, image(base64)}`（提交同步改 account.balance，删/改需回滚）
- `finance_budgets`：分类月度预算 `{categoryId, monthlyLimit}`
- `todo_items`：今日待办 `{date, title, done, note?, createdAt}`
- `mood_records`：每日心情 `{date, mood('happy'|'sad'|'anxious'|'bored'|'busy'|'angry'), note, createdAt}`（每天最多一条，upsert 覆盖）
- `app_theme`：全局主题 `'apple-light' | 'apple-dark' | 'notion' | 'custom'`（html data-theme 换 CSS 变量，首页右上角 ⚙️ 切换，JSON 字符串存储）
- `app_custom_theme`：「我的主题」`{ base: 'apple-light'|'apple-dark'|'notion', colors: {22 个编辑主色 + 8 个派生色} }`（阶段 30/31；应用=设 data-theme=base 再内联 setProperty 覆盖 colors，colors 保存时一次算好，防闪白/apply 只照抄）。22 主色见 theme.js `THEME_EDITABLE_GROUPS`（基础 7 / accent 1 / 语义 4 / 侧栏 3 / 心情纸面日历 7）；8 派生=accent-hover×0.82、accent/green/red/amber-soft=rgba(·,0.14)、on-accent 对比、nav-active-text 仅 base≠notion、amber-text=amber

以上信息均已由项目 `PRD.md` + `DEV_PLAN.md` + 源码 + git 历史承载；此文件只做**入口与不变量摘要**，避免与源码重复而漂移。