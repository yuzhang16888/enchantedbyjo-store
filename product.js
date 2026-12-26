// Enchanted by Jo: one product's own page.
// The words are written in the page. The price, options, photos and sold-out state come live from the back room.
(function () {
  const sb = window.sb;
  const id = document.body.dataset.product;
  const $ = (x) => document.getElementById(x);
  const money = (c) => '$' + ((c || 0) / 100).toFixed(2);
  let p = null, opt = null;

  function basketBits() {
    const n = Basket.count();
    $('basket-count').hidden = n === 0;
    $('basket-count').textContent = String(n);
    $('basket-link').setAttribute('aria-label', n ? 'Basket, ' + n + (n === 1 ? ' item' : ' items') : 'Basket, empty');
    $('basket-bar').hidden = n === 0;
    $('basket-bar-text').textContent = n + (n === 1 ? ' item' : ' items');
  }
  function showPhoto(src) {
    $('p-photo').src = src;
    [...$('p-thumbs').children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.src === src)));
  }
  function paint() {
    if (p) {
      $('p-price').textContent = money(opt ? opt.price_cents : p.price_cents);
      const q = Basket.qty(p.id, opt && opt.id);
      $('p-add').disabled = !!p.sold_out;
      $('p-add').textContent = p.sold_out ? 'Sold out' : q ? 'Add one more (' + q + ' in basket)' : 'Add to basket';
      [...$('p-options').children].forEach((b) => b.setAttribute('aria-pressed', String(opt && b.dataset.id === String(opt.id))));
    }
    basketBits();
  }
  function off(text) { $('p-add').disabled = true; $('p-add').textContent = 'Back soon'; $('p-note').textContent = text; }

  async function load() {
    const { data, error } = await sb.from('products')
      .select('id, name, photo_url, price_cents, unit_label, sold_out, extra_photos, options:product_options(id, label, price_cents, photo_url, sort_order)')
      .eq('id', id).maybeSingle();
    if (error) throw error;
    if (!data) { off('This one isn\u2019t available right now. Please check back soon.'); return; }
    p = data;
    const opts = (p.options || []).slice().sort((a, b) => a.sort_order - b.sort_order);
    opt = opts[0] || null;
    if (opts.length > 1) $('p-options').replaceChildren(...opts.map((o) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'opt'; b.textContent = o.label; b.dataset.id = o.id;
      b.addEventListener('click', () => { opt = o; if (o.photo_url) showPhoto(o.photo_url); paint(); });
      return b;
    }));
    const u = p.unit_label || '';
    $('p-unit').textContent = /^\d+$/.test(u) ? (Number(u) > 1 ? 'Pack of ' + u : '') : u;
    const photos = [...new Set([p.photo_url, ...(Array.isArray(p.extra_photos) ? p.extra_photos : [])].filter(Boolean))];
    if (photos.length > 1) $('p-thumbs').replaceChildren(...photos.map((src, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'gal-thumb'; b.dataset.src = src; b.setAttribute('aria-label', 'Show photo ' + (i + 1));
      const im = document.createElement('img'); im.src = src; im.alt = ''; im.loading = 'lazy'; b.append(im);
      b.addEventListener('click', () => showPhoto(src));
      return b;
    }));
    if (photos[0]) showPhoto(photos[0]);
    // Search engines read the live price from here.
    const cents = opt ? opt.price_cents : p.price_cents;
    const ld = document.createElement('script'); ld.type = 'application/ld+json';
    ld.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'Product',
      name: document.querySelector('h1').textContent, image: photos, description: document.querySelector('.p-lede').textContent,
      offers: { '@type': 'Offer', url: document.querySelector('link[rel=canonical]').href, priceCurrency: 'USD', price: (cents / 100).toFixed(2),
        availability: 'https://schema.org/' + (p.sold_out ? 'OutOfStock' : 'InStock') } });
    document.head.append(ld);
    paint();
  }
  $('p-add').addEventListener('click', () => { if (p && !p.sold_out) Basket.add(p.id, opt && opt.id, 1); });
  window.addEventListener('basket:change', paint);
  window.addEventListener('storage', paint);
  basketBits();
  load().catch((e) => { console.error(e); off('Sorry, the price didn\u2019t load. Please refresh the page in a moment.'); });
})();
