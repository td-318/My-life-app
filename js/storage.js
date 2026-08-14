/* ===== 本地存储封装 =====
 * 数据保存在浏览器 localStorage，按模块分 key，值为 JSON 字符串。
 * 刷新 / 关闭重开 / 重启电脑后数据不丢失（localStorage 特性）。
 * 全程零网络请求。
 */

const Store = {
  /** 读取 key 对应的数据，解析为对象/数组；若不存在或无值返回 defaultValue。 */
  get(key, defaultValue) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null || raw === '') return defaultValue;
      return JSON.parse(raw);
    } catch (e) {
      console.error('Store.get 解析失败', key, e);
      return defaultValue;
    }
  },

  /** 写入 key，value 会被 JSON 序列化。失败（如存储配额不足）时抛出，供调用方提示用户。 */
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.error('Store.set 失败', key, e);
      throw e;
    }
  },

  /**
   * 列表型数据的通用更新：读取默认空数组，交给 updateFn 修改后写回。
   * 适合"给某个模块的记录列表增删改"。
   */
  updateList(key, updateFn) {
    const current = this.get(key, []);
    const next = updateFn(Array.isArray(current) ? current : []);
    this.set(key, next);
    return next;
  },

  /** 删除 key。 */
  remove(key) {
    localStorage.removeItem(key);
  },
};