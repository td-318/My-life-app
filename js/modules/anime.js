/* ===== 追番记录模块 =====
 * - anime_items：{ id, name, type('动漫'|'漫画'), status('在看'|'想看'|'已看完'|'弃番'),
 *                  progress, totalEpisodes, rating(1-10), review, createdAt }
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
let animeFilter = '全部';
let animeSearch = '';

function renderAnime() {
  if (Router.current !== 'anime') return;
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

  renderAnimeCards();
}

function renderAnimeCards() {
  const body = document.getElementById('anime-body');
  let list = Anime.getItems();
  if (animeFilter !== '全部') list = list.filter((i) => i.status === animeFilter);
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
      html += `
        <div class="card anime-card" data-id="${i.id}">
          ${updateBadge}
          <div class="anime-name">${i.name}</div>
          <div class="anime-meta">${i.type} · ${i.status}</div>
          <div class="anime-meta">${i.totalEpisodes ? `第 ${i.progress || 0}/${i.totalEpisodes} ${i.type === '漫画' ? '话' : '集'}` : `进度 ${i.progress || 0}`}</div>
          <div class="anime-meta">${stars || (i.review ? '有短评' : '')}</div>
        </div>`;
    });
    html += `</div>`;
  }
  body.innerHTML = html + `<button class="fab" id="anime-add">+</button>`;

  // 点击作品卡片 → 详情/编辑
  body.querySelectorAll('.anime-card').forEach((card) => {
    card.addEventListener('click', () => {
      const id = card.getAttribute('data-id');
      const item = Anime.getItems().find((x) => x.id === id);
      if (item) openAnimeDetail(item);
    });
  });
  body.querySelector('#anime-add').addEventListener('click', () => openAnimeDetail(null));
}

function openAnimeDetail(item) {
  const isEdit = !!item;
  const body = `
    <div class="field">
      <label>作品名称</label>
      <input type="text" id="an-name" value="${item ? item.name : ''}">
    </div>
    <div class="field-row">
      <div class="field">
        <label>类型</label>
        <select id="an-type">
          ${['动漫', '漫画'].map((t) => `<option value="${t}" ${item && item.type === t ? 'selected' : (t === '动漫' && !item ? 'selected' : '')}>${t}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>状态</label>
        <select id="an-status">
          ${ANIME_STATUS.filter((s) => s !== '全部').map((s) => `<option value="${s}" ${item && item.status === s ? 'selected' : (s === '在看' && !item ? 'selected' : '')}>${s}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="field-row">
      <div class="field"><label>当前进度 (第几集/话)</label><input type="number" id="an-progress" value="${item ? item.progress || 0 : 0}" min="0"></div>
      <div class="field"><label>总集数 (可留空)</label><input type="number" id="an-total" value="${item ? item.totalEpisodes || '' : ''}" min="1"></div>
    </div>
    <div class="field">
      <label>评分 (1-10，可留空)</label>
      <input type="number" id="an-rating" value="${item ? item.rating || '' : ''}" min="1" max="10" step="1">
    </div>
    <div class="field"><label>短评</label><textarea id="an-review" placeholder="记录你的观感…">${item ? item.review || '' : ''}</textarea></div>
  `;

  Modal.open({
    title: isEdit ? `编辑「${item.name}」` : '新增作品',
    body,
    confirmText: '保存',
    onConfirm() {
      const name = document.getElementById('an-name').value.trim();
      if (!name) { alert('请输入作品名称'); return false; }
      const data = {
        name,
        type: document.getElementById('an-type').value,
        status: document.getElementById('an-status').value,
        progress: +document.getElementById('an-progress').value || 0,
        totalEpisodes: +document.getElementById('an-total').value || null,
        rating: +document.getElementById('an-rating').value || null,
        review: document.getElementById('an-review').value.trim(),
      };
      if (isEdit) {
        data.id = item.id;
        Store.updateList('anime_items', (list) => list.map((x) => (x.id === item.id ? data : x)));
      } else {
        data.id = 'a_' + Utils.uid();
        data.createdAt = Date.now();
        Store.updateList('anime_items', (list) => [data, ...list]);
      }
      renderAnime();
    },
  });

  if (isEdit) {
    const delBtn = document.createElement('button');
    delBtn.className = 'btn danger';
    delBtn.textContent = '删除';
    Modal.box.querySelector('.modal-foot').insertBefore(delBtn, Modal.box.querySelector('.modal-foot').firstChild);
    delBtn.addEventListener('click', () => {
      Modal.hide();
      Modal.confirm({
        title: '删除作品',
        message: `确定删除「${item.name}」吗？连同评分和短评一起删除。`,
        onOk: () => {
          Store.updateList('anime_items', (list) => list.filter((x) => x.id !== item.id));
          renderAnime();
        },
      });
    });
  }
}