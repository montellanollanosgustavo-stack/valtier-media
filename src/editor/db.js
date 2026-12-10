(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});

  const NAME = 'valtier-catalog-studio';
  const mem = { projects: new Map(), assets: new Map(), versions: new Map() };
  let dbp = null;
  let persistent = false;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve) => {
      if (!root.indexedDB) return resolve(null);
      let req;
      try { req = root.indexedDB.open(NAME, 1); } catch (e) { return resolve(null); }
      req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore('projects', { keyPath: 'id' });
        db.createObjectStore('assets', { keyPath: 'key' });
        db.createObjectStore('versions', { keyPath: 'id' }).createIndex('pid', 'pid');
      };
      req.onsuccess = () => { persistent = true; resolve(req.result); };
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    });
    return dbp;
  }

  function wrap(request) { return new Promise((res, rej) => { request.onsuccess = () => res(request.result); request.onerror = () => rej(request.error); }); }
  async function store(name, mode) { const db = await open(); return db ? db.transaction(name, mode).objectStore(name) : null; }

  async function put(name, rec, keyField) {
    const s = await store(name, 'readwrite');
    if (!s) { mem[name].set(rec[keyField], rec); return; }
    await wrap(s.put(rec));
  }
  async function get(name, key) {
    const s = await store(name, 'readonly');
    return s ? wrap(s.get(key)) : mem[name].get(key);
  }
  async function all(name) {
    const s = await store(name, 'readonly');
    return s ? wrap(s.getAll()) : Array.from(mem[name].values());
  }
  async function del(name, key) {
    const s = await store(name, 'readwrite');
    if (!s) { mem[name].delete(key); return; }
    await wrap(s.delete(key));
  }

  const akey = (pid, id) => pid + '/' + id;

  const db = {
    open, isPersistent: () => persistent,
    putProject: (rec) => put('projects', rec, 'id'),
    getProject: (id) => get('projects', id),
    listProjects: async () => (await all('projects')).sort((a, b) => b.updatedAt - a.updatedAt),
    async deleteProject(pid) {
      await del('projects', pid);
      const assets = await all('assets');
      for (const a of assets) if (a.pid === pid) await del('assets', a.key);
      const versions = await all('versions');
      for (const v of versions) if (v.pid === pid) await del('versions', v.id);
    },
    putAsset: (pid, id, rec) => put('assets', Object.assign({ key: akey(pid, id), pid, id }, rec), 'key'),
    async listAssets(pid) { return (await all('assets')).filter((a) => a.pid === pid); },
    async copyAssets(fromPid, toPid, filterFn) {
      const list = await db.listAssets(fromPid);
      for (const a of list) if (!filterFn || filterFn(a.id)) await put('assets', Object.assign({}, a, { key: akey(toPid, a.id), pid: toPid }), 'key');
    },
    putVersion: (rec) => put('versions', rec, 'id'),
    getVersion: (id) => get('versions', id),
    async listVersions(pid) { return (await all('versions')).filter((v) => v.pid === pid).sort((a, b) => b.at - a.at); },
    deleteVersion: (id) => del('versions', id),
  };

  VCS.db = db;
  if (typeof module !== 'undefined' && module.exports) module.exports = db;
})(typeof window !== 'undefined' ? window : globalThis);
