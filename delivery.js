const categoryId = new URLSearchParams(location.search).get('category');
const landing = document.getElementById('deliveryLanding');
const categoryView = document.getElementById('categoryView');
const header = document.querySelector('.delivery-header');
landing.hidden = Boolean(categoryId);
categoryView.hidden = !categoryId;
function syncDeliveryHeader() { header.classList.toggle('scrolled', Boolean(categoryId) || scrollY > 30); }
syncDeliveryHeader();
window.addEventListener('scroll', syncDeliveryHeader, { passive: true });

function applyDeliverySettings(settings) {
  document.getElementById('deliveryHeroTitle').textContent = settings.title;
  document.getElementById('deliveryHeroDescription').textContent = settings.description;
  document.getElementById('deliveryAboutText').textContent = settings.about;
  document.getElementById('deliveryHeroImage').src = deliveryImage(settings.heroImage) || DELIVERY_DEFAULTS.heroImage;
  document.querySelectorAll('[data-delivery-phone]').forEach(el => { el.href = 'tel:' + settings.phone.replace(/[^+\d]/g, ''); });
  document.querySelectorAll('[data-delivery-number]').forEach(el => { el.textContent = settings.phone; });
}

function makeDish(dish, category, link) {
  const card = deliveryElement('article', 'delivery-dish');
  const media = deliveryElement(link ? 'a' : 'div', 'delivery-dish-media');
  if (link) media.href = `./delivery.html?category=${encodeURIComponent(category.id)}#dish-${encodeURIComponent(dish.id)}`;
  const source = deliveryDishImage(dish);
  if (source) {
    const img = deliveryElement('img'); img.src = source; img.alt = dish.name; img.loading = 'lazy';
    img.onerror = () => { img.remove(); }; media.append(img);
  } else if (link) media.textContent = dish.name;
  card.id = 'dish-' + dish.id;
  card.append(media);
  const heading = deliveryElement('div', 'delivery-dish-heading');
  const title = deliveryElement('h3', '', dish.name);
  const price = dish.price != null && dish.price !== '' && Number.isFinite(Number(dish.price)) ? `${Number(dish.price).toLocaleString('uk-UA')} ₴` : 'За запитом';
  heading.append(title, deliveryElement('strong', '', price)); card.append(heading);
  if (dish.weight) card.append(deliveryElement('p', 'delivery-weight', dish.weight));
  if (!link && (dish.composition || dish.description)) card.append(deliveryElement('p', 'delivery-dish-description', dish.composition || dish.description));
  if (!link) card.append(createCartAddButton(dish));
  return card;
}

function renderDelivery(categories, settings) {
  if (categoryId) {
    const category = categories.find(item => String(item.id) === categoryId);
    const status = document.getElementById('categoryStatus');
    if (!category) { status.textContent = 'Категорію не знайдено.'; return; }
    document.getElementById('categoryTitle').textContent = category.name;
    document.title = `${category.name} — Доставка ОГОнь`;
    document.getElementById('categoryDishes').replaceChildren(...category.dishes.map(dish => makeDish(dish, category, false)));
    status.hidden = true;
    try { document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView({ block: 'center' }); } catch {}
    return;
  }
  const grid = document.getElementById('deliveryCategories');
  const cards = categories.map(category => {
    const tile = deliveryElement('a', 'delivery-category');
    tile.href = `./delivery.html?category=${encodeURIComponent(category.id)}`;
    const cover = category.dishes.find(dish => String(dish.id) === settings.covers[category.id]);
    const source = (cover && deliveryDishImage(cover)) || category.dishes.map(deliveryDishImage).find(Boolean) || deliveryImage(DELIVERY_DEFAULTS.heroImage);
    const img = deliveryElement('img'); img.src = source; img.alt = ''; img.loading = 'lazy';
    img.addEventListener('error', () => { img.src = DELIVERY_DEFAULTS.heroImage; }, { once: true });
    tile.append(img, deliveryElement('span', '', category.name)); return tile;
  });
  grid.replaceChildren(...cards);
  const status = document.getElementById('deliveryMenuStatus');
  status.hidden = cards.length > 0;
  if (!cards.length) status.textContent = 'Меню незабаром буде доступне.';
  const selected = new Map(categories.flatMap(category => category.dishes.map(dish => [String(dish.id), { dish, category }])));
  const recommendations = settings.recommendations.map(id => selected.get(id)).filter(Boolean);
  document.getElementById('deliveryRecommendations').replaceChildren(...recommendations.map(({ dish, category }) => makeDish(dish, category, true)));
  document.getElementById('recommendations').hidden = !recommendations.length;
}

async function initDelivery() {
  const [menu, config] = await Promise.allSettled([loadDeliveryMenu(), loadDeliverySettings()]);
  const settings = config.status === 'fulfilled' ? config.value : DELIVERY_DEFAULTS;
  applyDeliverySettings(settings);
  const status = document.getElementById(categoryId ? 'categoryStatus' : 'deliveryMenuStatus');
  if (menu.status === 'fulfilled') { setDeliveryCartCatalogue(menu.value); renderDelivery(menu.value, settings); return; }
  const button = deliveryElement('button', 'btn btn-outline', 'Спробувати ще раз');
  button.onclick = () => { status.textContent = 'Завантажуємо меню…'; initDelivery(); };
  status.replaceChildren(document.createTextNode('Не вдалося завантажити меню. '), button);
}
initDelivery();
