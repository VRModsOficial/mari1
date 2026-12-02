(() => {
  'use strict';

  /* ---------- utilidades ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

  // Cria elementos sem usar innerHTML (todo texto entra como texto puro = seguro).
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

  const todayBRT = () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
  const addDays = (iso, n) => {
    const d = new Date(iso + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  function dayLabel(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    const s = new Date(y, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  const shortDate = (iso) => iso.split('-').reverse().join('/');

  async function api(path, options) {
    const res = await fetch(path, options);
    let data = null;
    try { data = await res.json(); } catch { /* sem corpo */ }
    if (!res.ok) {
      const msg = (data && data.error) || `Não foi possível falar com o servidor (código ${res.status}). Tente novamente em instantes.`;
      throw Object.assign(new Error(msg), { status: res.status });
    }
    return data;
  }

  /* ---------- estado ---------- */
  let services = [];
  let settings = { whatsapp: '', instagram: '', banner: '' };
  let currentSlot = null;

  const serviceById = (id) => services.find((s) => s.id === id) || null;
  const priceText = (s) => (s && s.finalPrice != null ? BRL.format(s.finalPrice) : null);

  /* ---------- configurações (aviso, WhatsApp, Instagram) ---------- */
  function applySettings() {
    const banner = settings.banner;
    $('#announce').hidden = !banner;
    $('#announceText').textContent = banner || '';

    const wa = settings.whatsapp ? `https://wa.me/${settings.whatsapp}` : '';
    for (const id of ['whatsFloat', 'footWhats']) {
      const a = $('#' + id);
      a.hidden = !wa;
      if (wa) a.href = wa + '?text=' + encodeURIComponent('Olá! Vim pelo site e gostaria de agendar cílios.');
    }
    const ig = $('#footInsta');
    ig.hidden = !settings.instagram;
    if (settings.instagram) {
      ig.href = `https://instagram.com/${settings.instagram}`;
      ig.textContent = '@' + settings.instagram;
    }
  }

  /* ---------- estilos ---------- */
  function priceBlock(s) {
    const row = el('div', { class: 'price-row' });
    if (s.finalPrice == null) {
      row.append(el('span', { class: 'price-ask', text: s.discountPercent ? `${s.discountPercent}% de desconto · consulte o valor` : 'Consulte o valor' }));
      return row;
    }
    row.append(el('span', { class: 'price-now', text: BRL.format(s.finalPrice) }));
    if (s.discountPercent > 0) row.append(el('span', { class: 'price-old', text: BRL.format(s.price) }));
    return row;
  }

  function renderServices() {
    const grid = $('#servicesGrid');
    grid.replaceChildren();
    if (!services.length) {
      grid.append(el('p', { class: 'empty-msg', text: 'Em breve, novidades por aqui. ♡' }));
      return;
    }
    for (const s of services) {
      grid.append(
        el('article', { class: 'service-card reveal' },
          el('div', { class: 'service-photo' },
            el('img', { src: s.image, alt: `Cílios estilo ${s.name}`, loading: 'lazy' }),
            s.discountPercent > 0 && el('span', { class: 'discount-badge', text: `-${s.discountPercent}%` })),
          el('div', { class: 'service-body' },
            el('h3', { text: s.name }),
            el('p', { text: s.description }),
            priceBlock(s),
            el('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: () => chooseService(s.id) }, 'Quero este estilo'))));
    }
    observeReveals();

    // Opções do seletor de estilo no agendamento
    const select = $('#serviceSelect');
    const keep = select.value;
    select.replaceChildren(el('option', { value: '' }, 'Ainda não sei — escolho no atendimento'));
    for (const s of services) {
      const p = priceText(s);
      select.append(el('option', { value: s.id }, p ? `${s.name} — ${p}` : s.name));
    }
    if (serviceById(keep)) select.value = keep;
  }

  function chooseService(id) {
    $('#serviceSelect').value = id;
    $('#agendar').scrollIntoView({ behavior: 'smooth' });
    const box = $('.booking-top');
    box.animate([{ background: '#FFE3F1' }, { background: 'transparent' }], { duration: 1400 });
  }

  /* ---------- horários ---------- */
  async function loadSlots() {
    const box = $('#slotsContainer');
    try {
      renderSlots(await api('/api/slots'));
    } catch {
      box.replaceChildren(el('p', { class: 'empty-msg', text: 'Não foi possível carregar os horários agora. Atualize a página.' }));
    }
  }

  function renderSlots(slots) {
    const box = $('#slotsContainer');
    box.replaceChildren();
    if (!slots.length) {
      box.append(el('p', { class: 'empty-msg', text: 'Nenhum horário disponível no momento. Volte em breve ♡' }));
      return;
    }
    const byDate = {};
    for (const s of slots) (byDate[s.date] ||= []).push(s);
    const today = todayBRT();
    const tomorrow = addDays(today, 1);

    for (const date of Object.keys(byDate).sort()) {
      const tag = date === today ? 'Hoje' : date === tomorrow ? 'Amanhã' : null;
      box.append(
        el('div', { class: 'day' },
          el('h3', { class: 'day-title' }, dayLabel(date), tag && el('span', { class: 'day-tag', text: tag })),
          el('div', { class: 'slots-row' },
            byDate[date].sort((a, b) => a.time.localeCompare(b.time)).map((slot) =>
              el('button', { class: 'slot-btn', type: 'button', onclick: () => openModal(slot) }, slot.time)))));
    }
  }

  /* ---------- modal ---------- */
  const overlay = $('#modalOverlay');
  const form = $('#bookingForm');
  const formMsg = $('#formMsg');
  const confirmBtn = $('#confirmBookingBtn');

  function summaryRows(slot, service) {
    const rows = [['Data', `${dayLabel(slot.date)}`], ['Horário', slot.time]];
    rows.push(['Estilo', service ? service.name : 'A definir no atendimento']);
    const p = priceText(service);
    if (p) rows.push(['Valor', p]);
    return rows.map(([k, v]) => el('div', {}, el('span', { text: k }), el('b', { text: v })));
  }

  function openModal(slot) {
    currentSlot = slot;
    const service = serviceById($('#serviceSelect').value);
    $('#summary').replaceChildren(...summaryRows(slot, service));
    $('#modalForm').hidden = false;
    $('#modalDone').hidden = true;
    form.reset();
    formMsg.textContent = '';
    formMsg.className = 'form-msg';
    confirmBtn.disabled = false;
    $('#cancelModalBtn').textContent = 'Cancelar';
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
    setTimeout(() => $('#clientName').focus(), 50);
  }

  function closeModal() {
    overlay.classList.remove('open');
    document.body.style.overflow = '';
    currentSlot = null;
  }

  $('#cancelModalBtn').addEventListener('click', closeModal);
  $('#doneCloseBtn').addEventListener('click', closeModal);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && overlay.classList.contains('open')) closeModal(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentSlot) return;
    const name = $('#clientName').value.trim();
    const phone = $('#clientPhone').value.trim();
    const digits = phone.replace(/\D/g, '');

    if (name.length < 2) return showError('Informe seu nome.');
    if (digits.length < 10 || digits.length > 13) return showError('Informe um telefone válido com DDD.');

    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Confirmando...';
    const service = serviceById($('#serviceSelect').value);
    try {
      const res = await api('/api/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slotId: currentSlot.id, name, phone,
          serviceId: service ? service.id : '',
          website: $('#website').value,
        }),
      });
      showDone(currentSlot, service, name);
      loadSlots();
      return res;
    } catch (err) {
      showError(err.message);
      if (err.status === 409) {
        $('#cancelModalBtn').textContent = 'Ver outros horários';
        loadSlots();
        return;
      }
      confirmBtn.disabled = false;
    } finally {
      confirmBtn.textContent = 'Confirmar agendamento';
    }
  });

  function showError(msg) {
    formMsg.textContent = msg;
    formMsg.className = 'form-msg error';
  }

  function showDone(slot, service, name) {
    $('#doneSummary').replaceChildren(...summaryRows(slot, service));
    $('#modalForm').hidden = true;
    $('#modalDone').hidden = false;
    const wa = $('#doneWhats');
    if (settings.whatsapp) {
      const text = `Olá! Aqui é ${name}. Acabei de agendar pelo site: ${dayLabel(slot.date)} (${shortDate(slot.date)}) às ${slot.time}` +
        (service ? `, estilo ${service.name}.` : '.');
      wa.href = `https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(text)}`;
      wa.hidden = false;
    } else {
      wa.hidden = true;
    }
  }

  /* ---------- menu mobile, animações, ano ---------- */
  const header = $('#siteHeader');
  $('#menuBtn').addEventListener('click', () => {
    const open = header.classList.toggle('nav-open');
    $('#menuBtn').setAttribute('aria-expanded', String(open));
  });
  $('#nav').addEventListener('click', (e) => {
    if (e.target.tagName === 'A') {
      header.classList.remove('nav-open');
      $('#menuBtn').setAttribute('aria-expanded', 'false');
    }
  });

  let observer = null;
  function observeReveals() {
    const items = document.querySelectorAll('.reveal:not(.in)');
    if (!('IntersectionObserver' in window)) { items.forEach((n) => n.classList.add('in')); return; }
    observer ||= new IntersectionObserver((entries) => {
      for (const en of entries) if (en.isIntersecting) { en.target.classList.add('in'); observer.unobserve(en.target); }
    }, { threshold: 0.12 });
    items.forEach((n) => observer.observe(n));
  }

  $('#year').textContent = new Date().getFullYear();

  /* ---------- início ---------- */
  async function init() {
    observeReveals();
    const [svc, set] = await Promise.allSettled([api('/api/services'), api('/api/settings')]);
    if (svc.status === 'fulfilled') services = svc.value;
    else $('#servicesGrid').replaceChildren(el('p', { class: 'empty-msg', text: 'Não foi possível carregar os estilos. Atualize a página.' }));
    if (set.status === 'fulfilled') settings = set.value;
    applySettings();
    if (svc.status === 'fulfilled') renderServices();
    loadSlots();
  }
  init();

  // Mantém a lista de horários atualizada enquanto a cliente está na página.
  setInterval(() => { if (!overlay.classList.contains('open') && !document.hidden) loadSlots(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !overlay.classList.contains('open')) loadSlots(); });
})();
