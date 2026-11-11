// Enchanted by Jo: the recipe pages.
//   recipes.html          shows every published recipe
//   recipe.html?r=<slug>  shows one recipe, with "Shop the ingredients" and "More recipes"
// Recipes are written in the back room's Recipes tab and read from Supabase.
(function () {
  const sb = window.sb;
  const { el } = window.EnchantedAuth;
  const statusEl = document.getElementById('status');
  const money = (cents) => '$' + ((cents || 0) / 100).toFixed(2);
  const recipeHref = (r) => 'recipe.html?r=' + encodeURIComponent(r.slug);
  const initials = (name) => (name || '').replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase();

  // A picture that fails to load turns into a soft placeholder.
  function photo(src, alt, cls, fallback) {
    const ph = () => el('div', { class: 'ph ' + (cls || ''), 'aria-hidden': 'true', text: fallback || '' });
    if (!src) return ph();
    const img = el('img', { src, alt: alt || '', loading: 'lazy', class: cls || null });
    img.addEventListener('error', () => img.replaceWith(ph()), { once: true });
    return img;
  }
  // One item per line; drops bullets or numbers people type at the start.
  const lines = (t) => String(t || '').split(/\r?\n/).map((x) => x.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean);

  // Basket count in the top bar and the "View basket" bar.
  function renderBasketBits() {
    const n = Basket.count();
    const count = document.getElementById('basket-count');
    const link = document.getElementById('basket-link');
    const bar = document.getElementById('basket-bar');
    const barText = document.getElementById('basket-bar-text');
    if (count) { count.hidden = n === 0; count.textContent = String(n); }
    if (link) link.setAttribute('aria-label', n ? 'Basket, ' + n + (n === 1 ? ' item' : ' items') : 'Basket, empty');
    if (bar) bar.hidden = n === 0;
    if (barText) barText.textContent = n + (n === 1 ? ' item' : ' items');
  }
  window.addEventListener('basket:change', renderBasketBits);
  window.addEventListener('storage', renderBasketBits);
  renderBasketBits();

  function setMeta(name, value, attr) {
    let m = document.head.querySelector('meta[' + (attr || 'name') + '="' + name + '"]');
    if (!m) { m = document.createElement('meta'); m.setAttribute(attr || 'name', name); document.head.append(m); }
    m.setAttribute('content', value);
  }

  // ---------- All recipes ----------
  async function showList() {
    const box = document.getElementById('recipe-list');
    const { data, error } = await sb.from('recipes')
      .select('slug, name, photo_url, created_at, items:recipe_products(position, product:products(name, vendor:vendors(name)))')
      .eq('published', true).order('created_at', { ascending: false });
    if (error) throw error;
    statusEl.textContent = data.length ? '' : 'New recipes are coming soon.';
    box.replaceChildren(...data.map((r) => {
      const makers = [];
      (r.items || []).slice().sort((a, b) => a.position - b.position).forEach((i) => {
        const n = i.product && ((i.product.vendor && i.product.vendor.name) || i.product.name);
        if (n && !makers.includes(n)) makers.push(n);
      });
      return el('a', { class: 'recipe-card', href: recipeHref(r) },
        photo(r.photo_url, '', null, ''),
        el('span', { class: 'recipe-card-body' },
          el('strong', { text: r.name }),
          makers.length ? el('span', { text: 'Uses ' + makers.slice(0, 3).join(', ') }) : null));
    }));
  }

  // ---------- One recipe ----------
  async function showOne() {
    const slug = new URLSearchParams(location.search).get('r') || '';
    const article = document.getElementById('recipe');
    const { data: r, error } = slug ? await sb.from('recipes')
      .select('id, slug, name, photo_url, serves, time_text, intro, ingredients, steps, ' +
              'items:recipe_products(position, product:products(id, name, photo_url, price_cents, unit_label, sold_out, ' +
              'vendor:vendors(name), options:product_options(id, label, price_cents, photo_url, sort_order)))')
      .eq('slug', slug).eq('published', true).maybeSingle() : { data: null, error: null };
    if (error) throw error;
    if (!r) {
      statusEl.textContent = 'Sorry, this recipe isn’t here anymore.';
      document.title = 'Recipe not found | Enchanted by Jo';
      setMeta('robots', 'noindex');
      await showMore(null);
      return;
    }

    document.title = r.name + ' Recipe | Enchanted by Jo';
    const about = (r.intro || '').replace(/\s+/g, ' ').trim();
    setMeta('description', (about ? about.slice(0, 150) : 'A recipe made with small-batch San Francisco makers.') + ' Shop the ingredients at Enchanted by Jo.');
    setMeta('og:title', r.name + ' | Enchanted by Jo', 'property');
    if (r.photo_url) setMeta('og:image', r.photo_url, 'property');
    const canon = document.createElement('link');
    canon.rel = 'canonical'; canon.href = 'https://enchantedbyjo.com/recipe?r=' + encodeURIComponent(r.slug);
    document.head.append(canon);

    const ingredients = lines(r.ingredients);
    const steps = lines(r.steps);
    const products = (r.items || []).slice().sort((a, b) => a.position - b.position).map((i) => i.product).filter(Boolean);

    // Search engines read this recipe card.
    const ld = { '@context': 'https://schema.org', '@type': 'Recipe', name: r.name,
      author: { '@type': 'Organization', name: 'Enchanted by Jo' },
      recipeIngredient: ingredients, recipeInstructions: steps.map((t) => ({ '@type': 'HowToStep', text: t })) };
    if (r.photo_url) ld.image = [r.photo_url];
    if (about) ld.description = about;
    if (r.serves) ld.recipeYield = r.serves;
    const ldTag = document.createElement('script'); ldTag.type = 'application/ld+json'; ldTag.textContent = JSON.stringify(ld);
    document.head.append(ldTag);

    article.replaceChildren(
      r.photo_url ? photo(r.photo_url, r.name, 'recipe-hero') : null,
      el('div', { class: 'recipe-head' },
        el('span', { class: 'eyebrow', text: 'Recipes' }),
        el('h1', { text: r.name }),
        (r.serves || r.time_text) ? el('div', { class: 'recipe-meta' },
          r.serves ? el('span', { text: 'Serves ' + r.serves }) : null,
          r.time_text ? el('span', { text: r.time_text }) : null) : null,
        r.intro ? el('p', { class: 'recipe-intro', text: r.intro }) : null),
      products.length ? el('section', { class: 'recipe-section recipe-shop', 'aria-labelledby': 'shop-h' },
        el('h2', { id: 'shop-h', text: 'Shop the ingredients' }),
        ...products.map(shopItem)) : null,
      ingredients.length ? el('section', { class: 'recipe-section', 'aria-labelledby': 'ing-h' },
        el('h2', { id: 'ing-h', text: 'Ingredients' }),
        el('ul', { class: 'recipe-list' }, ingredients.map((t) => el('li', { text: t })))) : null,
      steps.length ? el('section', { class: 'recipe-section', 'aria-labelledby': 'steps-h' },
        el('h2', { id: 'steps-h', text: 'Steps' }),
        el('ol', { class: 'recipe-steps' }, steps.map((t) => el('li', {}, el('span', { text: t }))))) : null);
    article.hidden = false;
    statusEl.textContent = '';
    await showMore(r.slug);
  }

  // A product in "Shop the ingredients": photo, name, price, an option picker if needed, and Add.
  function shopItem(p) {
    const opts = (p.options || []).slice().sort((a, b) => a.sort_order - b.sort_order);
    let opt = opts[0] || null;
    const priceEl = el('span', { class: 'price' });
    const pic = el('div', { style: 'display:contents' });
    const btn = el('button', { type: 'button', class: 'add' });
    function paint() {
      priceEl.textContent = money(opt ? opt.price_cents : p.price_cents);
      pic.replaceChildren(photo((opt && opt.photo_url) || p.photo_url, '', null, initials((p.vendor && p.vendor.name) || p.name)));
      const q = Basket.qty(p.id, opt && opt.id);
      btn.disabled = !!p.sold_out;
      btn.textContent = p.sold_out ? 'Back soon' : q ? 'Added (' + q + ')' : 'Add';
      btn.setAttribute('aria-label', p.sold_out ? p.name + ' is sold out' : 'Add ' + p.name + (opt ? ', ' + opt.label : '') + ' to basket');
    }
    btn.addEventListener('click', () => { Basket.add(p.id, opt && opt.id, 1); });
    window.addEventListener('basket:change', paint);
    let picker = null;
    if (opts.length > 1) {
      picker = el('select', { 'aria-label': 'Choose an option for ' + p.name },
        opts.map((o) => el('option', { value: o.id, text: o.label + ', ' + money(o.price_cents) })));
      picker.addEventListener('change', () => { opt = opts.find((o) => String(o.id) === picker.value) || opts[0]; paint(); });
    }
    paint();
    return el('div', { class: 'recipe-item' }, pic,
      el('div', { class: 'recipe-item-info' },
        p.vendor ? el('span', { class: 'maker-name', text: p.vendor.name }) : null,
        el('span', { class: 'rname', text: p.name }),
        priceEl, picker),
      btn);
  }

  async function showMore(currentSlug) {
    const { data } = await sb.from('recipes').select('slug, name').eq('published', true)
      .order('created_at', { ascending: false }).limit(13);
    const others = (data || []).filter((x) => x.slug !== currentSlug).slice(0, 12);
    if (!others.length) return;
    document.getElementById('more-row').replaceChildren(...others.map((x) => el('a', { class: 'pill-btn', href: recipeHref(x), text: x.name })));
    document.getElementById('more-recipes').hidden = false;
  }

  const job = document.getElementById('recipe-list') ? showList() : showOne();
  job.catch((err) => {
    console.error(err);
    statusEl.textContent = 'Sorry, this didn’t load. Please refresh the page in a moment.';
  });
})();
