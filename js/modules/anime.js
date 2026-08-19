/* ===== 追番记录模块 =====
 * - anime_items：{ id, name, type('动漫'|'漫画'|'电影'|'电视剧'|'书'|'纪录片'), status('在看'|'想看'|'已看完'|'弃番'),
 *                  progress, totalEpisodes, rating(1-10), review, image(base64), createdAt }
 */

const Anime = {
  getItems() { return Store.get('anime_items', []); },

  /** 是否"有更新可看"：在看 且 有总集数 且 进度未满。 */
  hasUpdate(item) {
    return (
      item.status === '在看' &&
      item.totalEpisodes &&
      item.totalEpisodes > 0 &&
      (item.progress || 0) < item.totalEpisodes
    );
  },

  /** 供首页调用：有更新的作品数 + 最近在看的 1-2 部。 */
  getAnimeUpdateCount() {
    return this.getItems().filter((i) => this.hasUpdate(i)).length;
  },
  getRecentWatching() {
    const watching = this.getItems()
      .filter((i) => i.status === '在看')
      .sort((a, b) => b.createdAt - a.createdAt);
    return watching.slice(0, 2).map((i) => ({
      name: i.name,
      progress: i.progress || 0,
      total: i.totalEpisodes,
    }));
  },
};

/* ---------- 视图状态 ---------- */
const ANIME_STATUS = ['在看', '想看', '已看完', '弃番'];
const ANIME_TYPES = ['动漫', '漫画', '电影', '电视剧', '书', '纪录片'];
let animeFilter = ''; // 空=全部，不按状态筛选
let animeSearch = '';
let animeTypeFilter = '全部'; // 类型筛选
let animeRatingFilter = '全部'; // 评分筛选
let animeDetailId = null; // 正在查看详情的作品 id
let animeView = 'list'; // 'list' | 'rank'

function renderAnime() {
  if (Router.current !== 'anime') return;
  // FAB 始终在追番模块内显示（挂 #app；离开模块时由 Router.go 移除）
  ensureAnimeFab();
  // 确保默认不按状态筛选
  if (!animeFilter) animeFilter = '';
  // 如果正在查看详情，渲染详情页
  if (animeDetailId) {
    if (animeDetailId === 'new') { renderAnimeDetail(null); return; }
    const item = Anime.getItems().find((x) => x.id === animeDetailId);
    if (item) { renderAnimeDetail(item); return; }
    animeDetailId = null;
  }
  // 排名页面
  if (animeView === 'rank') {
    renderAnimeRank();
    return;
  }
  const main = document.getElementById('main');
  main.innerHTML = `
    <div class="page-head">
      <div class="page-title">追番记录</div>
      <input class="search" id="anime-search" placeholder="搜索作品名称…" value="${animeSearch}">
    </div>
    <div class="tabs" id="anime-tabs">
      ${ANIME_STATUS.map(
        (s) => `<span class="tab ${s === animeFilter ? 'active' : ''}" data-status="${s}">${s}</span>`
      ).join('')}
    </div>
    <div style="display:flex;gap:8px;margin-bottom:12px;align-items:center;flex-wrap:wrap">
      <span style="font-size:13px;color:var(--text-dim)">类型：</span>
      <select id="anime-type-filter" style="padding:4px 8px;border:1px solid var(--border);border-radius:6px;font-size:13px">
        <option value="全部" ${animeTypeFilter === '全部' ? 'selected' : ''}>全部</option>
        ${ANIME_TYPES.map((t) => `<option value="${t}" ${animeTypeFilter === t ? 'selected' : ''}>${t}</option>`).join('')}
      </select>
      <span style="font-size:13px;color:var(--text-dim);margin-left:8px">评分：</span>
      <select id="anime-rating-filter" style="padding:4px 8px;border:1px solid var(--border);border-radius:6px;font-size:13px">
        <option value="全部" ${animeRatingFilter === '全部' ? 'selected' : ''}>全部</option>
        ${[1,2,3,4,5,6,7,8,9,10].map((r) => `<option value="${r}" ${animeRatingFilter === String(r) ? 'selected' : ''}>${r}分</option>`).join('')}
      </select>
      <button class="btn small" id="anime-go-rank" style="margin-left:auto">🏆 我的排名</button>
    </div>
    <div id="anime-body"></div>
  `;

  // 搜索
  const searchInput = document.getElementById('anime-search');
  searchInput.addEventListener('input', () => {
    animeSearch = searchInput.value.trim();
    renderAnimeCards();
  });
  // 状态页签
  main.querySelectorAll('#anime-tabs .tab').forEach((el) => {
    el.addEventListener('click', () => {
      animeFilter = el.getAttribute('data-status');
      renderAnime();
    });
  });
  // 类型筛选
  document.getElementById('anime-type-filter').addEventListener('change', (e) => {
    animeTypeFilter = e.target.value;
    renderAnimeCards();
  });
  // 评分筛选
  document.getElementById('anime-rating-filter').addEventListener('change', (e) => {
    animeRatingFilter = e.target.value;
    renderAnimeCards();
  });
  // 排名管理
  document.getElementById('anime-go-rank').addEventListener('click', () => {
    animeView = 'rank';
    renderAnime();
  });

  renderAnimeCards();
}

function renderAnimeCards() {
  const body = document.getElementById('anime-body');
  let list = Anime.getItems();
  if (animeFilter) list = list.filter((i) => i.status === animeFilter);
  if (animeTypeFilter !== '全部') list = list.filter((i) => i.type === animeTypeFilter);
  if (animeRatingFilter !== '全部') list = list.filter((i) => i.rating !== null && i.rating >= +animeRatingFilter);
  if (animeSearch) {
    list = list.filter((i) => i.name.toLowerCase().includes(animeSearch.toLowerCase()));
  }
  // 排序：在看/想看靠前，其余按创建时间
  const order = { '在看': 0, '想看': 1, '已看完': 2, '弃番': 3 };
  list = [...list].sort(
    (a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || (b.createdAt || 0) - (a.createdAt || 0)
  );

  let html = '';
  if (list.length === 0) {
    html = `<div class="empty-hint big">当前标签下还没有作品。</div>`;
  } else {
    html = `<div class="card-grid">`;
    list.forEach((i) => {
      const updateBadge = Anime.hasUpdate(i)
        ? `<span style="font-size:11px;color:var(--text);background:var(--green);padding:2px 7px;border-radius:999px">有更新可看</span>`
        : '';
      let stars = '';
      if (i.rating) {
        const r = Math.min(10, Math.max(1, Math.round(Number(i.rating) || 0)));
        stars = `<span class="stars">${'★'.repeat(r)}${'☆'.repeat(10 - r)}</span> <span style="font-size:12px;color:var(--text-dim)">${r}分</span>`;
      }
      const thumb = i.image ? `<img src="${i.image}" class="anime-thumb" alt="">` : '';
      html += `
        <div class="card anime-card" data-id="${i.id}">
          ${updateBadge}
          ${thumb}
          <div class="anime-name">${i.name}</div>
          <div class="anime-meta">${i.type} · ${i.status}</div>
          <div class="anime-meta">${i.totalEpisodes ? `第 ${i.progress || 0}/${i.totalEpisodes} ${['漫画', '书'].includes(i.type) ? '话' : '集'}` : `进度 ${i.progress || 0}`}</div>
          <div class="anime-meta">${stars || (i.review ? '有短评' : '')}</div>
        </div>`;
    });
    html += `</div>`;
  }
  body.innerHTML = html;

  // 点击作品卡片 → 详情页
  body.querySelectorAll('.anime-card').forEach((card) => {
    card.addEventListener('click', () => {
      const id = card.getAttribute('data-id');
      animeDetailId = id;
      renderAnime();
    });
  });
} // end renderAnimeCards

/* 确保 FAB 存在（挂在 #app 下，不受 main.innerHTML 影响） */
function ensureAnimeFab() {
  let fab = document.getElementById('anime-add');
  if (!fab) {
    fab = document.createElement('button');
    fab.className = 'fab';
    fab.id = 'anime-add';
    fab.textContent = '+';
    document.getElementById('app').appendChild(fab);
  }
  fab.onclick = () => {
    animeDetailId = 'new';
    animeFilter = '';
    animeTypeFilter = '全部';
    animeRatingFilter = '全部';
    animeSearch = '';
    renderAnime();
  };
}

/* ================= 排名管理（独立模块） ================= */
function renderAnimeRank() {
  const main = document.getElementById('main');
  const ranking = Store.get('anime_ranking', { rank: [], notes: {} });
  const allItems = Anime.getItems();
  // 去重（按 name 去重，同名作品只显示一次）
  const seenNames = new Set();
  const uniqueItems = allItems.filter((x) => { const dup = seenNames.has(x.name); seenNames.add(x.name); return !dup; });
  // 清理排名：只保留在 uniqueItems 中能找到（按 id 匹配）的条目
  const validIds = new Set(uniqueItems.map((x) => x.id));
  ranking.rank = [...new Set(ranking.rank)].filter((id) => validIds.has(id));
  // 清理 notes 中已删除条目的数据
  Object.keys(ranking.notes).forEach((id) => { if (!validIds.has(id)) delete ranking.notes[id]; });
  Store.set('anime_ranking', ranking);
  // 不在排名中的作品
  const unranked = uniqueItems.filter((x) => !ranking.rank.includes(x.id));

  main.innerHTML = `
    <div class="page-head">
      <div class="page-title" style="cursor:pointer" id="anime-rank-back">← 返回列表</div>
      <div class="page-title">🏆 我的排名</div>
    </div>
    <div id="anime-rank-body"></div>
  `;
  main.querySelector('#anime-rank-back').addEventListener('click', () => {
    animeView = 'list';
    renderAnime();
  });

  const body = document.getElementById('anime-rank-body');
  let html = '';

  // 已排名列表（拖拽排序）
  if (ranking.rank.length > 0) {
    html += `<div class="card"><div class="card-title"><span>已排名</span></div><div class="rank-list" id="rank-list">`;
    ranking.rank.forEach((id, idx) => {
      const item = allItems.find((x) => x.id === id);
      if (!item) return;
      const medal = idx === 0 ? '🥇' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : `#${idx + 1}`));
      const isTop3 = idx < 3;
      html += `
        <div class="rank-item ${isTop3 ? 'rank-top3' : ''}" draggable="true" data-rank-id="${id}">
          <div class="rank-drag">⠿</div>
          <div class="rank-medal">${medal}</div>
          ${item.image ? `<img src="${item.image}" class="rank-thumb">` : ''}
          <div class="rank-info">
            <div class="rank-name">${item.name}</div>
            <div class="rank-meta">${item.type} · ${item.rating ? item.rating + '分' : '未评分'}</div>
            <input class="rank-note" type="text" placeholder="为什么排这个名次…" value="${ranking.notes[id] || ''}" data-note-id="${id}">
          </div>
          <button class="btn ghost small rank-remove" data-rank-rm="${id}">✕</button>
        </div>`;
    });
    html += `</div></div>`;
  } else {
    html += `<div class="card"><div class="empty-hint big">还没有排名。从下方拖拽作品到排名区，或者点击「+ 添加到排名」。</div></div>`;
  }

  // 未排名作品
  if (unranked.length > 0) {
    html += `<div class="card"><div class="card-title"><span>待排名作品</span></div><div class="rank-pool" id="rank-pool">`;
    unranked.forEach((item) => {
      html += `
        <div class="rank-pool-item" draggable="true" data-pool-id="${item.id}">
          ${item.image ? `<img src="${item.image}" class="rank-thumb-sm">` : ''}
          <span>${item.name}</span>
          <button class="btn ghost small" data-rank-add="${item.id}">+ 添加</button>
          <button class="btn ghost small" style="color:var(--red)" data-rank-del="${item.id}">✕</button>
        </div>`;
    });
    html += `</div></div>`;
  } else {
    html += `<div class="card"><div class="empty-hint">所有作品都已排名。</div></div>`;
  }

  body.innerHTML = html;

  // 拖拽排序
  let dragSrcId = null;
  document.querySelectorAll('.rank-item[draggable]').forEach((el) => {
    el.addEventListener('dragstart', (e) => {
      dragSrcId = el.getAttribute('data-rank-id');
      e.dataTransfer.effectAllowed = 'move';
    });
    el.addEventListener('dragover', (e) => e.preventDefault());
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      const targetId = el.getAttribute('data-rank-id');
      if (!dragSrcId || dragSrcId === targetId) return;
      const r = Store.get('anime_ranking', { rank: [], notes: {} });
      const srcIdx = r.rank.indexOf(dragSrcId);
      const tgtIdx = r.rank.indexOf(targetId);
      if (srcIdx === -1 || tgtIdx === -1) return;
      r.rank.splice(srcIdx, 1);
      r.rank.splice(tgtIdx, 0, dragSrcId);
      Store.set('anime_ranking', r);
      renderAnimeRank();
    });
  });

  // 从池拖拽到排名
  document.querySelectorAll('.rank-pool-item[draggable]').forEach((el) => {
    el.addEventListener('dragstart', (e) => {
      dragSrcId = el.getAttribute('data-pool-id');
      e.dataTransfer.effectAllowed = 'move';
    });
  });
  const rankList = document.getElementById('rank-list');
  if (rankList) {
    rankList.addEventListener('dragover', (e) => e.preventDefault());
    rankList.addEventListener('drop', (e) => {
      e.preventDefault();
      if (!dragSrcId) return;
      const r = Store.get('anime_ranking', { rank: [], notes: {} });
      if (!r.rank.includes(dragSrcId)) {
        r.rank.push(dragSrcId);
        Store.set('anime_ranking', r);
      }
      renderAnimeRank();
    });
  }

  // 按钮添加
  document.querySelectorAll('[data-rank-add]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-rank-add');
      const r = Store.get('anime_ranking', { rank: [], notes: {} });
      if (!r.rank.includes(id)) r.rank.push(id);
      Store.set('anime_ranking', r);
      renderAnimeRank();
    });
  });

  // 移除
  document.querySelectorAll('[data-rank-rm]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.getAttribute('data-rank-rm');
      const r = Store.get('anime_ranking', { rank: [], notes: {} });
      r.rank = r.rank.filter((x) => x !== id);
      delete r.notes[id];
      Store.set('anime_ranking', r);
      renderAnimeRank();
    });
  });

  // 删除作品（从待排名池中彻底删除）
  document.querySelectorAll('[data-rank-del]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.getAttribute('data-rank-del');
      Modal.confirm({
        title: '删除作品',
        message: '确定从追番记录中删除该作品吗？',
        okText: '删除',
        danger: true,
        onOk: () => {
          Store.updateList('anime_items', (list) => list.filter((x) => x.id !== id));
          const r = Store.get('anime_ranking', { rank: [], notes: {} });
          r.rank = r.rank.filter((x) => x !== id);
          delete r.notes[id];
          Store.set('anime_ranking', r);
          renderAnimeRank();
        },
      });
    });
  });

  // 排名理由自动保存
  document.querySelectorAll('.rank-note').forEach((input) => {
    input.addEventListener('change', () => {
      const id = input.getAttribute('data-note-id');
      const r = Store.get('anime_ranking', { rank: [], notes: {} });
      r.notes[id] = input.value.trim();
      Store.set('anime_ranking', r);
    });
  });
  ensureAnimeFab();
}
function renderAnimeDetail(item) {
  const isNew = !item || !item.id || item.id === 'new';
  const main = document.getElementById('main');
  const data = isNew ? {} : item;

  main.innerHTML = `
    <div class="page-head">
      <div class="page-title" style="cursor:pointer" id="anime-back">← 返回</div>
      <div class="page-title">${isNew ? '新增作品' : data.name}</div>
    </div>
    <div id="anime-detail-body"></div>
  `;
  main.querySelector('#anime-back').addEventListener('click', () => {
    animeDetailId = null;
    renderAnime();
  });

  const body = document.getElementById('anime-detail-body');
  body.innerHTML = `
    <div class="card">
      <div class="field"><label>作品名称</label><input type="text" id="an-name" value="${data.name || ''}" placeholder="输入作品名称"></div>
      <div class="field-row">
        <div class="field">
          <label>类型</label>
          <select id="an-type">
            ${ANIME_TYPES.map((t) => `<option value="${t}" ${data.type === t ? 'selected' : (t === '动漫' && !data.type ? 'selected' : '')}>${t}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>状态</label>
          <select id="an-status">
            ${ANIME_STATUS.filter((s) => s !== '全部').map((s) => `<option value="${s}" ${data.status === s ? 'selected' : (s === '在看' && !data.status ? 'selected' : '')}>${s}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="field-row">
        <div class="field"><label>当前进度</label><input type="number" id="an-progress" value="${data.progress || 0}" min="0"></div>
        <div class="field"><label>总集数 (可留空)</label><input type="number" id="an-total" value="${data.totalEpisodes || ''}" min="1"></div>
      </div>
      <div class="field">
        <label>评分 (1-10，可留空)</label>
        <input type="number" id="an-rating" value="${data.rating || ''}" min="1" max="10" step="1">
      </div>
      <div class="field"><label>短评</label><textarea id="an-review" rows="3" placeholder="记录你的观感…">${data.review || ''}</textarea></div>
      <div class="field">
        <label>图片（点击选择，支持粘贴）</label>
        <input type="file" id="an-image-input" accept="image/*" style="margin-bottom:8px">
        <div id="an-image-preview">${data.image ? `<img src="${data.image}" style="max-width:100%;max-height:200px;border-radius:8px">` : ''}</div>
        <div class="hint">选图后自动预览，base64 存本地，注意图片不要太大</div>
      </div>
      <div style="display:flex;gap:8px;margin-top:16px">
        <button class="btn primary" id="an-save">保存</button>
        ${isNew ? '' : `<button class="btn danger" id="an-delete">删除</button>`}
        <button class="btn" id="an-cancel">取消</button>
      </div>
    </div>`;

  // 图片选择
  const imgInput = document.getElementById('an-image-input');
  imgInput.addEventListener('change', () => {
    const file = imgInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      document.getElementById('an-image-preview').innerHTML = `<img src="${e.target.result}" style="max-width:100%;max-height:200px;border-radius:8px">`;
    };
    reader.readAsDataURL(file);
  });

  // 保存
  document.getElementById('an-save').addEventListener('click', () => {
    const name = document.getElementById('an-name').value.trim();
    if (!name) { alert('请输入作品名称'); return; }
    const ratingVal = +document.getElementById('an-rating').value || null;
    if (ratingVal !== null && (ratingVal < 1 || ratingVal > 10)) {
      alert('评分范围是 1-10');
      return;
    }
    const preview = document.getElementById('an-image-preview');
    const img = preview.querySelector('img');
    const image = img ? img.src : '';
    const saved = {
      name,
      type: document.getElementById('an-type').value,
      status: document.getElementById('an-status').value,
      progress: +document.getElementById('an-progress').value || 0,
      totalEpisodes: +document.getElementById('an-total').value || null,
      rating: ratingVal,
      review: document.getElementById('an-review').value.trim(),
      image,
    };
    if (isNew) {
      saved.id = 'a_' + Utils.uid();
      saved.createdAt = Date.now();
      Store.updateList('anime_items', (list) => [saved, ...list]);
    } else {
      saved.id = data.id;
      Store.updateList('anime_items', (list) => list.map((x) => (x.id === data.id ? saved : x)));
    }
    animeDetailId = null;
    renderAnime();
  });

  // 取消
  document.getElementById('an-cancel').addEventListener('click', () => {
    animeDetailId = null;
    renderAnime();
  });

  // 删除
  if (!isNew) {
    document.getElementById('an-delete').addEventListener('click', () => {
      Modal.confirm({
        title: '删除作品',
        message: `确定删除「${data.name}」吗？连同评分、短评和图片一起删除。`,
        onOk: () => {
          Store.updateList('anime_items', (list) => list.filter((x) => x.id !== data.id));
          animeDetailId = null;
          renderAnime();
        },
      });
    });
  }
  ensureAnimeFab();
}