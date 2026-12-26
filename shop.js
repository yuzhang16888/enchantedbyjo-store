(function () {
  const sb = window.sb;

  const els = {
    grid: document.getElementById('grid'),
    chips: document.getElementById('chips'),
    status: document.getElementById('status'),
    search: document.getElementById('search'),
    count: document.getElementById('basket-count'),
    link: document.getElementById('basket-link'),
    bar: document.getElementById('basket-bar'),
    barText: document.getElementById('basket-bar-text'),
    dialog: document.getElementById('added'),
    addedItem: document.getElementById('added-item'),
    recs: document.getElementById('recs'),
    recsWrap: document.getElementById('recs-wrap')
  };

  const state = {
    products: [],          // in shop order
    byId: new Map(),
    categories: [],
    cat: 'all',
    query: '',
    chosen: new Map()      // productId -> optionId
  };

  // Makers who have their own page.
  //   match:   words looked for in the maker's name on the product (lower case)
  //   brand / generic: only for items listed under "The Japanese Pantry", where the real
  //   maker is named in the product itself (brand words first, then the kind of product)
  const MAKER_PAGES = [
    { href: "molinari-salame.html", match: ["molinari"], brand: [], generic: [] },
    { href: "sciabica-olive-oil.html", match: ["sciabica"], brand: [], generic: [] },
    { href: "marshalls-farm-honey.html", match: ["marshall"], brand: [], generic: [] },
    { href: "bayview-pasta.html", match: ["bayview"], brand: [], generic: [] },
    { href: "volcano-kimchi.html", match: ["volcano"], brand: [], generic: [] },
    { href: "wadaman-sesame.html", match: ["wadaman"], brand: ["wadaman"], generic: ["sesame"] },
    { href: "yugeta-soy-sauce.html", match: ["yugeta"], brand: ["yugeta"], generic: ["soy sauce", "shoyu"] },
    { href: "yamaki-jozo-miso.html", match: ["yamaki"], brand: ["yamaki"], generic: ["ume miso", "miso"] },
    { href: "kagura-no-sato-yuzu-kosho.html", match: ["kagura", "miyazaki"], brand: ["kagura"], generic: ["yuzu kosho", "yuzu"] }
  ];
  function makerFor(p) {
    const v = ((p.vendor && p.vendor.name) || '').toLowerCase();
    if (!v) return null;
    const direct = MAKER_PAGES.find((m) => m.match.some((t) => v.includes(t)));
    if (direct) return direct;
    if (!v.includes('japanese pantry')) return null;
    const text = (p.name + ' ' + (p.description || '')).toLowerCase();
    const name = p.name.toLowerCase();
    return MAKER_PAGES.find((m) => m.brand.some((t) => text.includes(t)))
        || MAKER_PAGES.find((m) => m.generic.some((t) => name.includes(t)))
        || null;
  }
  // On a maker's own page, <body data-maker-page="..."> shows only that maker's items.
  const ONLY_MAKER = document.body.dataset.makerPage || '';
  const isOnlyMaker = (p) => { if (!ONLY_MAKER) return true; const m = makerFor(p); return !!m && m.href === ONLY_MAKER; };

  const BADGES = { new: 'New', popular: 'Popular', seasonal: 'Seasonal', popup: 'Pop-up' };

  // ---------- categories (pills and their own pages) ----------
  // A product is in a category when it has the tag (ticked in the back room).
  // Until a product has any tags, the shop makes a careful guess from its old category or its name.
  const catName = (p) => ((p.category && p.category.name) || '').toLowerCase();
  const nameOf = (p) => (p.name || '').toLowerCase();
  const untagged = (p) => !(p.tags || []).length;
  const COLLECTIONS = [
    { slug: 'japanese-pantry', name: 'Japanese Pantry', tag: 'japanese', guess: (p) => catName(p).includes('japanese') },
    { slug: 'meal-kits', name: 'Meal Kits', tag: 'meal-kit', guess: () => false },
    { slug: 'spicy-sauces', name: 'Spicy Sauces', tag: 'spicy', guess: () => false },
    { slug: 'vegan', name: 'Vegan', tag: 'vegan', guess: (p) => untagged(p) && /\bvegan\b/.test(nameOf(p)) },
    { slug: 'gluten-free', name: 'Gluten Free', tag: 'gluten-free', guess: (p) => untagged(p) && /gluten[ -]?free/.test(nameOf(p)) },
    { slug: 'yuzu', name: 'Yuzu', tag: 'yuzu', guess: (p) => untagged(p) && /yuzu/.test(nameOf(p)) },
    { slug: 'ume', name: 'Ume', tag: 'ume', guess: (p) => untagged(p) && /\bume\b|umeboshi/.test(nameOf(p)) },
    { slug: 'drinking-vinegar', name: 'Drinking Vinegar', tag: 'drinking-vinegar', guess: (p) => /vinegar/.test(nameOf(p)) && /yuzu|plum|ume|drink/.test(nameOf(p)) },
    { slug: 'soy-sauce-ponzu', name: 'Soy Sauce & Ponzu', tag: 'soy-sauce', guess: (p) => /soy sauce|shoyu|tamari|ponzu/.test(nameOf(p)) },
    { slug: 'kimchi', name: 'Kimchi', tag: 'kimchi', guess: (p) => /kimchi/.test(nameOf(p)) },
    { slug: 'tea', name: 'Tea', tag: 'tea', guess: (p) => /\btea\b/.test(nameOf(p)) },
    { slug: 'gifts', name: 'Gifts', tag: 'gift', guess: (p) => /gift|box/.test(catName(p)) },
    { slug: 'pantry', name: 'Pantry', tag: 'pantry', guess: (p) => catName(p).includes('pantry') },
    { slug: 'bakery-drinks', name: 'Bakery & Drinks', tag: 'bakery-drinks', guess: (p) => /bakery|coffee|tea/.test(catName(p)) }
  ];
  // The buttons at the top of the shop, in order. The other category pages are linked in the footer.
  const CHIPS = [{ slug: 'index', name: 'Best sellers' }, { slug: 'drinking-vinegar', name: 'Drinking Vinegar' }, { slug: 'soy-sauce-ponzu', name: 'Soy Sauce & Ponzu' }, { slug: 'ume', name: 'Miso & Ume' }, { slug: 'spicy-sauces', name: 'Chili Sauce' }, { slug: 'kimchi', name: 'Kimchi' }, { slug: 'tea', name: 'Tea' }, { slug: 'gluten-free', name: 'Gluten Free' }, { slug: 'vegan', name: 'Vegan' }];
  const hasTag = (p, t) => (p.tags || []).includes(t);
  const inCollection = (p, c) => hasTag(p, c.tag) || c.guess(p);
  // On a category page, <body data-collection="..."> shows only that category.
  const ONLY_COLL = COLLECTIONS.find((c) => c.slug === document.body.dataset.collection) || null;
  // Small badges on the card come only from real tags, never from guesses.
  const TAG_BADGES = [['vegan', 'Vegan'], ['gluten-free', 'Gluten Free'], ['spicy', 'Spicy'], ['organic', 'Organic'], ['yuzu', 'Yuzu'], ['ume', 'Ume']];

  // ---------- shop order ----------
  // Jo's order: these come first, in this order. best: true shows the "best seller" badge
  // (top 3 by bottles and jars sold, Nov 1 to Dec 23, 2026, pop-ups included).
  const TOP = [
    { id: '5afa1451-9f19-48af-b01f-8c72c719cb7b', page: 'azalinas-malaysian-sauces.html', best: true }, // Azalina's Malaysian Sauces
    { id: 'be13df88-e551-4778-bdb1-704a49b544a1', page: 'yuzu-drinking-vinegar.html', best: true }, // Yuzu Drinking Vinegar
    { id: '794706ff-ef10-4749-b191-f22591f11bc9', page: 'plum-drinking-vinegar.html', best: true }, // Plum (Ume) Drinking Vinegar
    { id: 'ce3569e7-f7b1-4ce4-8c2e-731be2c23540', page: 'umeboshi.html', best: false }, // Organic Umeboshi (Pickled Plums)
    { id: '41e68c40-3de7-487f-a71e-6604b6f1c61c', page: 'ume-miso.html', best: false }, // Ume Miso (Plum Miso)
    { id: '1a2dfbf2-1143-4ff2-8d6e-0af508e6667a', page: 'suehiro-ponzu.html', best: false }, // Suehiro Ponzu Sauce
  ];
  const topAt = (p) => TOP.findIndex((t) => t.id === p.id);
  // Then: tea, other Asian pantry goods, everything else, and gift wrapping last.
  function shelf(p) {
    const t = topAt(p);
    if (t >= 0) return t;
    const v = ((p.vendor && p.vendor.name) || '').toLowerCase();
    if (/\btea\b/.test(nameOf(p))) return 100;
    if (hasTag(p, 'japanese') || hasTag(p, 'meal-kit') || catName(p).includes('japanese') || /volcano|azalina/.test(v) || /kimchi|gochujang/.test(nameOf(p))) return 200;
    if (/wrapping|gift bag|card/.test(nameOf(p))) return 400;
    return 300;
  }
  const pageOf = (p) => { const t = TOP[topAt(p)]; return t ? t.page : null; };

  // ---------- helpers ----------
  const money = (cents) => '$' + (cents / 100).toFixed(2);
  function el(tag, attrs = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid) n.append(kid);
    return n;
  }
  function initials(name) {
    if (!name) return '';
    return name.replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  }
  function unitText(u) {
    if (!u) return '';
    if (/^\d+$/.test(u)) return Number(u) > 1 ? 'Pack of ' + u : '';
    return u;
  }
  function optionsOf(p) { return p.options; }
  // A picture that fails to load turns into a soft placeholder instead of a broken image.
  function photoEl(src, alt, fallbackText, cls) {
    const ph = () => el('div', { class: cls === 'thumb' ? 'thumb' : 'ph', 'aria-hidden': 'true', text: fallbackText || '' });
    if (!src) return ph();
    const img = el('img', { src, alt: alt || '', loading: 'lazy', class: cls || null });
    img.addEventListener('error', () => img.replaceWith(ph()), { once: true });
    return img;
  }
  function chosenOption(p) {
    const opts = optionsOf(p);
    if (!opts.length) return null;
    const id = state.chosen.get(p.id);
    return opts.find((o) => o.id === id) || opts[0];
  }
  function priceOf(p, opt) { return opt ? opt.price_cents : (p.price_cents || 0); }
  function photoOf(p, opt) { return (opt && opt.photo_url) || p.photo_url || null; }
  function lineName(p, opt) { return opt ? p.name + ', ' + opt.label : p.name; }

  // All of a product's photos: the chosen option's photo first, then the main photo, then the extras.
  // Products without extra photos look exactly like before (one photo).
  function photosOf(p, opt) {
    if (!(p.extra_photos || []).length) { const one = photoOf(p, opt); return one ? [one] : []; }
    const out = [];
    [opt && opt.photo_url, p.photo_url, ...(p.extra_photos || [])].forEach((u) => { if (u && !out.includes(u)) out.push(u); });
    return out;
  }
  const recipeHref = (r) => 'recipe.html?r=' + encodeURIComponent(r.slug);

  // Swipeable photos with dots and a "1/4" count. One photo looks exactly like before.
  // big = the Read more pop-up, which also gets arrows and small thumbnails.
  function gallery(urls, alt, fallbackText, big) {
    if (urls.length <= 1) return photoEl(urls[0], alt, fallbackText);
    let list = urls.slice();
    const track = el('div', { class: 'gal-track', tabindex: '0', role: 'group', 'aria-label': 'Photos of ' + alt + '. Swipe for more.' });
    const count = el('span', { class: 'gal-count', 'aria-hidden': 'true' });
    const dots = el('div', { class: 'gal-dots', 'aria-hidden': 'true' });
    const thumbs = big ? el('div', { class: 'gal-thumbs' }) : null;
    const wrap = el('div', { class: 'gal' + (big ? ' big' : '') }, track, count, dots);
    const at = () => Math.min(list.length - 1, Math.round(track.scrollLeft / Math.max(1, track.clientWidth)));
    const go = (i) => track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' });
    function paint() {
      const i = at();
      count.textContent = (i + 1) + '/' + list.length;
      dots.replaceChildren(...list.map((_, k) => el('span', { class: k === i ? 'on' : null })));
      if (thumbs) thumbs.replaceChildren(...list.map((u, k) => el('button', {
        type: 'button', class: 'gal-thumb', 'aria-label': 'Show photo ' + (k + 1), 'aria-pressed': String(k === i), onclick: () => go(k)
      }, el('img', { src: u, alt: '', loading: 'lazy' }))));
      wrap.classList.toggle('one', list.length <= 1);
    }
    list.forEach((u, k) => {
      const img = el('img', { src: u, alt: k === 0 ? alt : '', loading: k === 0 ? null : 'lazy', draggable: 'false' });
      // A photo that doesn't load is quietly dropped from the set.
      img.addEventListener('error', () => {
        img.remove(); list = list.filter((x) => x !== u);
        if (!list.length) wrap.replaceWith(photoEl(null, alt, fallbackText)); else paint();
      }, { once: true });
      track.append(img);
    });
    if (big) {
      wrap.append(
        el('button', { type: 'button', class: 'gal-arrow prev', 'aria-label': 'Previous photo', onclick: () => go((at() - 1 + list.length) % list.length) }, arrowIcon('M15 6l-6 6 6 6')),
        el('button', { type: 'button', class: 'gal-arrow next', 'aria-label': 'Next photo', onclick: () => go((at() + 1) % list.length) }, arrowIcon('M9 6l6 6-6 6')));
    }
    let raf = 0;
    track.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); }, { passive: true });
    paint();
    return big ? el('div', { class: 'gal-big-wrap' }, wrap, thumbs) : wrap;
  }
  function arrowIcon(d) {
    const ns = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(ns, 'svg');
    [['width', '18'], ['height', '18'], ['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '2'],
     ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']].forEach(([k, v]) => s.setAttribute(k, v));
    const pth = document.createElementNS(ns, 'path'); pth.setAttribute('d', d); s.append(pth);
    return s;
  }
  function potIcon() {
    const ns = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(ns, 'svg');
    [['width', '14'], ['height', '14'], ['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '2'],
     ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']].forEach(([k, v]) => s.setAttribute(k, v));
    ['M4 11h16', 'M5 11a7 7 0 0 0 14 0', 'M12 4v3'].forEach((d) => { const pth = document.createElementNS(ns, 'path'); pth.setAttribute('d', d); s.append(pth); });
    return s;
  }

  // ---------- load ----------
  async function load() {
    const base = 'id, name, description, photo_url, price_cents, unit_label, badge, sold_out, sort_order, ' +
                 'vendor:vendors(id, name, logo_url), category:categories(slug, name, sort_order), ' +
                 'options:product_options(id, label, price_cents, photo_url, sort_order), ' +
                 'pairings:pairings!pairings_product_id_fkey(paired_product_id, position)';
    const extra = ', extra_photos, recipes:recipe_products(position, recipe:recipes(slug, name, photo_url))';
    const tagCol = ', tags';
    const products = (cols) => sb.from('products').select(cols)
      .order('sort_order', { ascending: true }).order('name', { ascending: true });
    const [firstRes, catRes] = await Promise.all([
      products(base + extra + tagCol),
      sb.from('categories').select('slug, name, sort_order').order('sort_order')
    ]);
    // If the new photo/recipe parts aren't set up yet, the shop still works as before.
    let prodRes = firstRes;
    if (prodRes.error) prodRes = await products(base + extra);
    if (prodRes.error) prodRes = await products(base);
    if (prodRes.error || catRes.error) throw (prodRes.error || catRes.error);

    state.products = prodRes.data.map((p) => ({
      ...p,
      options: (p.options || []).slice().sort((a, b) => a.sort_order - b.sort_order),
      pairings: (p.pairings || []).slice().sort((a, b) => a.position - b.position),
      extra_photos: Array.isArray(p.extra_photos) ? p.extra_photos.filter((u) => typeof u === 'string' && u) : [],
      tags: Array.isArray(p.tags) ? p.tags : [],
      recipes: (p.recipes || []).filter((r) => r && r.recipe).sort((a, b) => a.position - b.position).map((r) => r.recipe)
    }));
    state.products = state.products.map((p, i) => [shelf(p), i, p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
    state.products.forEach((p) => state.byId.set(p.id, p));
    const used = new Set(state.products.map((p) => p.category && p.category.slug));
    state.categories = catRes.data.filter((c) => used.has(c.slug));
  }

  // ---------- render ----------
  // The pills are links: each category has its own page (good for Google too).
  function renderChips() {
    if (!els.chips) return;
    const here = ONLY_COLL ? ONLY_COLL.slug : 'index';
    els.chips.replaceChildren(
      ...CHIPS.map((c) =>
        el('a', {
          class: 'chip', text: c.name, href: c.slug + '.html',
          'aria-current': c.slug === here ? 'page' : null
        }))
    );
  }

  function visibleProducts() {
    const q = state.query.trim().toLowerCase();
    return state.products.filter((p) => {
      if (!isOnlyMaker(p)) return false;
      if (ONLY_COLL && !inCollection(p, ONLY_COLL)) return false;
      if (!q) return true;
      const hay = [p.name, p.description, p.vendor && p.vendor.name, ...p.options.map((o) => o.label)].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }

  function badgesFor(p) {
    const list = [];
    const t = topAt(p);
    if (t >= 0 && TOP[t].best) list.push(el('span', { class: 'badge best', text: '#' + (t + 1) + ' best seller' }));
    else if (p.badge && BADGES[p.badge]) list.push(el('span', { class: 'badge ' + p.badge, text: BADGES[p.badge] }));
    TAG_BADGES.forEach(([t, label]) => { if (hasTag(p, t)) list.push(el('span', { class: 'badge tag-' + t, text: label })); });
    return list.length ? el('div', { class: 'badges' }, list) : null;
  }

  function productCard(p) {
    const opt = chosenOption(p);
    const vendorName = p.vendor ? p.vendor.name : '';

    const photoBox = el('div', { class: 'photo' },
      gallery(photosOf(p, opt), lineName(p, opt), initials(vendorName || p.name)),
      badgesFor(p)
    );

    // The maker's logo and name open the maker's page, when that maker has one.
    const makerPg = ONLY_MAKER ? null : makerFor(p);
    const makerHref = makerPg ? makerPg.href : null;
    const maker = vendorName ? el(makerHref ? 'a' : 'div',
      { class: makerHref ? 'maker maker-link' : 'maker', href: makerHref, 'aria-label': makerHref ? 'About ' + vendorName : null },
      p.vendor.logo_url ? el('img', { class: 'maker-logo', src: p.vendor.logo_url, alt: '', loading: 'lazy' })
                        : el('span', { class: 'maker-initials', 'aria-hidden': 'true', text: initials(vendorName) }),
      el('span', { class: 'maker-name', text: vendorName })
    ) : null;

    // Every card has the same slots, so all cards line up at the same size.
    const options = el('div', { class: 'options', role: p.options.length ? 'group' : null,
        'aria-label': p.options.length ? 'Choose an option for ' + p.name : null },
      p.options.map((o) => el('button', {
        type: 'button', class: 'opt', text: o.label,
        'aria-pressed': String(opt && o.id === opt.id),
        onclick: () => { state.chosen.set(p.id, o.id); refreshCard(p.id); }
      }))
    );
    const desc = el('p', { class: 'desc', text: p.description || '' });
    const hasMore = !!(p.description && p.description.length > 60) || photosOf(p, null).length > 1;
    const more = el('button', {
      type: 'button', class: 'more', text: 'Read more',
      'data-empty': hasMore ? null : 'true', 'aria-hidden': hasMore ? null : 'true', tabindex: hasMore ? null : '-1',
      'aria-haspopup': 'dialog', onclick: () => openInfo(p)
    });
    // Small green tag for products that have a recipe. One recipe opens it; several open the list in Read more.
    const rs = p.recipes || [];
    const recipeTag = !rs.length ? null : rs.length === 1
      ? el('a', { class: 'recipe-tag', href: recipeHref(rs[0]), 'aria-label': 'Recipe: ' + rs[0].name }, potIcon(), 'Recipe')
      : el('button', { type: 'button', class: 'recipe-tag', 'aria-haspopup': 'dialog', onclick: () => openInfo(p, true) }, potIcon(), 'Recipes');
    const moreRow = el('div', { class: 'more-row' }, more, recipeTag);

    const unit = unitText(p.unit_label);
    const priceRow = el('div', { class: 'price-row' },
      el('span', { class: 'price', text: money(priceOf(p, opt)) }),
      unit ? el('span', { class: 'unit', text: unit }) : null
    );

    const qty = Basket.qty(p.id, opt && opt.id);
    let action;
    if (p.sold_out) {
      action = el('button', { type: 'button', class: 'add', disabled: true, text: 'Sold out' });
    } else if (qty > 0) {
      action = el('div', { class: 'stepper' },
        el('button', { type: 'button', 'aria-label': 'Remove one ' + lineName(p, opt), text: '−',
          onclick: () => Basket.setQty(p.id, opt && opt.id, qty - 1) }),
        el('span', { 'aria-live': 'polite', text: String(qty) }),
        el('button', { type: 'button', 'aria-label': 'Add one more ' + lineName(p, opt), text: '+',
          onclick: () => addAndShow(p, opt) })
      );
    } else {
      action = el('button', { type: 'button', class: 'add', text: 'Add to basket', onclick: () => addAndShow(p, opt) });
    }

    return el('article', { class: 'product', 'data-id': p.id },
      photoBox,
      el('div', { class: 'body' }, maker, el('h3', { text: pageOf(p) ? null : p.name }, pageOf(p) ? el('a', { class: 'p-link', href: pageOf(p), text: p.name }) : null), options, desc, moreRow, priceRow, action)
    );
  }

  function refreshCard(id) {
    document.querySelectorAll('[data-id="' + id + '"]').forEach((old) => old.replaceWith(productCard(state.byId.get(id))));
  }

  // A category page can have sections, e.g. <section data-group="yuzu"> with a .grid inside.
  // Each section shows this page's products with that tag; the main grid shows the rest.
  const groups = [...document.querySelectorAll('[data-group]')];
  function renderGrid() {
    let list = visibleProducts();
    const shown = new Set();
    groups.forEach((g) => {
      const mine = list.filter((p) => hasTag(p, g.dataset.group));
      mine.forEach((p) => shown.add(p.id));
      g.hidden = !mine.length;
      g.querySelector('.grid').replaceChildren(...mine.map(productCard));
    });
    if (groups.length) {
      list = list.filter((p) => !shown.has(p.id));
      const rest = document.getElementById('rest');
      if (rest) rest.hidden = !list.length && shown.size > 0;
    }
    const empty = !list.length && !shown.size;
    els.status.textContent = !empty ? '' : ONLY_MAKER ? 'Back soon. Nothing from this maker this week.' : (state.query ? 'Nothing matches “' + state.query + '” this week.' : 'Nothing here this week.');
    els.grid.replaceChildren(...list.map(productCard));
    const sh = document.getElementById('shelf-h');
    if (sh) sh.hidden = !!state.query;
  }

  function renderBasketBits() {
    const lines = Basket.lines();
    const n = lines.reduce((s, l) => s + l.qty, 0);
    let subtotal = 0;
    for (const l of lines) {
      const p = state.byId.get(l.productId);
      if (!p) continue;
      const o = l.optionId ? p.options.find((x) => x.id === l.optionId) : null;
      subtotal += priceOf(p, o) * l.qty;
    }
    els.count.hidden = n === 0;
    els.count.textContent = String(n);
    els.link.setAttribute('aria-label', n ? 'Basket, ' + n + (n === 1 ? ' item' : ' items') : 'Basket, empty');
    els.bar.hidden = n === 0;
    els.barText.textContent = n + (n === 1 ? ' item, ' : ' items, ') + money(subtotal);
  }

  // ---------- pop-up ----------
  function recommendations(p) {
    const picked = p.pairings.map((x) => state.byId.get(x.paired_product_id)).filter(Boolean);
    const pool = [
      ...picked,
      ...state.products.filter((x) => p.vendor && x.vendor && x.vendor.id === p.vendor.id),
      ...state.products.filter((x) => p.category && x.category && x.category.slug === p.category.slug)
    ];
    const seen = new Set([p.id]);
    const out = [];
    for (const x of pool) {
      if (seen.has(x.id) || x.sold_out) continue;
      seen.add(x.id);
      out.push(x);
      if (out.length === 3) break;
    }
    return out;
  }

  function addAndShow(p, opt) {
    Basket.add(p.id, opt && opt.id, 1);
    const photo = photoOf(p, opt);
    els.addedItem.replaceChildren(
      photoEl(photo, '', '', 'thumb'),
      el('div', {},
        p.vendor ? el('span', { class: 'maker-name', text: p.vendor.name }) : null,
        el('span', { style: 'font-size:16px;font-weight:500', text: lineName(p, opt) }),
        el('span', { style: 'font-size:15px;font-weight:600', text: money(priceOf(p, opt)) })
      )
    );
    const recs = recommendations(p);
    els.recsWrap.hidden = recs.length === 0;
    els.recs.replaceChildren(...recs.map((r) => {
      const ro = r.options[0] || null;
      const rp = photoOf(r, ro);
      return el('article', { class: 'rec' },
        photoEl(rp, '', ''),
        el('div', { class: 'rec-body' },
          r.vendor ? el('span', { class: 'maker-name', text: r.vendor.name }) : null,
          el('span', { class: 'rec-name', text: r.name }),
          el('span', { class: 'price', text: (r.options.length > 1 ? 'From ' : '') + money(priceOf(r, ro)) }),
          el('button', { type: 'button', class: 'add', text: 'Add',
            onclick: (e) => { Basket.add(r.id, ro && ro.id, 1); e.currentTarget.textContent = 'Added'; e.currentTarget.disabled = true; } })
        )
      );
    }));
    if (!els.dialog.open) els.dialog.showModal();
  }

  // ---------- product details pop-up ("Read more") ----------
  const info = el('dialog', { class: 'info', 'aria-labelledby': 'info-h' });
  document.body.append(info);
  info.addEventListener('click', (e) => { if (e.target === info) info.close(); });
  function openInfo(p, toRecipes) {
    const opt = chosenOption(p);
    const unit = unitText(p.unit_label);
    const rs = p.recipes || [];
    const recipeBox = rs.length ? el('section', { class: 'info-recipes', 'aria-labelledby': 'info-rec-h' },
      el('h3', { id: 'info-rec-h', text: rs.length === 1 ? 'Recipe with this' : 'Recipes with this' }),
      rs.map((r) => el('a', { class: 'info-recipe', href: recipeHref(r) },
        r.photo_url ? el('img', { src: r.photo_url, alt: '', loading: 'lazy' }) : el('span', { class: 'info-recipe-ph', 'aria-hidden': 'true' }),
        el('span', { class: 'info-recipe-name', text: r.name }),
        arrowIcon('M9 6l6 6-6 6')))) : null;
    info.replaceChildren(
      el('div', { class: 'info-photo' },
        gallery(photosOf(p, opt), lineName(p, opt), initials((p.vendor && p.vendor.name) || p.name), true),
        el('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: () => info.close() }, closeIcon())
      ),
      el('div', { class: 'info-body' },
        p.vendor ? el('span', { class: 'maker-name', text: p.vendor.name }) : null,
        el('h2', { id: 'info-h', text: lineName(p, opt) }),
        el('div', { class: 'price-row' },
          el('span', { class: 'price', text: money(priceOf(p, opt)) }),
          unit ? el('span', { class: 'unit', text: unit }) : null),
        el('p', { text: p.description || '' }),
        recipeBox,
        p.sold_out ? el('button', { type: 'button', class: 'add', disabled: true, text: 'Sold out' })
          : el('button', { type: 'button', class: 'add', text: 'Add to basket',
              onclick: () => { info.close(); addAndShow(p, opt); } })
      )
    );
    info.showModal();
    if (toRecipes && recipeBox) recipeBox.scrollIntoView({ block: 'center' });
  }
  function closeIcon() {
    const ns = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(ns, 'svg');
    s.setAttribute('width', '18'); s.setAttribute('height', '18'); s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '2');
    s.setAttribute('stroke-linecap', 'round'); s.setAttribute('aria-hidden', 'true');
    for (const d of ['M6 6l12 12', 'M18 6L6 18']) { const pth = document.createElementNS(ns, 'path'); pth.setAttribute('d', d); s.append(pth); }
    return s;
  }

  function closeDialog() { if (els.dialog.open) els.dialog.close(); }
  document.getElementById('added-close').addEventListener('click', closeDialog);
  document.getElementById('keep-shopping').addEventListener('click', closeDialog);
  els.dialog.addEventListener('click', (e) => { if (e.target === els.dialog) closeDialog(); });

  // ---------- wire up ----------
  let searchTimer;
  if (els.search) els.search.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { state.query = els.search.value; renderGrid(); }, 120);
  });
  window.addEventListener('basket:change', () => { renderBasketBits(); renderGrid(); });
  window.addEventListener('storage', () => { renderBasketBits(); renderGrid(); });

  // Delivery panel: read the free-delivery rules and fees from the back room's Delivery zones.
  async function renderZones() {
    const strip = document.getElementById('strip-delivery');
    const box = document.getElementById('zones');
    if (!box && !strip) return;
    const { data, error } = await sb.from('delivery_zones').select('name, free_over_cents, fee_cents').eq('active', true).order('free_over_cents');
    if (error || !data || !data.length) return;   // keep the built-in text
    const dollars = (c) => '$' + (c % 100 ? (c / 100).toFixed(2) : String(c / 100));
    const short = (n) => /san francisco/i.test(n) ? 'SF' : n.replace(/\s*county$/i, '');
    if (strip) strip.textContent = 'Free delivery: ' + data.map((z) => short(z.name) + ' over ' + dollars(z.free_over_cents)).join(' · ');
    if (box) box.replaceChildren(...data.map((z) => el('div', { class: 'zone' },
      el('span', { class: 'zone-name', text: z.name }),
      el('span', { class: 'zone-rule', text: 'Orders over ' + dollars(z.free_over_cents) }),
      el('span', { class: 'zone-fee', text: z.fee_cents != null ? money(z.fee_cents) + ' delivery below that' : 'Minimum order for delivery' }))));
  }
  renderZones().catch(() => {});

  load()
    .then(() => {
      renderChips(); renderGrid(); renderBasketBits();
      // Maker page: show the maker's logo next to the page title.
      const slot = document.getElementById('maker-logo');
      const mine = ONLY_MAKER && state.products.find((p) => isOnlyMaker(p) && p.vendor && p.vendor.logo_url);
      if (slot && mine) slot.replaceChildren(el('img', { src: mine.vendor.logo_url, alt: '' }));
    })
    .catch((err) => {
      console.error(err);
      els.status.textContent = 'Sorry, this week’s items didn’t load. Please refresh the page in a moment.';
    });
})();
