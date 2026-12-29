const byId = (id) => document.getElementById(id);
const setText = (id, value) => { byId(id).textContent = value; };
const rubles = new Intl.NumberFormat('ru-RU', {
  style: 'currency', currency: 'RUB', minimumFractionDigits: 0,
});
const money = (kopecks) => rubles.format(kopecks / 100);
const stages = [
  { title: 'Заявка получена', note: 'Дальше подберём товары у поставщиков. Пока от вас ничего не требуется.' },
  { title: 'Подбираем товары', note: 'Уточняем наличие тройника DN160/110 45° и готовим счёт. Пока от вас ничего не требуется.' },
  { title: 'Счёт на 9 позиций готов', note: 'Проверьте подобранные товары и их стоимость.' },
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

function renderRows(items, invoiceReady) {
  const rows = items.map((item) => {
    const row = document.createElement('tr');
    row.setAttribute('role', 'row');
    row.tabIndex = -1;
    row.id = 'position-' + item.id;
    const pending = item.status === 'pending';
    if (pending) row.classList.add('pending');
    if (item.shippingEta?.startsWith('5-7')) row.classList.add('longer-shipping');
    const pendingLabel = invoiceReady ? 'На подборе · не входит в счёт' : 'Ожидает подбора';
    const values = [
      ['Вы запросили', item.clientName],
      ['Предлагаем', pending ? pendingLabel : item.supplierName],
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
  byId('overview').dataset.stage = stageIndex;
  byId('received-cost').hidden = !received;
  byId('invoice-summary').hidden = received;
  byId('invoice').hidden = !ready;
  const itemCount = matched.length + ' из ' + items.length;
  setText('summary-title', ready ? 'Сумма по счёту' : 'Предварительная сумма');
  setText('total', matched.length ? money(total) : 'Пока неизвестна');
  setText('total-note', ready ? 'В счёте ' + itemCount + ' позиций'
    : 'За ' + matched.length + ' подобранных позиций. Цена тройника уточняется.');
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
  const breakdown = [...groups].map(([eta, count]) => ({ count, eta, waiting: false }));
  if (pending.length) breakdown.push({ count: pending.length, eta: 'Срок уточняем', waiting: true });
  byId('shipping-breakdown').replaceChildren(...breakdown.map(({ count, eta, waiting }) => {
    const entry = document.createElement('li');
    const quantity = document.createElement('span');
    const deadline = document.createElement('strong');
    quantity.textContent = positionCount(count);
    deadline.textContent = eta;
    entry.classList.toggle('shipping-waiting', waiting);
    entry.append(quantity, deadline);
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
    exclusion.append(notice, ' Уточняем наличие. После обновления заявки цену и срок отгрузки можно будет посмотреть в строке товара.');
  }
  byId('back-to-invoice').hidden = !ready;

  byId('received-items').hidden = !received;
  byId('offers').hidden = received;
  if (!received) renderRows(items, ready);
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

  byId('payer-link').addEventListener('click', () => {
    byId('payer-details').open = true;
    byId('payer-title').focus({ preventScroll: true });
  });

  const steps = byId('steps');
  const buttons = [...steps.querySelectorAll('button')];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const stageContent = [
    byId('stage-title').parentElement,
    byId('received-cost'),
    byId('invoice-summary'),
    byId('items-title').closest('.items'),
  ];
  let stageAnimations = [];
  let switchVersion = 0;

  function fadeStage(from, to, options) {
    return stageContent.filter((element) => !element.hidden)
      .map((element) => element.animate([{ opacity: from }, { opacity: to }], options));
  }

  for (const [index, button] of buttons.entries()) {
    button.addEventListener('click', async () => {
      const version = ++switchVersion;
      for (const animation of stageAnimations) animation.cancel();
      stageAnimations = [];
      if (button.hasAttribute('aria-current')) return;

      if (!reducedMotion.matches) {
        stageAnimations = fadeStage(1, 0.12, { duration: 120, easing: 'ease-in', fill: 'forwards' });
        await Promise.allSettled(stageAnimations.map((animation) => animation.finished));
        if (version !== switchVersion) return;
        for (const animation of stageAnimations) animation.cancel();
        stageAnimations = [];
      }

      for (const [stepIndex, step] of buttons.entries()) {
        if (stepIndex === index) step.setAttribute('aria-current', 'step');
        else step.removeAttribute('aria-current');
        step.querySelector('.step-state').textContent =
          stepIndex < index ? 'Пройден' : stepIndex === index ? 'Сейчас' : 'Далее';
      }
      showStage(order, index);
      if (!reducedMotion.matches) {
        stageAnimations = fadeStage(0.12, 1, { duration: 240, easing: 'ease-out' });
      }
    });
  }
  showStage(order, 2);
  const overview = document.querySelector('.overview');
  // Keep the invoice stage's height as the layout baseline at every width.
  const reference = overview.cloneNode(true);
  reference.classList.add('overview-reference');
  reference.inert = true;
  reference.setAttribute('aria-hidden', 'true');
  for (const element of reference.querySelectorAll('[id]')) element.removeAttribute('id');
  overview.after(reference);
  byId('loading').hidden = true;
  byId('portal').hidden = false;
}

start().catch(() => setText('loading', 'Не удалось загрузить заявку. Обновите страницу.'));
