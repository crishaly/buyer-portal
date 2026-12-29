const byId = (id) => document.getElementById(id);
const setText = (id, value) => { byId(id).textContent = value; };
const rubles = new Intl.NumberFormat('ru-RU', {
  style: 'currency', currency: 'RUB', minimumFractionDigits: 0,
});
const money = (kopecks) => rubles.format(kopecks / 100);
const stages = [
  { short: 'Получена', title: 'Заявка получена', note: 'Дальше подберём товары у поставщиков. Пока от вас ничего не требуется.' },
  { short: 'Подбор', title: 'Подбираем товары', note: 'Уточняем наличие тройника DN160/110 45° и готовим счёт. Пока от вас ничего не требуется.' },
  { short: 'Счёт', title: 'Счёт на 9 позиций готов', note: 'Проверьте предложенные товары и скачайте счёт. По тройнику ещё уточняем наличие.' },
];

function renderRows(items) {
  const rows = items.map((item) => {
    const row = document.createElement('tr');
    row.setAttribute('role', 'row');
    row.id = 'position-' + item.id;
    const pending = item.status === 'pending';
    if (pending) row.classList.add('pending');
    const values = [
      ['В вашей заявке', item.clientName],
      ['Предложение поставщика', pending ? 'Ожидает подбора' : item.supplierName],
      ['Количество', item.quantity + ' ' + item.unit],
      ['Цена за ед.', pending ? '—' : money(item.unitPriceKopecks)],
      ['Сумма', pending ? '—' : money(item.lineTotalKopecks)],
      ['Отгрузка', item.shippingEta?.replace(/(\d)-(\d)/, '$1–$2') ?? 'Пока неизвестна'],
    ];
    values.forEach(([label, value], index) => {
      const cell = document.createElement('td');
      cell.setAttribute('role', 'cell');
      cell.dataset.label = label;
      const content = document.createElement('span');
      content.textContent = value;
      cell.append(content);
      if (pending && index === 1) content.className = 'tag';
      row.append(cell);
    });
    return row;
  });
  byId('rows').replaceChildren(...rows);
}

function showStage(order, stageIndex) {
  const stage = stages[stageIndex];
  const ready = stageIndex === 2;
  const items = stageIndex === 0 ? order.items.map((item) => ({
    ...item, status: 'pending', shippingEta: null,
  })) : order.items;
  const matched = items.filter((item) => item.status === 'matched');
  const total = matched.reduce((sum, item) => sum + item.lineTotalKopecks, 0);

  setText('stage-title', stage.title);
  setText('stage-note', stage.note);
  setText('summary-title', ready ? 'Сумма по счёту' : 'Предварительная сумма');
  setText('total', matched.length ? money(total) : 'Пока неизвестна');
  setText('total-note', matched.length
    ? 'За 9 из 10 позиций. Итог может измениться после подбора последнего товара.'
    : 'Рассчитаем после подбора товаров.');
  setText('count', 'Подобрано ' + matched.length + ' из ' + items.length);
  byId('pending-note').hidden = matched.length !== items.length - 1;
  byId('invoice').hidden = !ready;
  byId('invoice-pending').hidden = ready;

  byId('steps').replaceChildren(...stages.map(({ short }, index) => {
    const step = document.createElement('li');
    const marker = document.createElement('span');
    marker.className = 'step-state';
    marker.textContent = index < stageIndex ? 'Пройден' : index === stageIndex ? 'Сейчас' : 'Далее';
    step.append(marker, short);
    if (index < stageIndex) step.className = 'done';
    if (index === stageIndex) step.setAttribute('aria-current', 'step');
    return step;
  }));
  renderRows(items);
}

async function start() {
  const response = await fetch('./materials/order.json');
  if (!response.ok) throw new Error('Order unavailable');
  const order = await response.json();
  setText('number', 'Заявка № ' + order.number);
  setText('buyer', order.payer.name);
  const fields = [['Организация', order.payer.name], ['ИНН', order.payer.inn],
    ['КПП', order.payer.kpp], ['Адрес', order.payer.address], ['Эл. почта', order.payer.email]];
  for (const [label, value] of fields) {
    const term = document.createElement('dt');
    const detail = document.createElement('dd');
    term.textContent = label;
    detail.textContent = value;
    byId('payer').append(term, detail);
  }
  const control = byId('scenario');
  const labels = document.querySelectorAll('.demo-labels button');
  function updateScenario() {
    const index = control.valueAsNumber;
    control.setAttribute('aria-valuetext', stages[index].short);
    byId('demo-track').dataset.stage = control.value;
    for (const label of labels) {
      if (label.value === control.value) label.setAttribute('aria-current', 'true');
      else label.removeAttribute('aria-current');
    }
    showStage(order, index);
  }

  control.addEventListener('input', updateScenario);
  for (const label of labels) {
    label.addEventListener('click', () => {
      control.value = label.value;
      updateScenario();
    });
  }
  updateScenario();
  byId('loading').hidden = true;
  byId('portal').hidden = false;
}

start().catch(() => setText('loading', 'Не удалось загрузить заявку. Обновите страницу.'));
