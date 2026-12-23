const DELIVERY_CART_KEY = 'ogon-delivery-cart-v1';
const DELIVERY_ORDER_URL = 'https://ogon-telegram-proxy.skifchaqwerty.workers.dev/';
const cartEl = id => document.getElementById(id);
const cartDialog = cartEl('deliveryCartDialog');
const checkoutForm = cartEl('deliveryCheckoutForm');
let cartCatalogue = null;
let cartQuantities = readDeliveryCart();
let cartSending = false;
let cartRemovedItems = false;

function readDeliveryCart() {
  try {
    const rows = JSON.parse(sessionStorage.getItem(DELIVERY_CART_KEY) || '[]');
    return new Map(rows.filter(row => Array.isArray(row) && typeof row[0] === 'string' && Number.isInteger(row[1]) && row[1] > 0 && row[1] <= 99));
  } catch { return new Map(); }
}

function persistDeliveryCart() {
  try { sessionStorage.setItem(DELIVERY_CART_KEY, JSON.stringify([...cartQuantities])); } catch {}
}

function canOrderDish(dish) {
  return dish && dish.price != null && dish.price !== '' && Number.isFinite(Number(dish.price)) && Number(dish.price) > 0;
}

function setDeliveryCartCatalogue(categories) {
  cartCatalogue = new Map(categories.flatMap(category => category.dishes.filter(canOrderDish).map(dish => [String(dish.id), dish])));
  for (const id of cartQuantities.keys()) {
    if (!cartCatalogue.has(id)) { cartQuantities.delete(id); cartRemovedItems = true; }
  }
  persistDeliveryCart(); renderDeliveryCart();
}

function cartRows() {
  if (!cartCatalogue) return [];
  return [...cartQuantities].flatMap(([id, quantity]) => {
    const dish = cartCatalogue.get(id);
    return dish ? [{ id, dish, quantity, cents: Math.round(Number(dish.price) * 100) * quantity }] : [];
  });
}

function cartPrice(cents) { return `${(cents / 100).toLocaleString('uk-UA', { maximumFractionDigits: 2 })} ₴`; }

function setCartQuantity(id, quantity) {
  if (cartSending || !cartCatalogue?.has(id)) return;
  if (quantity <= 0) cartQuantities.delete(id);
  else cartQuantities.set(id, Math.min(99, quantity));
  persistDeliveryCart(); renderDeliveryCart();
}

function createCartAddButton(dish) {
  const button = deliveryElement('button', 'btn btn-primary delivery-add-cart');
  button.type = 'button'; button.dataset.cartAdd = String(dish.id);
  button.disabled = !canOrderDish(dish);
  button.onclick = () => {
    setCartQuantity(String(dish.id), (cartQuantities.get(String(dish.id)) || 0) + 1);
    openDeliveryCart();
  };
  updateAddButton(button);
  return button;
}

function updateAddButton(button) {
  const count = cartQuantities.get(button.dataset.cartAdd) || 0;
  const available = cartCatalogue?.has(button.dataset.cartAdd);
  button.disabled = !available || count >= 99 || cartSending;
  const icon = deliveryElement('i', 'fa-solid fa-plus'); icon.setAttribute('aria-hidden', 'true');
  button.replaceChildren(icon, document.createTextNode(!available ? 'За запитом' : count ? `У кошик (${count})` : 'У кошик'));
}

function quantityButton(label, iconName, action, disabled = false) {
  const button = deliveryElement('button', 'btn btn-square btn-outline cart-quantity-button');
  button.type = 'button'; button.setAttribute('aria-label', label); button.title = label; button.disabled = disabled || cartSending;
  const icon = deliveryElement('i', `fa-solid ${iconName}`); icon.setAttribute('aria-hidden', 'true'); button.append(icon);
  button.onclick = action; return button;
}

function renderDeliveryCart() {
  const count = [...cartQuantities.values()].reduce((sum, qty) => sum + qty, 0);
  cartEl('deliveryCartCount').textContent = count;
  cartEl('deliveryCartToggle').setAttribute('aria-label', `Кошик, ${count} позицій`);
  const rows = cartRows();
  const total = rows.reduce((sum, row) => sum + row.cents, 0);
  cartEl('deliveryCartTotal').textContent = cartPrice(total);
  cartEl('deliveryCheckoutTotal').textContent = cartPrice(total);
  const empty = cartEl('deliveryCartEmpty');
  empty.hidden = Boolean(rows.length) && !cartRemovedItems;
  empty.textContent = cartRemovedItems ? 'Недоступні страви вилучено з кошика.' : !cartCatalogue && count ? 'Завантажуємо кошик…' : 'Кошик порожній';
  cartEl('deliveryCartItems').replaceChildren(...rows.map(({ id, dish, quantity, cents }) => {
    const row = deliveryElement('div', 'delivery-cart-row');
    const name = deliveryElement('div', 'delivery-cart-dish-name', dish.name);
    name.append(deliveryElement('small', '', cartPrice(Math.round(Number(dish.price) * 100))));
    const quantityGroup = deliveryElement('div', 'cart-quantity');
    quantityGroup.append(quantityButton(`Зменшити: ${dish.name}`, 'fa-minus', () => setCartQuantity(id, quantity - 1)), deliveryElement('span', '', quantity), quantityButton(`Додати: ${dish.name}`, 'fa-plus', () => setCartQuantity(id, quantity + 1), quantity >= 99));
    row.append(name, quantityGroup, deliveryElement('strong', '', cartPrice(cents)), quantityButton(`Видалити: ${dish.name}`, 'fa-trash', () => setCartQuantity(id, 0)));
    return row;
  }));
  cartEl('deliveryCheckoutButton').disabled = !rows.length || cartSending;
  document.querySelectorAll('[data-cart-add]').forEach(updateAddButton);
}

function showCartStep(step) {
  cartEl('deliveryCartItemsView').hidden = step !== 'cart';
  checkoutForm.hidden = step !== 'checkout';
  cartEl('deliveryOrderSuccess').hidden = step !== 'success';
  cartEl('deliveryCartTitle').textContent = { cart: 'Кошик', checkout: 'Оформлення замовлення', success: 'Дякуємо!' }[step];
  cartDialog.querySelector('.delivery-cart-box').scrollTop = 0;
}

function kyivNow() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}`;
}

function syncDeliveryTiming() {
  const scheduled = cartEl('deliveryTiming').value === 'scheduled';
  cartEl('deliveryDateField').hidden = !scheduled;
  const field = cartEl('deliveryScheduledAt');
  field.disabled = !scheduled; field.required = scheduled; field.min = kyivNow();
}

function cartEscape(value) { return String(value).replace(/[&<>]/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[character]); }

function buildDeliveryOrder(rows, data) {
  const total = rows.reduce((sum, row) => sum + row.cents, 0);
  const scheduled = data.timing === 'asap' ? 'Якнайшвидше' : `${data.scheduledAt.replace('T', ' ')} (Київ)`;
  const lines = [
    '<b>НОВЕ ЗАМОВЛЕННЯ — ДОСТАВКА</b>',
    `Ім’я: ${cartEscape(data.name)}`, `Телефон: <b>${cartEscape(data.phone)}</b>`,
    `Місто: ${cartEscape(data.city)}`, `Вулиця: ${cartEscape(data.street)}`, `Будинок: ${cartEscape(data.house)}`,
    `Під’їзд: ${cartEscape(data.entrance || '—')}`, `Квартира: ${cartEscape(data.apartment || '—')}`,
    `Кількість персон: ${cartEscape(data.people)}`, `Час доставки: ${cartEscape(scheduled)}`, `Коментар: ${cartEscape(data.comment || '—')}`, '',
    ...rows.map(({ dish, quantity, cents }, index) => `${index + 1}. ${cartEscape(dish.name)} × ${quantity} — ${cartPrice(cents)}`), '',
    `Сума за страви: <b>${cartPrice(total)}</b>`,
  ];
  return lines.join('\n');
}

function openDeliveryCart() {
  if (cartSending) return;
  renderDeliveryCart();
  showCartStep('cart');
  if (!cartDialog.open) cartDialog.showModal();
}
cartEl('deliveryCartToggle').onclick = openDeliveryCart;
cartEl('deliveryCheckoutButton').onclick = () => { if (!cartRows().length || cartSending) return; showCartStep('checkout'); syncDeliveryTiming(); checkoutForm.elements.name.focus(); };
cartEl('deliveryCheckoutBack').onclick = () => showCartStep('cart');
cartEl('deliveryTiming').onchange = syncDeliveryTiming;
cartEl('deliveryOrderDone').onclick = () => cartDialog.close();
cartDialog.addEventListener('cancel', event => { if (cartSending) event.preventDefault(); });
checkoutForm.elements.phone.addEventListener('input', event => event.target.setCustomValidity(''));

checkoutForm.onsubmit = async event => {
  event.preventDefault();
  if (cartSending) return;
  const rows = cartRows(); if (!rows.length) { showCartStep('cart'); return; }
  const data = Object.fromEntries([...new FormData(checkoutForm)].map(([key, value]) => [key, String(value).trim()]));
  const phone = checkoutForm.elements.phone;
  phone.setCustomValidity(/^\+?[\d ()-]+$/.test(data.phone) && /^\+?\d{10,15}$/.test(data.phone.replace(/[ ()-]/g, '')) ? '' : 'Вкажіть коректний номер телефону.');
  const status = cartEl('deliveryCheckoutStatus');
  if (!checkoutForm.reportValidity()) return;
  if (!data.name || !data.street || !data.house || !['Одеса', 'В. Дальник'].includes(data.city)) { status.textContent = 'Заповніть ім’я та адресу доставки.'; return; }
  if (data.timing === 'scheduled' && (!data.scheduledAt || data.scheduledAt <= kyivNow())) { status.textContent = 'Оберіть майбутню дату й час доставки.'; return; }
  const text = buildDeliveryOrder(rows, data);
  if (text.length > 4000) { status.textContent = 'Замовлення занадто велике. Скоротіть коментар або розділіть замовлення.'; return; }
  cartSending = true; status.textContent = 'Відправляємо замовлення…';
  const controls = [cartEl('deliveryCheckoutSubmit'), cartEl('deliveryCheckoutBack'), cartEl('deliveryCartClose'), cartEl('deliveryCartBackdrop')];
  controls.forEach(button => { button.disabled = true; });
  renderDeliveryCart();
  try {
    const response = await fetch(DELIVERY_ORDER_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error('Order failed');
    const result = await response.json();
    if (result?.ok === false || result?.success === false) throw new Error('Order failed');
    cartQuantities.clear(); cartRemovedItems = false; persistDeliveryCart(); checkoutForm.reset(); syncDeliveryTiming(); status.textContent = ''; showCartStep('success');
  } catch { status.textContent = 'Не вдалося підтвердити відправлення. Перевірте замовлення або зателефонуйте нам.'; }
  finally { cartSending = false; controls.forEach(button => { button.disabled = false; }); renderDeliveryCart(); }
};

window.addEventListener('pageshow', event => {
  if (event.persisted) { cartQuantities = readDeliveryCart(); if (cartCatalogue) setDeliveryCartCatalogue([{ dishes: [...cartCatalogue.values()] }]); else renderDeliveryCart(); }
});
renderDeliveryCart();
