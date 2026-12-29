const byId = (id) => document.getElementById(id);
const setText = (id, value) => { byId(id).textContent = value; };
const rubles = new Intl.NumberFormat('ru-RU', {
  style: 'currency', currency: 'RUB', minimumFractionDigits: 0,
});
const money = (kopecks) => rubles.format(kopecks / 100);
const stages = [
  { title: 'Заявка получена', note: 'Мы получили список из 10 позиций.' },
  { title: 'Подбираем товары', note: 'Подобрано 9 из 10. Уточняем наличие и цену одной позиции.' },
  { title: 'Счёт сформирован', note: 'Подготовили частичный счёт на 9 позиций.' },
];

const specPattern = /((?:DN|Ду)\s*\d+(?:\/\d+)?|×\d+(?:,\d+)?|\bSinikon\b|SN\d+|\d+(?:,\d+)?\s*(?:мм|м)(?![а-я])|\d+°)/gi;
const specKey = (value) => value.toLowerCase().replace(/^ду/, 'dn').replace(/\s/g, '');

function renderName(container, name, sharedSpecs = []) {
  for (const [index, piece] of name.split(specPattern).entries()) {
    if (index % 2 === 0) {
      container.append(piece);
    } else {
      const spec = document.createElement('span');
      spec.className = 'product-spec';
      if (sharedSpecs.includes(specKey(piece))) spec.classList.add('shared-spec');
      spec.textContent = piece;
      container.append(spec);
    }
  }
}

function renderRows(items) {
  const rows = items.map((item, rowIndex) => {
    const row = document.createElement('tr');
    row.setAttribute('role', 'row');
    row.tabIndex = -1;
    row.id = 'position-' + item.id;
    const pending = item.status === 'pending';
    if (pending) row.classList.add('pending');
    if (item.shippingEta?.startsWith('5-7')) row.classList.add('longer-shipping');
    const supplierSpecs = (item.supplierName?.match(specPattern) ?? []).map(specKey);
    const sharedSpecs = (item.clientName.match(specPattern) ?? []).map(specKey)
      .filter((spec) => supplierSpecs.includes(spec));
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
        renderName(content, value, sharedSpecs);
      } else {
        content.textContent = value;
      }
      if (index === 0) {
        const number = document.createElement('span');
        number.className = 'row-number';
        number.textContent = '№ ' + (rowIndex + 1);
        cell.append(number);
      }
      cell.append(content);
      if (index === 1) {
        if (pending) {
          content.className = 'tag';
          const note = document.createElement('small');
          note.className = 'pending-note';
          note.textContent = 'В сумму не входит.';
          cell.append(note);
        } else {
          const status = document.createElement('span');
          status.className = 'tag matched-tag';
          status.textContent = 'Подобрано';
          cell.append(status);
        }
      }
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
  byId('price-terms').hidden = received;
  setText('actions-note', ready
    ? 'Проверьте предложение и скачайте PDF.'
    : 'Пока от вас ничего не требуется.');
  byId('invoice-actions').hidden = !ready;
  byId('portal').dataset.stage = stageIndex;
  setText('total', matched.length ? money(total) : 'Пока неизвестна');
  setText('total-note', received ? 'Рассчитаем стоимость и подготовим счёт после подбора.'
    : ready ? matched.length + ' из ' + items.length + ' позиций включены'
    : 'За ' + matched.length + ' подобранных позиций.');
  const itemCount = matched.length + ' из ' + items.length;
  setText('count', received ? 'Всего позиций: ' + items.length
    : ready ? 'В счёте ' + itemCount + ' позиций' : 'Подобрано ' + itemCount);
  const pending = items.filter((item) => item.status === 'pending');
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
  byId('pending-alert').hidden = received || pending.length !== 1;
  if (!received && pending.length === 1) {
    byId('pending-link').href = '#position-' + pending[0].id;
  }
  byId('items-total').hidden = received;
  setText('items-total', 'Итого за ' + matched.length + ' позиций: ' + money(total));
  byId('invoice').hidden = !ready;
  byId('back-to-invoice').hidden = !ready;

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

  const buttons = [...byId('demo-control').querySelectorAll('button')];
  const steps = [...byId('steps').children];
  function updateStage(index) {
    for (const [stepIndex, step] of steps.entries()) {
      if (stepIndex === index) step.setAttribute('aria-current', 'step');
      else step.removeAttribute('aria-current');
      buttons[stepIndex].setAttribute('aria-pressed', String(stepIndex === index));
      step.classList.toggle('done', stepIndex < index);
      step.querySelector('.step-marker').textContent = stepIndex < index ? '✓' : stepIndex + 1;
      step.querySelector('.step-state').textContent =
        stepIndex < index ? 'Пройден' : stepIndex === index ? 'Сейчас' : 'Далее';
    }
    showStage(order, index);
  }
  for (const [index, button] of buttons.entries()) {
    button.addEventListener('click', () => updateStage(index));
  }
  updateStage(2);
  const pendingLink = byId('pending-link');
  pendingLink.addEventListener('click', (event) => {
    const target = byId(pendingLink.hash.slice(1));
    if (!target) return;
    event.preventDefault();
    history.replaceState(null, '', pendingLink.hash);
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'center' });
  });
  byId('order-identity').hidden = false;
  byId('loading').hidden = true;
  byId('portal').hidden = false;
}

start().catch(() => setText('loading', 'Не удалось загрузить заявку. Обновите страницу.'));
