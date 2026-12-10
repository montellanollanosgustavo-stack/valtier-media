(function (root) {
  'use strict';
  const VCS = (root.VCS = root.VCS || {});
  const ED = VCS.ed, S = ED.S, ui = VCS.ui, h = ui.h, util = VCS.util, model = VCS.model, db = VCS.db;
  const doc = root.document;

  const D = (VCS.dialogs = {});

  // ---------- generic modal ----------
  D.modal = function (o) {
    const dlg = h('dialog', { class: 'dlg' + (o.wide ? ' wide' : '') + (o.cls ? ' ' + o.cls : ''), 'aria-label': o.title });
    const body = h('div', { class: 'dlg-body' }, o.body);
    const foot = h('div', { class: 'dlg-foot' });
    const api = { el: dlg, body, foot, buttons: {} };
    let finished = false;
    const finish = () => { if (finished) return; finished = true; dlg.remove(); if (o.onClose) o.onClose(api); };
    const close = (v) => { api.result = v; try { dlg.close(); } catch (e) { /* already closed */ } finish(); };
    api.close = close;
    (o.actions || []).forEach((a) => {
      const b = h('button', { type: 'button', class: 'btn ' + (a.kind || ''), text: a.label });
      b.addEventListener('click', async () => {
        if (!a.onClick) return close(a.value);
        b.disabled = true;
        try { const r = await a.onClick(api); if (r !== false) close(a.value); } finally { b.disabled = false; }
      });
      api.buttons[a.id || a.label] = b;
      foot.appendChild(b);
    });
    dlg.appendChild(h('div', { class: 'dlg-head' }, h('h2', { text: o.title }), ui.ibtn('close', () => close(), 'Cerrar')));
    dlg.appendChild(body);
    if ((o.actions || []).length) dlg.appendChild(foot);
    doc.body.appendChild(dlg);
    dlg.addEventListener('close', finish);
    dlg.addEventListener('cancel', () => { api.result = undefined; });
    dlg.showModal();
    return api;
  };

  D.confirm = (message, o) => new Promise((res) => {
    o = o || {};
    let answer = false;
    D.modal({
      title: o.title || 'Confirmar', body: h('p', { class: 'dlg-text', text: message }),
      actions: [{ label: o.cancel || 'Cancelar', kind: 'ghost' }, { label: o.ok || 'Aceptar', kind: o.danger ? 'danger' : 'primary', onClick: () => { answer = true; } }],
      onClose: () => res(answer),
    });
  });
  D.alert = (message, title) => new Promise((res) => D.modal({ title: title || 'Aviso', body: h('p', { class: 'dlg-text', text: message }), actions: [{ label: 'Entendido', kind: 'primary' }], onClose: () => res() }));
  D.prompt = (message, value, o) => new Promise((res) => {
    o = o || {};
    let out = null;
    const input = h('input', { class: 'in', type: 'text', value: value || '', 'aria-label': message });
    const m = D.modal({
      title: o.title || message, body: h('div', {}, o.title ? h('p', { class: 'dlg-text', text: message }) : null, input),
      actions: [{ label: 'Cancelar', kind: 'ghost' }, { label: o.ok || 'Aceptar', kind: 'primary', onClick: () => { out = input.value.trim(); if (!out) return false; } }],
      onClose: () => res(out),
    });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') m.buttons[o.ok || 'Aceptar'].click(); });
    setTimeout(() => { input.focus(); input.select(); }, 30);
  });

  // ---------- toast ----------
  let toastTimer = null;
  ED.on('toast', (t) => {
    const el = doc.getElementById('toast');
    if (!el) return;
    el.textContent = t.msg;
    el.className = 'toast on' + (t.kind ? ' ' + t.kind : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = 'toast'; }, 2600);
  });

  // ---------- downloads ----------
  D.download = function (data, filename, mime) {
    const blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: filename, style: 'display:none' });
    doc.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const runtimeSources = () => ({ runtimeJs: doc.getElementById('runtime-src').textContent, css: doc.getElementById('catalog-css-src').textContent });

  // ---------- Vista cliente (same builder as the export) ----------
  let previewCache = { key: '', html: '' };
  async function previewHtml(demo) {
    const key = S.doc.id + ':' + S.doc.updatedAt + ':' + demo;
    if (previewCache.key === key) return previewCache;
    const res = await VCS.exporter.buildExport(S.doc, ED.readAsset, Object.assign({ kind: 'html', demo, ignoreErrors: true }, runtimeSources()));
    previewCache = { key, html: res.ok ? res.files[0].data : '', res };
    return previewCache;
  }
  const DEVICES = [['360', 'mobile', '360'], ['375', 'mobile', '375'], ['390', 'mobile', '390'], ['430', 'mobile', '430'], ['768', 'mobile', 'Tablet 768'], ['1280', 'desktop', 'Escritorio 1280']];

  D.preview = async function () {
    ED.flush();
    await ED.saveNow();
    let width = 390, demo = S.doc.settings.watermark.enabled;
    const stageEl = h('div', { class: 'pv-stage' });
    const frameWrap = h('div', { class: 'pv-wrap' });
    stageEl.appendChild(frameWrap);
    const btns = DEVICES.map((d) => {
      const b = h('button', { type: 'button', class: 'pv-dev', 'aria-pressed': 'false', onclick: () => { width = parseInt(d[0], 10); fit(); mark(); } }, h('span', { html: ui.icon(d[1]) }), h('span', { text: d[2] }));
      return [d, b];
    });
    const mark = () => btns.forEach((x) => { x[1].classList.toggle('on', parseInt(x[0][0], 10) === width); x[1].setAttribute('aria-pressed', parseInt(x[0][0], 10) === width ? 'true' : 'false'); });
    const info = h('span', { class: 'pv-info' });
    let frame = null;
    function fit() {
      if (!frame) return;
      const availW = stageEl.clientWidth - 32, availH = stageEl.clientHeight - 32;
      const scale = Math.min(1, availW / width);
      frame.style.width = width + 'px';
      frame.style.height = Math.max(300, availH / scale) + 'px';
      frame.style.transform = 'scale(' + scale + ')';
      frameWrap.style.width = Math.round(width * scale) + 'px';
      frameWrap.style.height = Math.round(availH) + 'px';
      info.textContent = width + ' px · ' + Math.round(scale * 100) + '%';
    }
    async function load() {
      frameWrap.textContent = '';
      frame = null;
      frameWrap.appendChild(h('p', { class: 'pv-msg', text: 'Preparando vista…' }));
      const r = await previewHtml(demo);
      frameWrap.textContent = '';
      if (!r.html) {
        frameWrap.appendChild(h('div', { class: 'pv-msg' }, h('p', { text: 'No se puede mostrar la vista cliente:' }), h('ul', {}, ((r.res && r.res.leaks) || []).map((l) => h('li', { text: l.what + ' en ' + l.file })))));
        return;
      }
      frame = h('iframe', { class: 'pv-frame', title: 'Vista del cliente', sandbox: 'allow-scripts allow-popups allow-popups-to-escape-sandbox' });
      frame.srcdoc = r.html;
      frameWrap.appendChild(frame);
      fit(); mark();
    }
    const demoCheck = ui.check('Insignia de demostración', () => demo, (v) => { demo = v; load(); });
    const m = D.modal({
      title: 'Vista cliente', cls: 'preview', wide: true,
      body: h('div', { class: 'pv' }, h('div', { class: 'pv-bar' }, btns.map((x) => x[1]), h('span', { class: 'pv-sp' }), info, demoCheck, ui.btn('Recargar', () => { previewCache = { key: '', html: '' }; load(); }, 'ghost')), stageEl),
      actions: [{ label: 'Volver a editar', kind: 'primary' }],
    });
    const ro = root.ResizeObserver ? new ResizeObserver(fit) : null;
    if (ro) ro.observe(stageEl);
    m.el.addEventListener('close', () => ro && ro.disconnect());
    load();
  };

  // ---------- Exportar para cliente ----------
  D.exportDialog = async function () {
    ED.flush();
    await ED.saveNow();
    let demo = S.doc.settings.watermark.enabled;
    const issuesBox = h('div', { class: 'issues' });
    const result = h('div', { class: 'xres' });
    const demoSteps = h('div', { class: 'demo-steps', hidden: true });
    let m;
    const goto = (ref) => { m.close(); ED.setTab('products'); if (ref) { S.selProduct = ref; ED.emit('selection'); ED.emit('doc', { rebuild: true }); } };
    function drawIssues() {
      issuesBox.textContent = '';
      const issues = model.validateCatalog(S.doc);
      const errors = issues.filter((i) => i.level === 'error');
      if (!issues.length) issuesBox.appendChild(h('p', { class: 'ok', html: ui.icon('check') + '<span>Todo en orden: sin errores ni avisos.</span>' }));
      issues.slice(0, 40).forEach((i) => issuesBox.appendChild(h('button', { type: 'button', class: 'issue ' + i.level, onclick: () => goto(i.ref) }, h('span', { html: ui.icon('warn') }), h('span', { text: i.msg }))));
      if (issues.length > 40) issuesBox.appendChild(ui.note('… y ' + (issues.length - 40) + ' más.'));
      return errors.length;
    }
    async function run(kind, forceDemo) {
      result.textContent = '';
      const useDemo = forceDemo ? true : demo;
      const res = await VCS.exporter.buildExport(S.doc, ED.readAsset, Object.assign({ kind, demo: useDemo }, runtimeSources()));
      if (!res.ok) {
        if (res.leaks && res.leaks.length) result.appendChild(h('div', { class: 'issue error' }, h('span', { html: ui.icon('warn') }), h('span', { text: 'Exportación bloqueada: se detectaron datos internos (' + res.leaks.map((l) => l.what + ' en ' + l.file).join('; ') + ').' })));
        else result.appendChild(h('div', { class: 'issue error' }, h('span', { html: ui.icon('warn') }), h('span', { text: 'Corrige los errores marcados arriba antes de exportar.' })));
        return null;
      }
      if (kind === 'zip') D.download(res.bytes, res.slug + (forceDemo ? '-demo' : '') + '.zip', 'application/zip');
      else D.download(res.files[0].data, res.files[0].name, 'text/html');
      const size = kind === 'zip' ? res.bytes.length : new Blob([res.files[0].data]).size;
      result.appendChild(h('div', { class: 'ok' }, h('span', { html: ui.icon('check') }), h('span', { text: 'Descargado: ' + (kind === 'zip' ? res.slug + '.zip' : res.files[0].name) + ' (' + util.fmtBytes(size) + '). Revisión de privacidad superada: no contiene datos internos del estudio.' })));
      ED.saveVersion('Exportado ' + (kind === 'zip' ? 'ZIP' : 'HTML') + (useDemo ? ' (demo)' : ''), true);
      return res;
    }
    const nErr = drawIssues();
    const copyBox = (cmd) => h('div', { class: 'cmd' }, h('code', { text: cmd }), ui.btn('Copiar', () => { root.navigator.clipboard.writeText(cmd).then(() => ED.toast('Copiado')); }, 'ghost'));
    demoSteps.appendChild(h('div', {},
      h('h4', { text: 'Link de demostración con Vercel' }),
      ui.note('El estudio funciona sin servidor ni claves, así que no puede crear un link público por sí solo. Se descargó un ZIP de demo; el link se obtiene publicándolo con tu cuenta de Vercel:'),
      h('ol', {},
        h('li', { text: 'Descomprime el ZIP en una carpeta.' }),
        h('li', {}, 'En esa carpeta abre una terminal y ejecuta:', copyBox('npx vercel')),
        h('li', { text: 'La primera vez inicia sesión y acepta los valores por defecto. Vercel te entrega la URL para enviar al cliente.' }),
        h('li', {}, 'Si la URL pide iniciar sesión, desactiva «Deployment Protection» en el proyecto o publica con:', copyBox('npx vercel --prod'))),
      h('p', { class: 'note' }, h('strong', { text: 'Revocar: ' }), 'elimina el proyecto en Vercel (Settings → Delete Project) o con ', h('code', { text: 'npx vercel remove <proyecto>' }), '. Vercel no caduca los links solo; el ZIP incluye DEPLOY.md con estos pasos.')));
    m = D.modal({
      title: 'Exportar para cliente', wide: true,
      body: h('div', { class: 'xp' },
        h('p', { class: 'dlg-text', text: 'Proyecto «' + S.doc.name + '» · ' + S.doc.products.length + ' productos. El paquete incluye solo lo que ve el cliente: sin herramientas de edición, notas internas, capas ocultas ni historial.' }),
        ui.sec('Revisión', issuesBox),
        ui.sec('Tipo de entrega', ui.check('Versión de demostración (insignia visible y bloqueo de buscadores)', () => demo, (v) => { demo = v; }), ui.note('Desmárcalo para la entrega final: sale sin insignia y se puede indexar.')),
        ui.sec('Descargar', h('div', { class: 'btnrow wrap' },
          ui.btn('Descargar HTML (un solo archivo)', async () => { await run('html'); }, 'primary'),
          ui.btn('Descargar ZIP para publicar', async () => { await run('zip'); }, 'primary'),
          ui.btn('Link de demo (Vercel)…', async () => { const r = await run('zip', true); if (r) demoSteps.hidden = false; }, 'ghost'))),
        result, demoSteps),
      actions: [{ label: 'Cerrar', kind: 'ghost' }],
    });
    if (nErr) m.body.querySelectorAll('.btnrow .btn').forEach((b) => { b.title = 'Hay errores que corregir primero'; });
  };

  // ---------- Proyectos ----------
  D.projects = async function () {
    await ED.saveNow();
    const listEl = h('div', { class: 'plist' });
    let m;
    const fmtDate = (t) => new Date(t).toLocaleString('es-CL', { dateStyle: 'medium', timeStyle: 'short' });
    async function draw() {
      const list = await db.listProjects();
      listEl.textContent = '';
      const sec = (title, items) => {
        listEl.appendChild(h('h4', { class: 'plist-h', text: title }));
        if (!items.length) listEl.appendChild(ui.note('Nada por aquí todavía.'));
        items.forEach((p) => {
          const cur = p.id === S.pid;
          listEl.appendChild(h('div', { class: 'prow' + (cur ? ' cur' : '') },
            h('div', { class: 'pinfo' }, h('strong', { text: p.name }), h('span', { text: (p.doc && p.doc.products ? p.doc.products.length + ' productos · ' : '') + fmtDate(p.updatedAt) + (cur ? ' · abierto' : '') })),
            h('div', { class: 'pact' },
              p.isTemplate ? ui.btn('Crear proyecto', async () => { const name = await D.prompt('Nombre del nuevo proyecto', 'Cliente nuevo'); if (!name) return; const id = await ED.duplicateProject(p.id, name, false); await ED.openProject(id); m.close(); ED.toast('Proyecto creado desde la plantilla'); }, 'primary') : ui.btn(cur ? 'Abierto' : 'Abrir', async () => { await ED.openProject(p.id); m.close(); }, cur ? 'ghost' : 'primary'),
              ui.btn('Duplicar', async () => { await ED.duplicateProject(p.id, null, p.isTemplate); draw(); }, 'ghost'),
              ui.btn('Renombrar', async () => {
                const name = await D.prompt('Nuevo nombre', p.name);
                if (!name) return;
                if (cur) ED.renameProject(name); else { const rec = await db.getProject(p.id); rec.name = name; rec.doc.name = name; await db.putProject(rec); }
                draw();
              }, 'ghost'),
              ui.btn('Eliminar', async () => { if (await D.confirm('Se eliminará «' + p.name + '» con sus fotos y versiones. No se puede deshacer.', { ok: 'Eliminar', danger: true })) { await ED.deleteProject(p.id); draw(); } }, 'ghost danger'))));
        });
      };
      sec('Proyectos de clientes', list.filter((p) => !p.isTemplate));
      sec('Plantillas', list.filter((p) => p.isTemplate));
    }
    const fileInput = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
    fileInput.addEventListener('change', async () => {
      const f = fileInput.files[0];
      if (!f) return;
      try { await ED.importProjectFile(await f.text()); m.close(); ED.toast('Respaldo importado'); } catch (e) { D.alert(e.message); }
    });
    const create = (kind, label) => ui.btn(label, async () => { const name = await D.prompt('Nombre del proyecto', 'Cliente nuevo'); if (!name) return; await ED.newProject(kind, { name }); m.close(); ED.toast('Proyecto creado'); }, 'ghost');
    m = D.modal({
      title: 'Proyectos y plantillas', wide: true,
      body: h('div', { class: 'pj' },
        ui.note('Cada proyecto guarda sus productos, fotos y diseño por separado: nada de un cliente aparece en otro.'),
        h('div', { class: 'btnrow wrap' }, create('master', 'Nuevo desde plantilla maestra (con ejemplos)'), create('master-clean', 'Nuevo desde plantilla maestra (sin productos)'), create('blank', 'Nuevo en blanco')),
        h('div', { class: 'btnrow wrap' },
          ui.btn('Guardar este proyecto como plantilla', async () => { const name = await D.prompt('Nombre de la plantilla', S.doc.name + ' (plantilla)'); if (!name) return; await ED.saveAsTemplate(name); draw(); ED.toast('Plantilla guardada (sin productos ni WhatsApp)'); }, 'ghost'),
          ui.btn('Descargar respaldo (.json)', async () => { D.download(await ED.exportProjectFile(), util.slug(S.doc.name) + '.vcs.json', 'application/json'); }, 'ghost'),
          ui.btn('Importar respaldo…', () => fileInput.click(), 'ghost'), fileInput),
        listEl),
      actions: [{ label: 'Cerrar', kind: 'ghost' }],
    });
    draw();
  };

  // ---------- Versiones ----------
  D.versions = async function () {
    await ED.saveNow();
    const listEl = h('div', { class: 'plist' });
    let m;
    async function draw() {
      const list = await db.listVersions(S.pid);
      listEl.textContent = '';
      if (!list.length) listEl.appendChild(ui.note('Aún no hay versiones. Se guardan solas cada 5 minutos de trabajo y al exportar; también puedes guardar una a mano.'));
      list.forEach((v) => listEl.appendChild(h('div', { class: 'prow' },
        h('div', { class: 'pinfo' }, h('strong', { text: v.name }), h('span', { text: new Date(v.at).toLocaleString('es-CL', { dateStyle: 'medium', timeStyle: 'short' }) + (v.auto ? ' · automática' : '') })),
        h('div', { class: 'pact' },
          ui.btn('Restaurar', async () => { if (await D.confirm('Se restaurará esta versión. Puedes deshacerlo con Ctrl+Z.', { ok: 'Restaurar' })) { await ED.restoreVersion(v.id); m.close(); ED.toast('Versión restaurada'); } }, 'primary'),
          ui.btn('Eliminar', async () => { await db.deleteVersion(v.id); draw(); }, 'ghost danger')))));
    }
    m = D.modal({
      title: 'Versiones del proyecto', wide: true,
      body: h('div', {}, h('div', { class: 'btnrow' }, ui.btn('Guardar versión ahora', async () => { const name = await D.prompt('Nombre de la versión', 'Versión ' + new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })); if (!name) return; await ED.saveVersion(name, false); draw(); }, 'primary')), listEl),
      actions: [{ label: 'Cerrar', kind: 'ghost' }],
    });
    draw();
  };

  // ---------- Atajos ----------
  D.help = function () {
    const K = [
      ['Mover · Texto · Rectángulo · Botón · Imagen · Mano', 'V · T · U · B · I · H (o Espacio)'], ['Deshacer · Rehacer', 'Ctrl+Z · Ctrl+Shift+Z'], ['Guardar', 'Ctrl+S'],
      ['Duplicar · Copiar · Pegar', 'Ctrl+D · Ctrl+C · Ctrl+V'], ['Eliminar', 'Supr / Retroceso'], ['Mover 1 px · 10 px', 'Flechas · Shift+Flechas'],
      ['Agrupar · Desagrupar', 'Ctrl+G · Ctrl+Shift+G'], ['Adelante · Atrás', 'Ctrl+] · Ctrl+['], ['Al frente · Al fondo', 'Ctrl+Shift+] · Ctrl+Shift+['],
      ['Ocultar · Bloquear', 'Ctrl+Shift+H · Ctrl+Shift+L'], ['Selección múltiple', 'Shift+clic o arrastrar en vacío'], ['Capa exacta dentro de un grupo', 'Ctrl+clic'],
      ['Entrar a un grupo · editar texto', 'Doble clic o Enter'], ['Salir · Deseleccionar', 'Esc'], ['Zoom', 'Ctrl+rueda · Ctrl+ + / −'], ['Ajustar · 100%', 'Ctrl+0 · Ctrl+1'],
      ['Mover sin imán', 'Mantén Ctrl al arrastrar'], ['Mover en línea recta', 'Mantén Shift al arrastrar'], ['Proporcional al redimensionar', 'Shift en una esquina'],
    ];
    D.modal({ title: 'Atajos de teclado', wide: true, body: h('div', { class: 'keys' }, K.map((k) => h('div', {}, h('span', { text: k[0] }), h('kbd', { text: k[1] })))), actions: [{ label: 'Entendido', kind: 'primary' }] });
  };
  ED.on('help', D.help);
})(typeof window !== 'undefined' ? window : globalThis);
