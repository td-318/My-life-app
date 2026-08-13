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
const ANIME_STATUS = ['全部', '在看', '想看', '已看完', '弃番'];
const ANIME_TYPES = ['动漫', '漫画', '电影', '电视剧', '书', '纪录片'];
let animeFilter = '全部';
let animeSearch = '';
let animeTypeFilter = '全部'; // 类型筛选
let animeRatingFilter = '全部'; // 评分筛选
let animeDetailId = null; // 正在查看详情的作品 id

function renderAnime() {
  if (Router.current !== 'anime') return;
  // 如果正在查看详情，渲染详情页
  if (animeDetailId) {
    const item = Anime.getItems().find((x) => x.id === animeDetailId);
    if (item) { renderAnimeDetail(item); return; }
    animeDetailId = null; // 作品被删了，回列表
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
    <div style="display:flex;gap:8px;margin-bottom:12px;align-items:center">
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

  renderAnimeCards();
}

function renderAnimeCards() {
  const body = document.getElementById('anime-body');
  let list = Anime.getItems();
  if (animeFilter !== '全部') list = list.filter((i) => i.status === animeFilter);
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
        ? `<span style="font-size:11px;color:#fff;background:var(--green);padding:2px 7px;border-radius:999px">有更新可看</span>`
        : '';
      let stars = '';
      if (i.rating) stars = `<span class="stars">${'★'.repeat(i.rating)}${'☆'.repeat(10 - i.rating)}</span> <span style="font-size:12px;color:var(--text-dim)">${i.rating}分</span>`;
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
  body.innerHTML = html + `<button class="fab" id="anime-add">+</button>`;

  // 点击作品卡片 → 详情页
  body.querySelectorAll('.anime-card').forEach((card) => {
    card.addEventListener('click', () => {
      const id = card.getAttribute('data-id');
      animeDetailId = id;
      renderAnime();
    });
  });
  body.querySelector('#anime-add').addEventListener('click', () => {
    animeDetailId = 'new';
    renderAnime();
  });
}

/* ================= 详情页（内联，不是弹窗） ================= */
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
    const preview = document.getElementById('an-image-preview');
    const img = preview.querySelector('img');
    const image = img ? img.src : '';
    const saved = {
      name,
      type: document.getElementById('an-type').value,
      status: document.getElementById('an-status').value,
      progress: +document.getElementById('an-progress').value || 0,
      totalEpisodes: +document.getElementById('an-total').value || null,
      rating: +document.getElementById('an-rating').value || null,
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
}