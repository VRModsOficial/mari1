(() => {
  'use strict';

  /* ---------- utilidades ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

  // Cria elementos sem innerHTML: todo texto vindo do banco entra como texto puro.
  function el(tag, props = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) {
      if (kid != null && kid !== false) n.append(kid.nodeType ? kid : document.createTextNode(kid));
    }
    return n;
  }

  const nowBRT = () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 16);
  const todayBRT = () => nowBRT().slice(0, 10);
  const br = (iso) => iso.split('-').reverse().join('/');
  const WEEK = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const weekday = (iso) => WEEK[new Date(iso + 'T12:00:00Z').getUTCDay()];
  const longDay = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    const s = new Date(y, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  };

  let toastTimer;
  function toast(msg, type = '') {
    const t = $('#toast');
    t.textContent = msg;
    t.className = `toast show ${type}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
  }

  async function api(path, options = {}) {
    const opts = { ...options };
    if (opts.body !== undefined && typeof opts.body !== 'string') {
      opts.headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
      opts.body = JSON.stringify(opts.body);
    }
    const res = await fetch(path, opts);
    let data = null;
    try { data = await res.json(); } catch { /* sem corpo */ }
    if (res.status === 401 && path !== '/api/login') {
      showLogin();
      throw Object.assign(new Error('Sessão expirada. Entre novamente.'), { status: 401 });
    }
    if (!res.ok) {
      const msg = (data && data.error) ||
        `O servidor do site não respondeu (código ${res.status}). As "functions" do Netlify provavelmente não foram publicadas: veja o README, seção "Como publicar".`;
      throw Object.assign(new Error(msg), { status: res.status });
    }
    return data;
  }

  /* ---------- login / sessão ---------- */
  const loginView = $('#loginView');
  const appView = $('#app');

  function showLogin() {
    appView.hidden = true;
    loginView.hidden = false;
  }
  function showApp() {
    loginView.hidden = true;
    appView.hidden = false;
    loadAll();
  }

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#loginBtn');
    const msg = $('#loginMsg');
    msg.textContent = '';
    btn.disabled = true;
    try {
      await api('/api/login', {
        method: 'POST',
        body: { username: $('#username').value.trim(), password: $('#password').value },
      });
      $('#loginForm').reset();
      showApp();
    } catch (err) {
      msg.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  });

  $('#logoutBtn').addEventListener('click', async () => {
    if (dirty && !confirm('Há alterações não salvas nos estilos. Sair mesmo assim?')) return;
    dirty = false;
    await fetch('/api/logout', { method: 'POST' });
    showLogin();
  });

  /* ---------- abas ---------- */
  function openTab(name) {
    for (const b of document.querySelectorAll('.tabs button')) b.classList.toggle('active', b.dataset.tab === name);
    for (const p of document.querySelectorAll('.tab-panel')) p.hidden = p.id !== `tab-${name}`;
    history.replaceState(null, '', `#${name}`);
  }
  for (const b of document.querySelectorAll('.tabs button')) b.addEventListener('click', () => openTab(b.dataset.tab));

  /* =========================================================
     AGENDAMENTOS
     ========================================================= */
  let bookings = [];

  async function loadBookings() {
    bookings = await api('/api/bookings');
    renderBookings();
  }

  const waLink = (phone) => {
    let d = String(phone).replace(/\D/g, '');
    if (d.length <= 11) d = '55' + d;
    return `https://wa.me/${d}`;
  };

  function renderBookings() {
    const filter = $('#bookingFilter').value;
    const now = nowBRT();
    const upcoming = bookings.filter((b) => b.id >= now).sort((a, b) => a.id.localeCompare(b.id));
    const past = bookings.filter((b) => b.id < now).sort((a, b) => b.id.localeCompare(a.id));
    $('#countBookings').textContent = upcoming.length;

    const rows = filter === 'upcoming' ? upcoming : filter === 'past' ? past : [...upcoming, ...past];
    const list = $('#bookingsList');
    list.replaceChildren();
    if (!rows.length) {
      list.append(el('div', { class: 'empty', text: filter === 'past' ? 'Nenhum agendamento passado.' : 'Nenhum agendamento por enquanto. Quando uma cliente agendar, aparece aqui.' }));
      return;
    }
    for (const b of rows) list.append(bookingCard(b, b.id < now));
  }

  function bookingCard(b, isPast) {
    const actions = el('div', { class: 'booking-actions' });
    const showDefault = () => {
      actions.replaceChildren(el('button', { class: 'btn btn-danger btn-sm', type: 'button', onclick: showConfirm }, 'Cancelar'));
    };
    const showConfirm = () => {
      actions.replaceChildren(
        el('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: () => cancelBooking(b, true) }, 'Cancelar e reabrir horário'),
        el('button', { class: 'btn btn-danger btn-sm', type: 'button', onclick: () => cancelBooking(b, false) }, 'Cancelar sem reabrir'),
        el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: showDefault }, 'Voltar'));
    };
    showDefault();

    const meta = [];
    if (b.serviceName) {
      meta.push(el('span', {}, 'Estilo: ', el('b', { text: b.serviceName })));
      if (b.price != null) meta.push(' · ', el('b', { text: BRL.format(b.price) }));
    } else {
      meta.push('Estilo: a definir');
    }
    const created = b.createdAt ? new Date(b.createdAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';

    return el('article', { class: `booking${isPast ? ' past' : ''}` },
      el('div', { class: 'when' }, el('b', { text: br(b.date).slice(0, 5) }), el('span', { text: `${weekday(b.date)} · ${b.time}` })),
      el('div', { class: 'who' },
        el('strong', { text: b.name }),
        el('a', { href: waLink(b.phone), target: '_blank', rel: 'noopener' }, b.phone, ' · abrir WhatsApp'),
        el('div', { class: 'meta' }, meta, created && el('div', { text: `Agendado em ${created}` }))),
      actions);
  }

  async function cancelBooking(b, reopen) {
    try {
      await api(`/api/bookings?id=${encodeURIComponent(b.id)}${reopen ? '&reopen=1' : ''}`, { method: 'DELETE' });
      toast(reopen ? 'Agendamento cancelado e horário reaberto.' : 'Agendamento cancelado.', 'ok');
      await Promise.all([loadBookings(), loadSlots()]);
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  $('#bookingFilter').addEventListener('change', renderBookings);

  /* =========================================================
     HORÁRIOS
     ========================================================= */
  let slots = [];
  const pickedDates = [];
  const pickedTimes = new Set();
  const extraTimes = new Set();

  async function loadSlots() {
    slots = await api('/api/slots?all=1');
    renderSlots();
  }

  function renderSlots() {
    const future = slots.filter((s) => !s.past);
    const past = slots.filter((s) => s.past);
    $('#countSlots').textContent = future.length;
    $('#clearPastBtn').hidden = !past.length;
    $('#clearPastBtn').textContent = `Limpar horários passados (${past.length})`;

    const box = $('#slotsList');
    box.replaceChildren();
    if (!future.length) {
      box.append(el('div', { class: 'empty', text: 'Nenhum horário livre. Adicione acima para as clientes poderem agendar.' }));
      return;
    }
    const byDate = {};
    for (const s of future) (byDate[s.date] ||= []).push(s);
    for (const date of Object.keys(byDate).sort()) {
      box.append(
        el('div', { class: 'day-block' },
          el('h3', { text: longDay(date) }),
          el('div', { class: 'chips' },
            byDate[date].sort((a, b) => a.time.localeCompare(b.time)).map((s) =>
              el('span', { class: 'chip' }, s.time,
                el('button', { type: 'button', 'aria-label': `Remover ${s.time} de ${br(date)}`, onclick: () => removeSlot(s) }, '×'))))));
    }
  }

  async function removeSlot(s) {
    try {
      await api(`/api/slots?id=${encodeURIComponent(s.id)}`, { method: 'DELETE' });
      await loadSlots();
    } catch (err) { toast(err.message, 'error'); }
  }

  $('#clearPastBtn').addEventListener('click', async () => {
    try {
      const r = await api('/api/slots?past=1', { method: 'DELETE' });
      toast(`${r.removed} horário(s) passado(s) removido(s).`, 'ok');
      await loadSlots();
    } catch (err) { toast(err.message, 'error'); }
  });

  // chips de datas
  function renderDateChips() {
    $('#dateChips').replaceChildren(...pickedDates.map((d) =>
      el('span', { class: 'chip' }, `${weekday(d)} ${br(d).slice(0, 5)}`,
        el('button', { type: 'button', 'aria-label': `Tirar ${br(d)}`, onclick: () => { pickedDates.splice(pickedDates.indexOf(d), 1); renderDateChips(); } }, '×'))));
  }
  function addPickedDate() {
    const input = $('#slotDate');
    const v = input.value;
    if (!v) return false;
    if (v < todayBRT()) { toast('Essa data já passou.', 'error'); return false; }
    if (!pickedDates.includes(v)) { pickedDates.push(v); pickedDates.sort(); }
    input.value = '';
    renderDateChips();
    return true;
  }
  $('#addDateBtn').addEventListener('click', () => { if (!addPickedDate()) toast('Escolha uma data no calendário.', 'error'); });
  $('#slotDate').min = todayBRT();

  // chips de horários
  const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const fmt = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

  function renderTimeChips() {
    const step = Number($('#stepSelect').value);
    const all = new Set(extraTimes);
    for (let m = 8 * 60; m <= 20 * 60; m += step) all.add(fmt(m));
    const box = $('#timeChips');
    box.replaceChildren(...[...all].sort().map((t) =>
      el('button', {
        class: `chip${pickedTimes.has(t) ? ' on' : ''}`, type: 'button', 'aria-pressed': String(pickedTimes.has(t)),
        onclick: () => { pickedTimes.has(t) ? pickedTimes.delete(t) : pickedTimes.add(t); renderTimeChips(); },
      }, t)));
  }
  $('#stepSelect').addEventListener('change', renderTimeChips);
  $('#addTimeBtn').addEventListener('click', () => {
    const v = $('#customTime').value;
    if (!v) return toast('Escolha o horário no relógio.', 'error');
    extraTimes.add(v);
    pickedTimes.add(v);
    $('#customTime').value = '';
    renderTimeChips();
  });

  $('#createSlotsBtn').addEventListener('click', async () => {
    const msg = $('#slotMsg');
    msg.textContent = '';
    msg.className = 'form-msg';
    if ($('#slotDate').value) addPickedDate();
    if (!pickedDates.length) { msg.textContent = 'Escolha pelo menos um dia.'; msg.className = 'form-msg error'; return; }
    if (!pickedTimes.size) { msg.textContent = 'Marque pelo menos um horário.'; msg.className = 'form-msg error'; return; }

    const btn = $('#createSlotsBtn');
    btn.disabled = true;
    const total = { created: 0, existing: 0, booked: 0, past: 0 };
    try {
      for (const date of pickedDates) {
        const r = await api('/api/slots', { method: 'POST', body: { date, times: [...pickedTimes] } });
        for (const k of Object.keys(total)) total[k] += r[k] || 0;
      }
      const parts = [`${total.created} horário(s) adicionado(s)`];
      if (total.existing) parts.push(`${total.existing} já existiam`);
      if (total.booked) parts.push(`${total.booked} já reservado(s)`);
      if (total.past) parts.push(`${total.past} já passou/passaram`);
      pickedDates.length = 0;
      renderDateChips();
      await loadSlots();
      msg.textContent = parts.join(' · ') + '.';
      msg.className = 'form-msg ok';
    } catch (err) {
      msg.textContent = err.message;
      msg.className = 'form-msg error';
    } finally {
      btn.disabled = false;
    }
  });

  /* =========================================================
     ESTILOS E PREÇOS
     ========================================================= */
  let svc = [];
  let dirty = false;

  function setDirty(v) {
    dirty = v;
    $('#saveBar').hidden = !v;
  }
  window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  async function loadServices() {
    const list = await api('/api/services?all=1');
    svc = list.map(({ finalPrice, ...s }) => s);
    setDirty(false);
    renderServices();
  }

  function finalText(s) {
    if (s.price == null) {
      return el('span', { class: 'muted' }, 'Sem preço: o site mostra ', el('b', { text: '"Consulte o valor"' }), '.');
    }
    const pct = Number(s.discountPercent) || 0;
    const fin = Math.round(s.price * (1 - pct / 100) * 100) / 100;
    return pct > 0
      ? el('span', {}, 'Preço no site: ', el('b', { text: BRL.format(fin) }), ` (de ${BRL.format(s.price)}, economia de ${BRL.format(s.price - fin)})`)
      : el('span', {}, 'Preço no site: ', el('b', { text: BRL.format(fin) }));
  }

  function renderServices() {
    const box = $('#servicesList');
    box.replaceChildren(...svc.map((s, i) => serviceCard(s, i)));
  }

  function serviceCard(s, i) {
    const final = el('div', { class: 'final' }, finalText(s));
    const updateFinal = () => final.replaceChildren(finalText(s));
    const touch = () => setDirty(true);

    const img = el('img', { src: s.image, alt: s.name ? `Foto de ${s.name}` : 'Foto do estilo' });
    const photoBox = el('div', { class: 'svc-photo' });
    const fileInput = el('input', { type: 'file', accept: 'image/*', hidden: true });
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      if (!file) return;
      photoBox.classList.add('loading');
      try {
        const dataUrl = await fileToJpegDataUrl(file);
        const { url } = await api('/api/image', { method: 'POST', body: { dataUrl } });
        s.image = url;
        img.src = url;
        touch();
        toast('Foto enviada. Toque em "Salvar alterações" para publicar.', 'ok');
      } catch (err) {
        toast(err.message || 'Não foi possível enviar a foto.', 'error');
      } finally {
        photoBox.classList.remove('loading');
      }
    });
    photoBox.append(img, el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => fileInput.click() }, 'Trocar foto'), fileInput);

    const name = el('input', { type: 'text', maxlength: 60, value: s.name, placeholder: 'Ex.: Volume Russo' });
    name.addEventListener('input', () => { s.name = name.value; touch(); });

    const desc = el('textarea', { maxlength: 220, placeholder: 'Descreva o efeito deste estilo' }, s.description);
    desc.addEventListener('input', () => { s.description = desc.value; touch(); });

    const price = el('input', { type: 'number', min: 0, max: 99999, step: '0.01', inputmode: 'decimal', placeholder: 'Ex.: 150', value: s.price ?? '' });
    price.addEventListener('input', () => { s.price = price.value === '' ? null : Number(price.value); updateFinal(); touch(); });

    const disc = el('input', { type: 'number', min: 0, max: 90, step: '1', inputmode: 'numeric', value: s.discountPercent || 0 });
    disc.addEventListener('input', () => { s.discountPercent = Math.min(90, Math.max(0, Math.round(Number(disc.value) || 0))); updateFinal(); touch(); });

    const active = el('input', { type: 'checkbox', checked: s.active !== false });
    active.addEventListener('change', () => { s.active = active.checked; card.classList.toggle('hidden-svc', !s.active); touch(); });

    const card = el('article', { class: `svc${s.active === false ? ' hidden-svc' : ''}` },
      photoBox,
      el('div', { class: 'svc-fields' },
        el('div', { class: 'field' }, el('label', { text: 'Nome do estilo' }), name),
        el('div', { class: 'field' }, el('label', { text: 'Descrição' }), desc),
        el('div', { class: 'two' },
          el('div', { class: 'field' }, el('label', { text: 'Preço (R$)' }), price),
          el('div', { class: 'field' }, el('label', { text: 'Desconto (%)' }), disc)),
        final,
        el('div', { class: 'svc-footer' },
          el('label', { class: 'switch' }, active, 'Visível no site'),
          el('div', { class: 'svc-tools' },
            el('button', { class: 'icon-btn', type: 'button', title: 'Subir', 'aria-label': 'Mover para cima', disabled: i === 0, onclick: () => move(i, -1) }, '↑'),
            el('button', { class: 'icon-btn', type: 'button', title: 'Descer', 'aria-label': 'Mover para baixo', disabled: i === svc.length - 1, onclick: () => move(i, 1) }, '↓'),
            el('button', { class: 'btn btn-danger btn-sm', type: 'button', onclick: () => removeService(i) }, 'Excluir')))));
    return card;
  }

  function move(i, dir) {
    const j = i + dir;
    if (j < 0 || j >= svc.length) return;
    [svc[i], svc[j]] = [svc[j], svc[i]];
    setDirty(true);
    renderServices();
  }

  function removeService(i) {
    if (svc.length <= 1) return toast('Mantenha pelo menos um estilo (ou deixe-o oculto).', 'error');
    if (!confirm(`Excluir o estilo "${svc[i].name || 'sem nome'}"? Para só esconder do site, use "Visível no site".`)) return;
    svc.splice(i, 1);
    setDirty(true);
    renderServices();
  }

  $('#addServiceBtn').addEventListener('click', () => {
    svc.push({ id: `novo-${Math.random().toString(36).slice(2, 8)}`, name: '', description: '', price: null, discountPercent: 0, image: 'images/placeholder.jpg', active: true });
    setDirty(true);
    renderServices();
    const last = $('#servicesList').lastElementChild;
    last.scrollIntoView({ behavior: 'smooth', block: 'center' });
    last.querySelector('input[type=text]').focus();
  });

  $('#saveServicesBtn').addEventListener('click', async () => {
    const bad = svc.findIndex((s) => !String(s.name).trim());
    if (bad !== -1) {
      toast('Dê um nome para todos os estilos antes de salvar.', 'error');
      $('#servicesList').children[bad].querySelector('input[type=text]').focus();
      return;
    }
    const btn = $('#saveServicesBtn');
    btn.disabled = true;
    try {
      const saved = await api('/api/services', { method: 'PUT', body: { services: svc } });
      svc = saved.map(({ finalPrice, ...s }) => s);
      setDirty(false);
      renderServices();
      toast('Estilos salvos! O site já está atualizado.', 'ok');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  // Reduz a foto no próprio navegador (máx. 1000px) antes de enviar: rápido e leve.
  async function fileToJpegDataUrl(file, max = 1000) {
    if (!file.type.startsWith('image/')) throw new Error('Escolha um arquivo de imagem.');
    let bmp;
    try {
      bmp = await createImageBitmap(file);
    } catch {
      throw new Error('Não consegui abrir essa foto. Tente uma JPG ou PNG.');
    }
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * k);
    canvas.height = Math.round(bmp.height * k);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    for (const q of [0.86, 0.74, 0.6]) {
      const url = canvas.toDataURL('image/jpeg', q);
      if (url.length * 0.75 < 1_700_000) return url;
    }
    throw new Error('Foto muito pesada. Tente uma menor.');
  }

  /* =========================================================
     CONFIGURAÇÕES
     ========================================================= */
  async function loadSettings() {
    const s = await api('/api/settings');
    $('#setWhats').value = s.whatsapp || '';
    $('#setInsta').value = s.instagram ? '@' + s.instagram : '';
    $('#setBanner').value = s.banner || '';
  }

  $('#settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('#settingsMsg');
    msg.textContent = '';
    msg.className = 'form-msg';
    try {
      const s = await api('/api/settings', {
        method: 'PUT',
        body: { whatsapp: $('#setWhats').value, instagram: $('#setInsta').value, banner: $('#setBanner').value },
      });
      $('#setWhats').value = s.whatsapp;
      $('#setInsta').value = s.instagram ? '@' + s.instagram : '';
      msg.textContent = 'Configurações salvas!';
      msg.className = 'form-msg ok';
      toast('Configurações salvas.', 'ok');
    } catch (err) {
      msg.textContent = err.message;
      msg.className = 'form-msg error';
    }
  });

  /* ---------- início ---------- */
  async function loadAll() {
    const results = await Promise.allSettled([loadBookings(), loadSlots(), loadServices(), loadSettings()]);
    const failed = results.find((r) => r.status === 'rejected' && r.reason.status !== 401);
    if (failed) toast(failed.reason.message, 'error');
    renderTimeChips();
    const tab = location.hash.slice(1);
    if (['bookings', 'slots', 'services', 'settings'].includes(tab)) openTab(tab);
  }

  (async () => {
    try {
      const s = await api('/api/session');
      if (s.authenticated) showApp(); else showLogin();
    } catch { showLogin(); }
  })();
})();
