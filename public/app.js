const byId = (id) => document.getElementById(id);
const setText = (id, value) => { byId(id).textContent = value; };
const rubles = new Intl.NumberFormat('ru-RU', {
  style: 'currency', currency: 'RUB', minimumFractionDigits: 0,
});
const money = (kopecks) => rubles.format(kopecks / 100);
const stages = [
  { short: 'Получена', step: 'Заявка получена', title: 'Заявка получена', note: 'Дальше подберём товары у поставщиков. Пока от вас ничего не требуется.' },
  { short: 'Подбор', step: 'Подбираем товары', title: 'Подбираем товары', note: 'Уточняем наличие тройника DN160/110 45° и готовим счёт. Пока от вас ничего не требуется.' },
  { short: 'Счёт', step: 'Счёт готов', title: 'Счёт на 9 позиций готов', note: 'Проверьте подобранные товары и их стоимость.' },
];

function renderName(container, name) {
  const pattern = /((?:DN|Ду)\s*\d+(?:\/\d+)?(?:×\d+(?:,\d+)?)?|SN\d+|\d+(?:,\d+)?\s*(?:мм|м)(?![а-я])|\d+°)/gi;
  for (const [index, piece] of name.split(pattern).entries()) {
    if (index % 2 === 0) {
      container.append(piece);
    } else {
      const spec = document.createElement('span');
      spec.className = 'product-spec';
      spec.textContent = piece;
      container.append(spec);
    }
  }
}

function renderRows(items) {
  const rows = items.map((item) => {
    const row = document.createElement('tr');
    row.setAttribute('role', 'row');
    row.tabIndex = -1;
    row.id = 'position-' + item.id;
    const pending = item.status === 'pending';
    if (pending) row.classList.add('pending');
    if (item.shippingEta?.startsWith('5-7')) row.classList.add('longer-shipping');
    const values = [
      ['Вы запросили', item.clientName],
      ['Предлагаем', pending ? 'Ожидает подбора' : item.supplierName],
      ['Количество', item.quantity + ' ' + item.unit],
      ['Цена за ед.', pending ? '—' : money(item.unitPriceKopecks)],
      ['Сумма', pending ? '—' : money(item.lineTotalKopecks)],
      ['Отгрузка', item.shippingEta?.replace(/ после оплаты$/, '').replace(/(\d)-(\d)/, '$1–$2') ?? 'Пока неизвестна'],
    ];
    values.forEach(([label, value], index) => {
      const cell = document.createElement('td');
      cell.setAttribute('role', 'cell');
      cell.dataset.label = label;
      const content = document.createElement('span');
      if (index === 0 || (index === 1 && !pending)) {
        renderName(content, value);
      } else {
        content.textContent = value;
      }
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
  const received = stageIndex === 0;
  const items = order.items;
  const matched = received ? [] : items.filter((item) => item.status === 'matched');
  const total = matched.reduce((sum, item) => sum + item.lineTotalKopecks, 0);

  setText('stage-title', stage.title);
  setText('stage-note', stage.note);
  setText('summary-title', ready ? 'Сумма по счёту' : received ? 'Стоимость и счёт' : 'Предварительная сумма');
  byId('total').hidden = received;
  setText('total', matched.length ? money(total) : 'Пока неизвестна');
  setText('total-note', received ? 'Рассчитаем стоимость и подготовим счёт после подбора.'
    : ready ? 'За ' + matched.length + ' из ' + items.length + ' позиций'
    : 'За ' + matched.length + ' подобранных позиций. Цена тройника пока неизвестна.');
  setText('count', received ? 'Всего позиций: ' + items.length : 'Подобрано ' + matched.length + ' из ' + items.length);
  const pending = items.filter((item) => item.status === 'pending');
  byId('total').classList.toggle('amount-unknown', !matched.length);
  byId('shipping-summary').hidden = !matched.length;
  const groups = new Map();
  for (const item of matched) {
    if (!item.shippingEta) continue;
    const eta = item.shippingEta.replace(/ после оплаты$/, '').replace(/(\d)-(\d)/, '$1–$2');
    groups.set(eta, (groups.get(eta) ?? 0) + 1);
  }
  const plural = new Intl.PluralRules('ru');
  const positionForms = { one: 'позиция', few: 'позиции', many: 'позиций', other: 'позиций' };
  const positionCount = (count) => count + ' ' + positionForms[plural.select(count)];
  const breakdown = [...groups].map(([eta, count]) => positionCount(count) + ' — ' + eta);
  if (pending.length) breakdown.push(positionCount(pending.length) + ' — срок уточняем');
  byId('shipping-breakdown').replaceChildren(...breakdown.map((text) => {
    const entry = document.createElement('li');
    entry.textContent = text;
    return entry;
  }));
  const exclusion = byId('invoice-exclusion');
  exclusion.replaceChildren();
  if (ready && pending.length === 1) {
    const link = document.createElement('a');
    link.href = '#position-' + pending[0].id;
    link.textContent = pending[0].clientName;
    link.addEventListener('click', (event) => {
      const target = byId('position-' + pending[0].id);
      if (!target) return;
      event.preventDefault();
      history.replaceState(null, '', link.hash);
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'center' });
    });
    const notice = document.createElement('strong');
    notice.append(link, ' не входит в счёт.');
    exclusion.append(notice, ' Уточняем наличие и цену. Пока от вас ничего не требуется.');
  }
  byId('invoice').hidden = !ready;
  byId('back-to-invoice').hidden = !ready;

  byId('steps').replaceChildren(...stages.map(({ step }, index) => {
    const item = document.createElement('li');
    item.textContent = step;
    if (index < stageIndex) item.className = 'done';
    if (index === stageIndex) item.setAttribute('aria-current', 'step');
    return item;
  }));
  byId('received-items').hidden = !received;
  byId('offers').hidden = received;
  if (!received) renderRows(items);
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
  byId('requested-items').replaceChildren(...order.items.map((item) => {
    const entry = document.createElement('li');
    const name = document.createElement('span');
    const quantity = document.createElement('span');
    renderName(name, item.clientName);
    quantity.textContent = item.quantity + ' ' + item.unit;
    entry.append(name, quantity);
    return entry;
  }));

  const demoLink = byId('open-demo');
  demoLink.addEventListener('click', () => { byId('demo').open = true; });
  demoLink.hidden = false;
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
      const heading = byId('stage-title');
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: 'start' });
    });
  }
  updateScenario();
  byId('loading').hidden = true;
  byId('portal').hidden = false;
}

start().catch(() => setText('loading', 'Не удалось загрузить заявку. Обновите страницу.'));
