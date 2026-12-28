import { STAGES, STATES, DEFAULT_STATE } from './states.js';

const app = document.querySelector('#app');
const select = document.querySelector('#state');
const rub = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB' });
const money = (kopecks) => rub.format(kopecks / 100);
const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function pipeline({ stage }) {
  return `<ol class="pipe">${STAGES.map((name, i) => {
    const cls = i < stage ? 'passed' : i === stage ? 'current' : '';
    const hint = i < stage ? 'пройден' : i === stage ? 'сейчас' : 'впереди';
    return `<li class="${cls}"${i === stage ? ' aria-current="step"' : ''}><b>${name}</b><small>${hint}</small></li>`;
  }).join('')}</ol>`;
}

function position(item, index, state) {
  const priced = index < state.priced && item.status === 'matched';
  const waiting = state.unavailable ? 'Не сможем поставить' : state.stage === 0 ? 'Ещё не подбирали' : 'Подбираем товар';
  return `<li class="item ${priced ? '' : 'waiting'}">
    <span class="num">${item.id}</span>
    <div class="names">
      <p class="asked"><span>Вы просили</span> ${esc(item.clientName)}</p>
      ${priced
        ? `<p class="offer">${esc(item.supplierName)}</p>
           <p class="meta">Артикул ${esc(item.supplierSku)}<br>Отгрузка: ${esc(item.shippingEta ?? 'срок уточняется')}</p>`
        : `<p class="badge">${waiting}</p>`}
    </div>
    <div class="cost">
      <p>${item.quantity} ${esc(item.unit)}${priced ? ` × ${money(item.unitPriceKopecks)}` : ''}</p>
      <strong>${priced ? money(item.lineTotalKopecks) : 'Цены пока нет'}</strong>
    </div>
  </li>`;
}

function summary(order, state) {
  const priced = order.items.slice(0, state.priced);
  const total = priced.reduce((sum, i) => sum + i.lineTotalKopecks, 0);
  const left = order.totalCount - priced.length;
  const title = !priced.length ? 'Сумма появится после подбора'
    : state.unavailable ? 'Итоговая сумма' : state.invoice ? 'Сумма счёта' : 'Предварительная сумма';
  const note = !priced.length ? ''
    : state.unavailable ? 'Позиция 10 в сумму не входит.'
    : state.invoice ? `Это ${priced.length} из ${order.totalCount} позиций. Сумма заявки может измениться, когда подберём остальное.`
    : `Оценено ${priced.length} из ${order.totalCount}, не оценено: ${left}. Сумма ещё изменится.`;
  const { payer, invoice } = order;
  return `<aside>
    <section>
      <h2>${title}</h2>
      ${priced.length ? `<p class="total">${money(total)}</p><p>${note}</p>` : ''}
      <p class="pay">Оплата: <b>${state.payment}</b></p>
      ${state.invoice
        ? `<a class="button" href="materials/${esc(invoice.filename)}" download>Скачать счёт (PDF)</a>
           <p class="meta">${esc(invoice.number)}. ${esc(invoice.note)}</p>`
        : '<p class="meta">Счёт можно будет скачать здесь, когда он будет готов.</p>'}
    </section>
    <section>
      <h2>Плательщик</h2>
      <p>${esc(payer.name)}</p>
      <p class="meta">ИНН ${esc(payer.inn)}<br>КПП ${esc(payer.kpp)}<br>${esc(payer.address)}<br>${esc(payer.email)}</p>
      <p class="meta">${esc(payer.note)}</p>
    </section>
  </aside>`;
}

function render(order, key) {
  const state = STATES[key];
  select.value = key;
  app.innerHTML = `
    <header>
      <p>Заявка №${esc(order.number)}</p>
      <h1>${state.label}</h1>
    </header>
    ${pipeline(state)}
    <div class="todo ${state.button ? 'urgent' : ''}">
      <div><h2>Что сделать вам</h2><p>${state.action}</p></div>
      <div><h2>Что будет дальше</h2><p>${state.next}</p></div>
      ${state.button ? `<button class="button" data-to="${state.button.to}">${state.button.text}</button>` : ''}
    </div>
    <div class="layout">
      ${summary(order, state)}
      <section class="positions">
        <h2>Товары: подобрано ${state.priced} из ${order.totalCount}</h2>
        <ol>${order.items.map((item, i) => position(item, i, state)).join('')}</ol>
      </section>
    </div>`;
}

function keyFromUrl() {
  const key = new URLSearchParams(location.search).get('state');
  return Object.hasOwn(STATES, key) ? key : DEFAULT_STATE;
}

async function start() {
  const response = await fetch('data/order.json');
  if (!response.ok) throw new Error(response.status);
  const order = await response.json();
  const go = (key) => {
    history.pushState(null, '', `?state=${key}`);
    render(order, key);
  };
  select.innerHTML = Object.entries(STATES).map(([k, s]) => `<option value="${k}">${s.label}</option>`).join('');
  select.addEventListener('change', () => go(select.value));
  app.addEventListener('click', (e) => e.target.dataset.to && go(e.target.dataset.to));
  addEventListener('popstate', () => render(order, keyFromUrl()));
  render(order, keyFromUrl());
}

start().catch(() => {
  app.innerHTML = '<p>Не удалось загрузить заявку. Обновите страницу.</p>';
});
