document.getElementById('year').textContent = new Date().getFullYear();

const slotsContainer = document.getElementById('slotsContainer');
const modalOverlay = document.getElementById('modalOverlay');
const selectedSlotLabel = document.getElementById('selectedSlotLabel');
const bookingForm = document.getElementById('bookingForm');
const formMsg = document.getElementById('formMsg');
const cancelModalBtn = document.getElementById('cancelModalBtn');
const confirmBookingBtn = document.getElementById('confirmBookingBtn');

let currentSlot = null;

const WEEKDAYS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

function formatDateLabel(dateStr) {
  // dateStr: YYYY-MM-DD
  const [y, m, d] = dateStr.split('-').map(Number);
  const dateObj = new Date(y, m - 1, d);
  const weekday = WEEKDAYS[dateObj.getDay()];
  return `${weekday}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

async function loadSlots() {
  slotsContainer.innerHTML = '<p class="empty-msg">Carregando horários disponíveis...</p>';
  try {
    const res = await fetch('/api/slots');
    if (!res.ok) throw new Error('Falha ao buscar horários');
    const slots = await res.json();
    renderSlots(slots);
  } catch (err) {
    slotsContainer.innerHTML = '<p class="empty-msg">Não foi possível carregar os horários agora. Tente atualizar a página.</p>';
  }
}

function renderSlots(slots) {
  if (!slots.length) {
    slotsContainer.innerHTML = '<p class="empty-msg">Nenhum horário disponível no momento. Volte em breve! 💕</p>';
    return;
  }

  const byDate = {};
  for (const slot of slots) {
    if (!byDate[slot.date]) byDate[slot.date] = [];
    byDate[slot.date].push(slot);
  }

  const dates = Object.keys(byDate).sort();
  slotsContainer.innerHTML = '';

  for (const date of dates) {
    const group = document.createElement('div');
    group.className = 'date-group';

    const title = document.createElement('h3');
    title.textContent = formatDateLabel(date);
    group.appendChild(title);

    const row = document.createElement('div');
    row.className = 'slots-row';

    byDate[date]
      .sort((a, b) => a.time.localeCompare(b.time))
      .forEach(slot => {
        const btn = document.createElement('button');
        btn.className = 'slot-btn';
        btn.textContent = slot.time;
        btn.addEventListener('click', () => openModal(slot, date));
        row.appendChild(btn);
      });

    group.appendChild(row);
    slotsContainer.appendChild(group);
  }
}

function openModal(slot, date) {
  currentSlot = slot;
  selectedSlotLabel.textContent = `${formatDateLabel(date)} às ${slot.time}`;
  formMsg.textContent = '';
  formMsg.className = 'form-msg';
  bookingForm.reset();
  modalOverlay.classList.add('open');
}

function closeModal() {
  modalOverlay.classList.remove('open');
  currentSlot = null;
}

cancelModalBtn.addEventListener('click', closeModal);
modalOverlay.addEventListener('click', (e) => {
  if (e.target === modalOverlay) closeModal();
});

bookingForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!currentSlot) return;

  const name = document.getElementById('clientName').value.trim();
  const phone = document.getElementById('clientPhone').value.trim();

  if (!name || !phone) {
    formMsg.textContent = 'Preencha nome e telefone.';
    formMsg.className = 'form-msg error';
    return;
  }

  confirmBookingBtn.disabled = true;
  formMsg.textContent = '';
  formMsg.className = 'form-msg';

  try {
    const res = await fetch('/api/book', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slotId: currentSlot.id, name, phone }),
    });
    const data = await res.json();

    if (!res.ok) {
      formMsg.textContent = data.error || 'Esse horário não está mais disponível. Escolha outro.';
      formMsg.className = 'form-msg error';
      confirmBookingBtn.disabled = false;
      await loadSlots();
      setTimeout(closeModal, 1800);
      return;
    }

    formMsg.textContent = 'Agendamento confirmado! Te esperamos no studio. 💖';
    formMsg.className = 'form-msg success';
    await loadSlots();
    setTimeout(closeModal, 1600);
  } catch (err) {
    formMsg.textContent = 'Erro de conexão. Tente novamente.';
    formMsg.className = 'form-msg error';
  } finally {
    confirmBookingBtn.disabled = false;
  }
});

loadSlots();
