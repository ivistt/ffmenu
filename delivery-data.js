const DELIVERY_API = 'https://ffmenuregular.skifchaqwerty.workers.dev';
const DELIVERY_DEFAULTS = {
  title: 'Доставка «ОГОнь»',
  description: 'Улюблені страви ресторану у вас вдома. Обирайте зі свіжого меню та замовляйте доставку.',
  phone: '+380 68 692 00 08',
  heroImage: './images/hero-restaurant.jpg',
  about: 'Різноманітне меню європейської кухні з одеським смаком: страви з морепродуктів, м’ясо з тандира, піца, суші та бургери. Деталі доставки узгодимо телефоном.',
  recommendations: [],
  covers: {},
};

function deliveryImage(value) {
  if (typeof value !== 'string' || !value.trim() || value.endsWith('/')) return '';
  try {
    const url = new URL(value.replace(/^\/ffmenu\/images\//, './images/'), location.href);
    if (url.protocol === 'https:' || url.protocol === 'http:' || (location.protocol === 'file:' && url.protocol === 'file:')) return url.href;
  } catch { /* Invalid image URL. */ }
  return '';
}

function deliveryDishImage(dish) { return deliveryImage(dish.image_url || dish.image); }

async function deliveryRequest(path, options = {}) {
  const response = await fetch(DELIVERY_API + path, { signal: AbortSignal.timeout(15000), ...options });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function loadDeliveryMenu() {
  const data = await deliveryRequest('/menu');
  if (!Array.isArray(data)) throw new Error('Invalid menu');
  return data.filter(category => Array.isArray(category.dishes) && category.dishes.length &&
    !String(category.id).startsWith('bankety-') &&
    (!String(category.id).startsWith('bar-') || ['bar-bezalk-napoi', 'bar-prokholodni', 'bar-haryachi-napoi'].includes(category.id)))
    .map(category => ({ ...category, dishes: category.dishes.filter(dish => !/\bbanquet\b/i.test(Array.isArray(dish.where) ? dish.where.join(' ') : String(dish.where || ''))) }))
    .filter(category => category.dishes.length)
    .sort((a, b) => Number(String(a.id).startsWith('bar-')) - Number(String(b.id).startsWith('bar-')) || (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0));
}

async function loadDeliverySettings() {
  const settings = await deliveryRequest('/delivery-settings');
  return { ...DELIVERY_DEFAULTS, ...settings };
}

function deliveryElement(tag, className, content) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (content != null) el.textContent = content;
  return el;
}
