function isBanquetDish(dish) {
  const whereValue = dish.where;

  if (Array.isArray(whereValue)) {
    return whereValue.some(value => String(value).trim().toLowerCase() === 'banquet');
  }

  return String(whereValue || '')
    .toLowerCase()
    .split(/[,;|\s]+/)
    .some(value => value.trim() === 'banquet');
}

function getCategorySection(category) {
  const section = String(category.section || '').trim().toLowerCase();
  if (section === 'bar' || section === 'food') return section;
  return String(category.id || '').toLowerCase().startsWith('bar-') ? 'bar' : 'food';
}

function validDeliverySettings(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const limits = { title: 150, description: 1000, phone: 35, heroImage: 1000, about: 2000 };
  if (!Object.entries(limits).every(([key, limit]) => typeof value[key] === 'string' && value[key].trim() && value[key].length <= limit)) return false;
  if (!/^\+?[\d ()-]{10,35}$/.test(value.phone) || !/^\+?\d{10,15}$/.test(value.phone.replace(/[ ()-]/g, ''))) return false;
  if (!/^(https:\/\/[^\s]+|\.\/images\/[^\r\n]+|\/ffmenu\/images\/[^\r\n]+|\/images\/[^\r\n]+)$/.test(value.heroImage)) return false;
  const id = item => typeof item === 'string' && item.length > 0 && item.length <= 200;
  return Array.isArray(value.recommendations) && value.recommendations.length <= 500 && value.recommendations.every(id) &&
    value.covers && typeof value.covers === 'object' && !Array.isArray(value.covers) && Object.keys(value.covers).length <= 100 &&
    Object.entries(value.covers).every(([key, item]) => id(key) && id(item));
}

async function authorizedDeliveryAdmin(request, env) {
  if (!env.DELIVERY_ADMIN_TOKEN) return false;
  const auth = request.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return false;
  const encode = new TextEncoder();
  const [a, b] = await Promise.all([auth.slice(7), env.DELIVERY_ADMIN_TOKEN].map(async value => new Uint8Array(await crypto.subtle.digest('SHA-256', encode.encode(value)))));
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function deliverySettings(request, env, corsHeaders) {
  const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json;charset=UTF-8', 'Cache-Control': 'no-store' } });
  const key = env.DELIVERY_SUPABASE_KEY || env.SUPABASE_KEY;
  const headers = { apikey: key, 'Content-Type': 'application/json' };
  if (key && !key.startsWith('sb_')) headers.Authorization = `Bearer ${key}`;
  async function settingsError(response, message) {
    const error = await response.json().catch(() => ({}));
    const diagnostic = {
      version: 'delivery-v3',
      upstream_status: response.status,
      code: typeof error.code === 'string' && /^[A-Za-z0-9_]{1,60}$/.test(error.code) ? error.code : null,
      key_source: env.DELIVERY_SUPABASE_KEY ? 'DELIVERY_SUPABASE_KEY' : 'SUPABASE_KEY',
    };
    console.error('Delivery settings database request failed', diagnostic);
    return reply({ error: message, ...diagnostic }, 503);
  }
  const endpoint = `${env.SUPABASE_URL}/rest/v1/delivery_page_settings`;
  if (request.method === 'GET') {
    const response = await fetch(`${endpoint}?id=eq.1&select=settings`, { headers });
    if (!response.ok) return settingsError(response, 'Settings unavailable');
    const rows = await response.json();
    return reply(rows[0]?.settings || {});
  }
  if (request.method !== 'PUT') return reply({ error: 'Method not allowed' }, 405);
  if (!await authorizedDeliveryAdmin(request, env)) return reply({ error: 'Unauthorized' }, 401);
  const body = await request.text();
  if (body.length > 100000) return reply({ error: 'Request too large' }, 413);
  let value;
  try { value = JSON.parse(body); } catch { return reply({ error: 'Invalid JSON' }, 400); }
  if (!validDeliverySettings(value)) return reply({ error: 'Invalid settings' }, 400);
  const settings = Object.fromEntries(['title', 'description', 'phone', 'heroImage', 'about', 'recommendations', 'covers'].map(key => [key, value[key]]));
  const response = await fetch(`${endpoint}?on_conflict=id`, { method: 'POST', headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ id: 1, settings }) });
  if (!response.ok) return settingsError(response, 'Unable to save settings');
  return reply({ ok: true });
}

export default {
  async fetch(request, env, ctx) {
    // Налаштування CORS, щоб фронтенд міг спокійно робити запит
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    try {
      const url = new URL(request.url);

      if (url.pathname === '/delivery-settings') return await deliverySettings(request, env, corsHeaders);
      
      // Будемо обробляти шлях /menu
      if (url.pathname !== '/menu') {
        return new Response('Not found', { status: 404, headers: corsHeaders });
      }

      // Ці змінні беруться з Cloudflare Secrets
      const supabaseUrl = env.SUPABASE_URL;
      const supabaseKey = env.SUPABASE_KEY;

      if (!supabaseUrl || !supabaseKey) {
        throw new Error("Missing Supabase secrets in worker");
      }

      const headers = {
        'apikey': supabaseKey,
        'Authorization': `Bearer ${supabaseKey}`,
        'Content-Type': 'application/json'
      };

      // Отримуємо категорії
      const catRes = await fetch(`${supabaseUrl}/rest/v1/menu_categories?select=*&order=sort_order`, { headers });
      if (!catRes.ok) throw new Error("Failed to fetch categories from Supabase");
      const categories = await catRes.json();

      // Отримуємо страви
      const dishRes = await fetch(`${supabaseUrl}/rest/v1/menu_dishes?select=*&order=sort_order`, { headers });
      if (!dishRes.ok) throw new Error("Failed to fetch dishes from Supabase");
      const dishes = (await dishRes.json()).filter(d => !isBanquetDish(d));

      // Групуємо страви по категоріям (аби віддати готовий JSON)
      const groupedData = categories.map(cat => {
        let catDishes = dishes.filter(d => d.category_id === cat.id);
        return {
          id: cat.id,
          name: cat.name,
          sort_order: cat.sort_order,
          section: getCategorySection(cat),
          dishes: catDishes.map(d => {
            let parsedExtras = [];
            // Parse extras robustly (depending on how Supabase exports JSONB)
            if (Array.isArray(d.extras)) {
               parsedExtras = d.extras;
            } else if (typeof d.extras === 'string') {
               try { parsedExtras = JSON.parse(d.extras); } catch(e) {}
               if (!Array.isArray(parsedExtras)) parsedExtras = [];
            }
            return { ...d, extras: parsedExtras };
          })
        };
      })
        .filter(cat => cat.dishes && cat.dishes.length > 0)
        .sort((a, b) => {
          const sectionOrder = { bar: 0, food: 1 };
          return (sectionOrder[a.section] - sectionOrder[b.section]) ||
            ((a.sort_order || 0) - (b.sort_order || 0));
        });

      return new Response(JSON.stringify(groupedData), {
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json;charset=UTF-8'
        }
      });

    } catch (err) {
      return new Response(JSON.stringify({ error: err.message }), {
        status: 500,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json;charset=UTF-8'
        }
      });
    }
  }
};
