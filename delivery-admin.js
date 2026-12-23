const $ = id => document.getElementById(id);
const adminForm = $('deliverySettingsForm');
let adminCategories = [];
let selectedDishes = new Set();
let coverChoices = {};

function makeAdminThumb(source) {
  const image = deliveryElement('img', 'admin-thumb');
  image.alt = ''; image.loading = 'lazy';
  if (source) image.src = source;
  image.onerror = () => image.removeAttribute('src');
  return image;
}

function refreshSelectedCount() { $('adminSelectedCount').textContent = `(${selectedDishes.size})`; }

function renderAdminDishes() {
  const search = $('adminSearch').value.trim().toLocaleLowerCase('uk');
  const categoryId = $('adminCategory').value;
  const selectedOnly = $('adminSelectedOnly').checked;
  const rows = [];
  for (const category of adminCategories) {
    if (categoryId && String(category.id) !== categoryId) continue;
    for (const dish of category.dishes) {
      const id = String(dish.id);
      if (selectedOnly && !selectedDishes.has(id)) continue;
      if (search && !`${dish.name} ${category.name}`.toLocaleLowerCase('uk').includes(search)) continue;
      const row = deliveryElement('label', 'admin-dish-row');
      const checkbox = deliveryElement('input', 'checkbox'); checkbox.type = 'checkbox'; checkbox.checked = selectedDishes.has(id);
      checkbox.onchange = () => {
        if (checkbox.checked) selectedDishes.add(id); else selectedDishes.delete(id);
        refreshSelectedCount(); if (selectedOnly) renderAdminDishes();
      };
      const name = deliveryElement('span', 'admin-dish-title', dish.name);
      name.append(deliveryElement('small', '', category.name));
      row.append(checkbox, makeAdminThumb(deliveryDishImage(dish)), name, deliveryElement('span', '', dish.price == null ? '' : `${dish.price} ₴`));
      rows.push(row);
    }
  }
  $('adminDishes').replaceChildren(...(rows.length ? rows : [deliveryElement('p', 'loading-message', 'Страв не знайдено.')]));
}

function renderAdminCovers() {
  $('adminCovers').replaceChildren(...adminCategories.map(category => {
    const row = deliveryElement('div', 'admin-cover-row');
    const select = deliveryElement('select', 'select');
    select.setAttribute('aria-label', `Обкладинка: ${category.name}`);
    select.add(new Option('Автоматично', ''));
    category.dishes.filter(dish => deliveryDishImage(dish)).forEach(dish => select.add(new Option(dish.name, String(dish.id))));
    select.value = coverChoices[category.id] || '';
    if (select.selectedIndex < 0) select.value = '';
    const getPhoto = () => deliveryDishImage(category.dishes.find(dish => String(dish.id) === select.value) || {}) || category.dishes.map(deliveryDishImage).find(Boolean) || deliveryImage(DELIVERY_DEFAULTS.heroImage);
    const thumb = makeAdminThumb(getPhoto());
    select.onchange = () => { if (select.value) coverChoices[category.id] = select.value; else delete coverChoices[category.id]; thumb.src = getPhoto(); };
    row.append(thumb, deliveryElement('strong', '', category.name), select); return row;
  }));
}

function fillAdmin(settings) {
  $('adminTitle').value = settings.title;
  $('adminDescription').value = settings.description;
  $('adminPhone').value = settings.phone;
  $('adminHeroImage').value = settings.heroImage;
  $('adminHeroPreview').src = deliveryImage(settings.heroImage) || DELIVERY_DEFAULTS.heroImage;
  $('adminAbout').value = settings.about;
  selectedDishes = new Set(settings.recommendations);
  coverChoices = { ...settings.covers };
  $('adminCategory').replaceChildren(new Option('Усі категорії', ''), ...adminCategories.map(c => new Option(c.name, String(c.id))));
  refreshSelectedCount(); renderAdminDishes(); renderAdminCovers();
}

async function initAdmin() {
  $('adminRetry').hidden = true; $('adminStatus').textContent = 'Завантажуємо налаштування…';
  try {
    const [categories, settings] = await Promise.all([loadDeliveryMenu(), loadDeliverySettings()]);
    adminCategories = categories; fillAdmin(settings); adminForm.hidden = false; $('adminStatus').textContent = '';
  } catch (error) {
    $('adminStatus').textContent = `Не вдалося підключитися до меню або налаштувань доставки (${error.message}).`;
    $('adminRetry').hidden = false;
  }
}
$('adminRetry').onclick = initAdmin;
$('adminSearch').oninput = renderAdminDishes;
$('adminCategory').onchange = renderAdminDishes;
$('adminSelectedOnly').onchange = renderAdminDishes;
$('adminHeroImage').onchange = () => { $('adminHeroPreview').src = deliveryImage($('adminHeroImage').value) || DELIVERY_DEFAULTS.heroImage; };
adminForm.onsubmit = async event => {
  event.preventDefault();
  const status = $('adminSaveStatus');
  const settings = {
    title: $('adminTitle').value.trim(), description: $('adminDescription').value.trim(), phone: $('adminPhone').value.trim(),
    heroImage: $('adminHeroImage').value.trim(), about: $('adminAbout').value.trim(), recommendations: [...selectedDishes], covers: coverChoices,
  };
  if (!/^\+?[\d ()-]{10,35}$/.test(settings.phone) || settings.phone.replace(/\D/g, '').length < 10 || !deliveryImage(settings.heroImage)) { status.textContent = 'Перевірте телефон та URL фотографії.'; return; }
  const button = $('adminSave'); button.disabled = true; status.textContent = 'Зберігаємо…';
  try {
    await deliveryRequest('/delivery-settings', { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${$('adminToken').value}` }, body: JSON.stringify(settings) });
    status.textContent = 'Зміни збережено.'; $('adminToken').value = '';
  } catch (error) { status.textContent = error.message === 'HTTP 401' ? 'Невірний ключ адміністратора.' : `Не вдалося зберегти (${error.message}).`; }
  finally { button.disabled = false; }
};
initAdmin();
