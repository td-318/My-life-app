/* ===== 应用入口：初始化路由与各模块 ===== */

// 首次使用：写入预设数据（部位标签、记账默认分类）
function seedDefaults() {
  if (!localStorage.getItem('fitness_parts')) {
    Store.set('fitness_parts', ['胸', '背', '腿', '肩', '手臂', '核心', '有氧', '全身']);
  }
  if (!localStorage.getItem('finance_categories')) {
    Store.set('finance_categories', [
      { id: 'c_' + Utils.uid(), name: '餐饮', type: '支出' },
      { id: 'c_' + Utils.uid(), name: '交通', type: '支出' },
      { id: 'c_' + Utils.uid(), name: '购物', type: '支出' },
      { id: 'c_' + Utils.uid(), name: '娱乐', type: '支出' },
      { id: 'c_' + Utils.uid(), name: '工资', type: '收入' },
      { id: 'c_' + Utils.uid(), name: '其他收入', type: '收入' },
    ]);
  }
  if (!localStorage.getItem('finance_accounts')) {
    Store.set('finance_accounts', [
      { id: 'acc_' + Utils.uid(), name: '现金', balance: 0 },
    ]);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  seedDefaults();

  // 注册各模块视图
  Router.register('home', renderHome);
  Router.register('schedule', renderSchedule);
  Router.register('fitness', renderFitness);
  Router.register('diet', renderDiet);
  Router.register('anime', renderAnime);
  Router.register('anime-rank', renderAnimeRank);
  Router.register('finance', renderFinance);

  // 启动路由
  Router.init();
});