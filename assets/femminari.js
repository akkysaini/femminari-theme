(function () {
  'use strict';

  const SZ_INFO = {
    '2.2': '2¼ in / 57 mm',
    '2.4': '2½ in / 64 mm',
    '2.6': '2¾ in / 70 mm',
    '2.8': '3 in / 76 mm',
    '2.10': '3¼ in / 83 mm'
  };

  const ROUTES = Object.assign(
    {
      cartAdd: '/cart/add.js',
      cartChange: '/cart/change.js',
      cartUpdate: '/cart/update.js',
      cartClear: '/cart/clear.js',
      cartUrl: '/cart',
      suggestUrl: '/search/suggest.json',
      checkoutUrl: '/checkout'
    },
    window.FemmiNariRoutes || {}
  );
  const JSON_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json' };

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function formatINR(paise) {
    const rupees = Math.round(Number(paise || 0) / 100);
    return '₹' + rupees.toLocaleString('en-IN');
  }

  function toast(msg) {
    const el = $('#ts');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(el._tid);
    el._tid = setTimeout(() => el.classList.remove('on'), 2200);
  }

  /* ---------- Wishlist (localStorage) ---------- */
  const WISH_KEY = 'fn_wishlist_handles';
  /* Gift notes used to be kept here forever and leaked into later orders; the cart note is now the only store. */
  const LEGACY_GIFT_KEY = 'fn_gift_note';

  function getWishlist() {
    try {
      const raw = JSON.parse(localStorage.getItem(WISH_KEY) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch (_) {
      return [];
    }
  }

  function saveWishlist(list) {
    try {
      localStorage.setItem(WISH_KEY, JSON.stringify(list));
    } catch (_) {}
    syncWishlistUI();
  }

  function syncWishlistUI() {
    const list = getWishlist();
    $$('.wc').forEach(badge => {
      badge.textContent = list.length;
      badge.classList.toggle('has-items', list.length > 0);
    });
    $$('[data-fn-wish]').forEach(btn => {
      const handle = btn.dataset.handle;
      const on = list.includes(handle);
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (btn.classList.contains('sv-ic') || btn.classList.contains('pd-wish')) {
        btn.setAttribute('aria-label', on ? 'Remove from wishlist' : 'Save to wishlist');
      }
    });
  }

  function toggleWishlist(handle) {
    if (!handle) return;
    const list = getWishlist();
    const idx = list.indexOf(handle);
    if (idx >= 0) {
      list.splice(idx, 1);
      toast('Removed from wishlist');
    } else {
      list.push(handle);
      toast('Saved to wishlist');
    }
    saveWishlist(list);
    if ($('#fn-wishlist-grid')) {
      renderWishlistPage();
    }
  }

  async function renderWishlistPage() {
    const grid = $('#fn-wishlist-grid');
    if (!grid) return;
    const handles = getWishlist();
    if (!handles.length) {
      grid.innerHTML = '<p style="grid-column:1/-1;color:var(--mu)">Nothing saved yet. Tap the heart icon on any piece you love.</p>';
      return;
    }
    const items = await Promise.all(
      handles.map(h =>
        fetch('/products/' + encodeURIComponent(h) + '.js')
          .then(r => (r.ok ? r.json() : null))
          .catch(() => null)
      )
    );
    const valid = items.filter(Boolean);
    if (!valid.length) {
      grid.innerHTML = '<p style="grid-column:1/-1;color:var(--mu)">Nothing saved yet. Tap the heart icon on any piece you love.</p>';
      return;
    }
    grid.innerHTML = valid
      .map(p => {
        const img = p.featured_image || (p.images && p.images[0]) || '';
        const img2 = (p.images && p.images[1]) || '';
        const cmp = p.compare_at_price && p.compare_at_price > p.price ? p.compare_at_price : 0;
        const pct = cmp ? Math.round(((cmp - p.price) / cmp) * 100) : 0;
        const cardData = JSON.stringify({
          id: p.id,
          handle: p.handle,
          title: p.title,
          type: p.type,
          url: p.url,
          price: p.price,
          priceFormatted: formatINR(p.price),
          image: img,
          isLimited: (p.tags || []).includes('limited-edition'),
          variants: (p.variants || []).map(v => ({
            id: v.id,
            title: v.title,
            option1: v.option1,
            available: v.available,
            priceFormatted: formatINR(v.price)
          }))
        }).replace(/</g, '\\u003c');

        return `
          <article class="card fn-pcard" data-product-handle="${p.handle}">
            <div class="card-media">
              <a href="${p.url}">
                <div class="ph r34">
                  ${img ? `<img src="${img}" alt="${p.title.replace(/"/g, '&quot;')}" loading="lazy" decoding="async">` : ''}
                  ${img2 ? `<img class="h2" src="${img2}" alt="" loading="lazy" decoding="async">` : ''}
                </div>
              </a>
              <button class="sv-ic on" type="button" data-fn-wish data-handle="${p.handle}" aria-label="Remove from wishlist" aria-pressed="true">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21.2l7.8-7.7 1-1.1a5.5 5.5 0 0 0 0-7.8z"/></svg>
              </button>
            </div>
            <a href="${p.url}"><h3>${p.title}</h3></a>
            <div class="card-pr">
              <span>${formatINR(p.price)}</span>
              ${cmp ? `<del>${formatINR(cmp)}</del><span class="card-off">${pct}% OFF</span>` : ''}
            </div>
            ${p.available
              ? `<button class="add" type="button" data-fn-qsz data-handle="${p.handle}">Choose size</button>`
              : `<button class="add" type="button" disabled>Out of stock</button>`}
            <script type="application/json" data-fn-card-json>${cardData}</script>
          </article>`;
      })
      .join('');
    syncWishlistUI();
  }

  /* ---------- Drawers & Modals ---------- */
  function closeAll() {
    $$('.dr').forEach(d => d.classList.remove('open'));
    $('#ov')?.classList.remove('on');
    $('#md')?.classList.remove('on');
    $('#hres')?.classList.remove('on');
    const hd = $('#hd');
    if (hd) {
      hd.classList.add('cl');
      setTimeout(() => hd.classList.remove('cl'), 450);
    }
  }

  function openDrawer(sel) {
    closeAll();
    const dr = $(sel);
    if (!dr) return;
    dr.classList.add('open');
    $('#ov')?.classList.add('on');
    if (sel === '#fn-search-drawer') {
      setTimeout(() => $('#fn-drawer-q')?.focus(), 250);
    }
  }

  function openModal(html) {
    closeAll();
    const md = $('#md');
    if (!md) return;
    md.innerHTML = `<div class="mb" role="dialog" aria-modal="true">${html}<button class="add fill" type="button" data-fn-close>Close</button></div>`;
    md.classList.add('on');
  }

  function openSizeGuide() {
    const rows = [
      ['2.2', '2¼ in', '57 mm'],
      ['2.4', '2½ in', '64 mm'],
      ['2.6', '2¾ in', '70 mm'],
      ['2.8', '3 in', '76 mm'],
      ['2.10', '3¼ in', '83 mm']
    ];
    openModal(
      `<h3>Size chart</h3>
      <table>
        <thead><tr><th>Size</th><th>Inches</th><th>Millimetres</th></tr></thead>
        <tbody>${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</tbody>
      </table>
      <p style="font-size:14px;color:var(--mu);margin:0 0 18px">Measure the widest part of your hand with your thumb tucked in and choose the closest inner diameter.</p>`
    );
  }

  function openQuickSize(cardEl) {
    const script = $('[data-fn-card-json]', cardEl);
    if (!script) return;
    let data;
    try {
      data = JSON.parse(script.textContent);
    } catch (_) {
      return;
    }
    const btns = (data.variants || [])
      .map(v => {
        const label = v.option1 || v.title;
        const mm = SZ_INFO[label] ? SZ_INFO[label].split(' / ')[1] : '';
        return `<button class="qsz-btn" type="button" data-fn-qsz-add data-variant-id="${v.id}" ${v.available ? '' : 'disabled'}>
          ${label}${mm ? `<small>${mm}</small>` : ''}
        </button>`;
      })
      .join('');

    openModal(`
      <div class="qsz-hd">
        ${data.image ? `<img src="${data.image}" alt="${data.title.replace(/"/g, '&quot;')}">` : ''}
        <div>
          <div class="eye" style="margin-bottom:4px">${data.type || 'FemmiNari'}</div>
          <h3 style="margin:0;font-size:24px">${data.title}</h3>
          <p style="margin:4px 0 0;color:var(--mu)">${data.priceFormatted}</p>
        </div>
      </div>
      <p style="margin:0 0 8px;font-size:13px;letter-spacing:.08em;text-transform:uppercase;font-weight:500">Select bangle size to add</p>
      <div class="qsz-grid">${btns}</div>
      <a class="lnk" href="${data.url}" style="display:inline-block;margin-bottom:16px">View full product details →</a>
    `);
  }

  /* ---------- Cart Operations (Shopify AJAX + Section Rendering) ---------- */
  function syncCartBadges(count) {
    $$('.cc').forEach(b => {
      b.textContent = count;
      b.classList.toggle('has-items', count > 0);
    });
  }

  async function refreshCartDrawer(openAfter) {
    try {
      await flushCartNote();
      const res = await fetch('/?section_id=cart-drawer');
      if (!res.ok) return;
      const html = await res.text();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const fresh = $('#fn-cart-drawer', doc);
      const current = $('#fn-cart-drawer');
      if (fresh && current) {
        current.innerHTML = fresh.innerHTML;
        const countEl = $('[data-fn-cart-count]', current);
        if (countEl) {
          syncCartBadges(Number(countEl.dataset.fnCartCount || 0));
        }
      }
      if (openAfter) {
        openDrawer('#fn-cart-drawer');
      }
    } catch (err) {
      console.error('Cart refresh failed', err);
    }
  }

  async function addToCart(variantId, quantity, properties, { openDrawer: openAfter = true } = {}) {
    const payload = {
      items: [
        {
          id: Number(variantId),
          quantity: Number(quantity || 1),
          properties: properties || {}
        }
      ]
    };
    let res;
    let data = {};
    try {
      res = await fetch(ROUTES.cartAdd, {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify(payload)
      });
      data = await res.json().catch(() => ({}));
    } catch (_) {
      toast('Could not add to bag. Please check your connection.');
      return false;
    }
    if (!res.ok) {
      const msg = data.description || data.message || 'Could not add to bag';
      toast(msg);
      if (/sold out|out of stock|unavailable|no longer available/i.test(msg)) {
        markPdpVariantOutOfStock(variantId);
      }
      return false;
    }
    if (openAfter) await refreshCartDrawer(true);
    return true;
  }

  function markPdpVariantOutOfStock(variantId) {
    const pdp = $('[data-fn-pdp]');
    if (!pdp) return;
    const activeBtn = $(`[data-fn-size-btn][data-variant-id="${variantId}"]`, pdp);
    if (activeBtn) {
      activeBtn.dataset.available = 'false';
      activeBtn.disabled = true;
    }
    $$('[data-fn-pdp-add]', pdp).forEach(btn => {
      btn.disabled = true;
      btn.textContent = 'Out of stock';
    });
    const buyBtn = $('[data-fn-buy-now]', pdp);
    if (buyBtn) buyBtn.disabled = true;
    const stat = $('.pd-stat', pdp);
    if (stat) {
      const p = document.createElement('p');
      p.className = 'warn';
      p.textContent = 'Out of stock';
      stat.replaceWith(p);
    }
  }

  async function changeCartLine(line, quantity) {
    const res = await fetch(ROUTES.cartChange, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ line: Number(line), quantity: Number(quantity) })
    });
    const data = await res.json();
    if (!res.ok) {
      toast(data.description || data.message || 'Maximum available quantity reached');
    } else {
      syncCartBadges(data.item_count || 0);
    }
    await refreshCartDrawer(false);
  }

  /* ---------- Gift note (Shopify cart note is the single source of truth) ---------- */
  let noteTimer = null;
  let pendingNote = '';
  let noteSave = null;

  function setCartNote(val) {
    clearTimeout(noteTimer);
    noteTimer = null;
    const req = fetch(ROUTES.cartUpdate, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ note: val || '' }),
      keepalive: true
    })
      .then(res => res.ok)
      .catch(() => false);
    noteSave = req;
    req.then(() => {
      if (noteSave === req) noteSave = null;
    });
    return req;
  }

  function queueCartNote(val) {
    pendingNote = val;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => setCartNote(pendingNote), 350);
  }

  function flushCartNote() {
    if (noteTimer) return setCartNote(pendingNote);
    return noteSave || Promise.resolve(true);
  }

  /* ---------- Buy it now (checks out only this piece and keeps the rest of the bag) ---------- */
  const BAG_KEY = 'fn_bag_before_buy_now';
  const BAG_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

  async function getCart() {
    const res = await fetch(ROUTES.cartUrl + '.js', { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error('Cart unavailable');
    return res.json();
  }

  function readBagSnapshot() {
    try {
      const snap = JSON.parse(localStorage.getItem(BAG_KEY) || 'null');
      return snap && Array.isArray(snap.items) ? snap : null;
    } catch (_) {
      return null;
    }
  }

  function clearBagSnapshot() {
    try {
      localStorage.removeItem(BAG_KEY);
    } catch (_) {}
  }

  /* After a completed or abandoned Buy it now, put back what was in the bag (minus the piece bought).
     If Buy it now failed before checkout, put back the whole original bag and its note. */
  async function restoreBagIfNeeded({ original = false } = {}) {
    const snap = readBagSnapshot();
    if (!snap) return;
    clearBagSnapshot();
    const items = original && Array.isArray(snap.original) ? snap.original : snap.items;
    if (!items.length || Date.now() - Number(snap.savedAt || 0) > BAG_MAX_AGE_MS) return;
    try {
      const cart = await getCart();
      const res = await fetch(ROUTES.cartAdd, {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({ items })
      });
      if (!res.ok) {
        for (const item of items) {
          await fetch(ROUTES.cartAdd, {
            method: 'POST',
            headers: JSON_HEADERS,
            body: JSON.stringify({ items: [item] })
          }).catch(() => {});
        }
      }
      if (original || (snap.note && !cart.note)) await setCartNote(snap.note || '');
    } catch (_) {
      return;
    }
    if (document.body.classList.contains('template-cart')) {
      window.location.reload();
      return;
    }
    await refreshCartDrawer(false);
  }

  async function buyNow(variantId, giftNote) {
    let cart;
    try {
      cart = await getCart();
    } catch (_) {
      toast('Could not start checkout. Please try again.');
      return false;
    }

    if (cart.item_count > 0) {
      const original = [];
      const keep = [];
      let matched = false;
      for (const line of cart.items || []) {
        const item = { id: line.variant_id, quantity: line.quantity, properties: line.properties || {} };
        original.push(item);
        let qty = line.quantity;
        if (!matched && String(line.variant_id) === String(variantId)) {
          qty -= 1;
          matched = true;
        }
        if (qty > 0) keep.push(Object.assign({}, item, { quantity: qty }));
      }
      try {
        localStorage.setItem(
          BAG_KEY,
          JSON.stringify({ items: keep, original, note: cart.note || '', savedAt: Date.now() })
        );
      } catch (_) {
        toast('Could not save your bag. Use Add to bag instead.');
        return false;
      }
      const cleared = await fetch(ROUTES.cartClear, { method: 'POST', headers: JSON_HEADERS, body: '{}' })
        .then(res => res.ok)
        .catch(() => false);
      if (!cleared) {
        clearBagSnapshot();
        toast('Could not start checkout. Please try again.');
        return false;
      }
    }

    const added = await addToCart(variantId, 1, giftNote ? { 'Gift Note': giftNote } : {}, { openDrawer: false });
    if (!added) {
      await restoreBagIfNeeded({ original: true });
      return false;
    }
    await setCartNote(giftNote);
    window.location.href = ROUTES.checkoutUrl;
    return true;
  }

  /* ---------- Announcement Bar ---------- */
  function initAnnouncements() {
    $$('[data-fn-ann]').forEach(bar => {
      const trk = $('.bar-trk', bar);
      if (!trk || !trk.children.length) return;
      let idx = 0;
      let timer = null;
      const total = trk.children.length;

      const go = n => {
        idx = (n + total) % total;
        trk.style.transform = `translate3d(-${idx * 100}%, 0, 0)`;
      };

      const play = () => {
        clearInterval(timer);
        if (total <= 1 || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
        timer = setInterval(() => go(idx + 1), 4500);
      };

      bar.addEventListener('click', e => {
        if (e.target.closest('[data-fn-ann-prev]')) {
          go(idx - 1);
          play();
        } else if (e.target.closest('[data-fn-ann-next]')) {
          go(idx + 1);
          play();
        }
      });

      bar.addEventListener('mouseenter', () => clearInterval(timer));
      bar.addEventListener('mouseleave', play);
      play();
    });
  }

  /* ---------- Hero Card-Peek Infinite Carousel ---------- */
  function initHeroSliders() {
    $$('[data-fn-hero]').forEach(sec => {
      const trk = $('.trk', sec);
      if (!trk) return;
      const realSlides = Array.from(trk.children).filter(el => !el.hasAttribute('aria-hidden'));
      const count = realSlides.length;
      if (count <= 1) {
        if (trk.children[0]) trk.children[0].classList.add('is-active');
        return;
      }

      let si = 1;
      let timer = null;
      let locked = false;

      const dots = $$('.dt', sec);

      const syncUi = realIdx => {
        Array.from(trk.children).forEach((el, idx) => el.classList.toggle('is-active', idx === si));
        dots.forEach((d, i) => d.classList.toggle('on', i === realIdx));
      };

      const apply = instant => {
        const slide = trk.children[si];
        if (!slide) return;
        const x = slide.offsetLeft;
        if (instant) trk.style.transition = 'none';
        trk.style.transform = `translate3d(-${x}px, 0, 0)`;
        if (instant) {
          trk.offsetWidth;
          trk.style.transition = '';
        }
        const realIdx = ((si - 1) % count + count) % count;
        syncUi(realIdx);
      };

      const go = (n, instant) => {
        if (locked && !instant) return;
        const reduced = instant || matchMedia('(prefers-reduced-motion:reduce)').matches;
        si = Math.max(0, Math.min(count + 1, n));
        if (reduced) {
          if (si === 0) si = count;
          if (si === count + 1) si = 1;
          apply(true);
          return;
        }
        if (si === 0 || si === count + 1) locked = true;
        apply(false);
      };

      const play = () => {
        clearInterval(timer);
        if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
        timer = setInterval(() => go(si + 1, false), 5500);
      };

      apply(true);

      trk.addEventListener('transitionend', e => {
        if (e.target !== trk || e.propertyName !== 'transform') return;
        if (si === 0) {
          si = count;
          apply(true);
        } else if (si === count + 1) {
          si = 1;
          apply(true);
        }
        locked = false;
      });

      sec.addEventListener('click', e => {
        const prev = e.target.closest('[data-fn-hero-prev]');
        const next = e.target.closest('[data-fn-hero-next]');
        const dot = e.target.closest('[data-fn-hero-dot]');
        if (prev) {
          go(si - 1, false);
          play();
        } else if (next) {
          go(si + 1, false);
          play();
        } else if (dot) {
          go(Number(dot.dataset.fnHeroDot) + 1, false);
          play();
        }
      });

      let x0 = 0;
      sec.addEventListener('touchstart', e => {
        x0 = e.touches[0].clientX;
        clearInterval(timer);
      }, { passive: true });

      sec.addEventListener('touchend', e => {
        const d = e.changedTouches[0].clientX - x0;
        if (Math.abs(d) > 40) go(si + (d < 0 ? 1 : -1), false);
        play();
      });

      sec.addEventListener('mouseenter', () => clearInterval(timer));
      sec.addEventListener('mouseleave', play);
      window.addEventListener('resize', () => apply(true));
      play();
    });
  }

  /* ---------- Reviews Marquee ---------- */
  function initReviewsMarquee() {
    $$('[data-fn-rv-vp]').forEach(vp => {
      const trk = $('.rv-trk', vp);
      if (!trk) return;
      let tid = null;
      const pause = () => {
        clearTimeout(tid);
        trk.classList.add('is-paused');
      };
      const resume = ms => {
        clearTimeout(tid);
        tid = setTimeout(() => trk.classList.remove('is-paused'), ms);
      };
      vp.addEventListener('touchstart', pause, { passive: true });
      vp.addEventListener('touchend', () => resume(1400), { passive: true });
      vp._rvNudge = dir => {
        pause();
        vp.scrollBy({ left: dir * Math.max(280, vp.clientWidth * 0.65), behavior: 'smooth' });
        resume(1600);
      };
    });
  }

  /* ---------- Predictive Search ---------- */
  let searchCtrl = null;
  async function runSearch(query, targetEl) {
    if (!targetEl) return;
    const q = (query || '').trim();
    if (!q) {
      const chips = targetEl.dataset.popularHtml || '';
      targetEl.innerHTML = chips;
      return;
    }
    if (searchCtrl) searchCtrl.abort();
    searchCtrl = new AbortController();
    try {
      const url = `${ROUTES.suggestUrl}?q=${encodeURIComponent(q)}&resources[type]=product&resources[limit]=6`;
      const res = await fetch(url, { signal: searchCtrl.signal });
      const json = await res.json();
      const products = (json.resources && json.resources.results && json.resources.results.products) || [];
      if (!products.length) {
        targetEl.innerHTML = '<p style="margin:8px 0;color:var(--mu)">No pieces found. Try “bangle”, “kada” or “ivory”.</p>';
        return;
      }
      targetEl.innerHTML = products
        .map(p => {
          const priceStr = p.price ? '₹' + Math.round(Number(p.price)).toLocaleString('en-IN') : '';
          return `<a class="ci" href="${p.url}">
            ${p.image ? `<img src="${p.image}" alt="" loading="lazy">` : ''}
            <div>
              <b style="font-weight:500">${p.title}</b>
              <small>${p.type || 'FemmiNari'}${priceStr ? ' · ' + priceStr : ''}</small>
            </div>
          </a>`;
        })
        .join('');
    } catch (err) {
      if (err.name !== 'AbortError') {
        targetEl.innerHTML = '';
      }
    }
  }

  /* ---------- PDP Controls ---------- */
  function initProductPage() {
    const pdp = $('[data-fn-pdp]');
    if (!pdp) return;
    document.body.classList.add('has-pdp-sticky');

    const form = $('[data-fn-product-form]', pdp);
    const idInput = $('input[name="id"]', form);
    const galTrk = $('#pd-gal-trk', pdp);
    const galCnt = $('#pd-gal-cnt', pdp);
    const slides = $$('.pd-slide', pdp);
    const thumbs = $$('[data-fn-thumb]', pdp);
    const zoomModal = $('#fn-zoom-modal', pdp);
    const zoomCanvas = $('#fn-zoom-canvas', pdp);
    const zoomImg = $('#fn-zoom-img', pdp);
    const zoomCnt = $('#fn-zoom-cnt', pdp);
    const zoomToggleBtn = $('[data-fn-zoom-toggle]', pdp);
    const szVal = $('#sz-val', pdp);
    const stSz = $('#st-sz', pdp);
    const addBtns = $$('[data-fn-pdp-add]', pdp);
    const buyBtn = $('[data-fn-buy-now]', pdp);
    const giftCb = $('#gift-cb', pdp);
    const giftWrap = $('#pd-gift', pdp);
    const giftMsg = $('#gift-msg', pdp);
    let currentSlideIdx = 0;

    function syncGalleryUI(idx) {
      if (!slides.length) return;
      currentSlideIdx = Math.max(0, Math.min(slides.length - 1, idx));
      thumbs.forEach((t, i) => t.classList.toggle('on', i === currentSlideIdx));
      if (galCnt) galCnt.textContent = `${currentSlideIdx + 1} / ${slides.length}`;
      if (zoomModal && !zoomModal.hidden && zoomImg) {
        const slide = slides[currentSlideIdx];
        const zSrc = slide?.dataset.zoomSrc || $('img', slide)?.src || '';
        if (zSrc) zoomImg.src = zSrc;
        if (zoomCnt) zoomCnt.textContent = `${currentSlideIdx + 1} / ${slides.length}`;
        setZoomed(false);
      }
    }

    function goToSlide(idx) {
      if (!galTrk || !slides.length) return;
      const wrapped = ((idx % slides.length) + slides.length) % slides.length;
      const target = slides[wrapped];
      galTrk.scrollTo({ left: target.offsetLeft, behavior: 'smooth' });
      syncGalleryUI(wrapped);
    }

    function setZoomed(active) {
      if (!zoomCanvas || !zoomImg) return;
      zoomCanvas.classList.toggle('is-zoomed', active);
      zoomToggleBtn?.classList.toggle('is-active', active);
      if (!active) zoomImg.style.transformOrigin = 'center center';
    }

    function openZoom(idx) {
      if (!zoomModal || !slides.length) return;
      if (typeof idx === 'number') goToSlide(idx);
      const slide = slides[currentSlideIdx];
      const zSrc = slide?.dataset.zoomSrc || $('img', slide)?.src || '';
      if (zoomImg && zSrc) zoomImg.src = zSrc;
      if (zoomCnt) zoomCnt.textContent = `${currentSlideIdx + 1} / ${slides.length}`;
      setZoomed(false);
      zoomModal.hidden = false;
      document.body.style.overflow = 'hidden';
    }

    function closeZoom() {
      if (!zoomModal || zoomModal.hidden) return;
      zoomModal.hidden = true;
      setZoomed(false);
      document.body.style.overflow = '';
    }

    if (galTrk && slides.length > 1) {
      let scrollRaf = 0;
      galTrk.addEventListener('scroll', () => {
        if (scrollRaf) return;
        scrollRaf = requestAnimationFrame(() => {
          scrollRaf = 0;
          const w = galTrk.clientWidth || 1;
          const idx = Math.round(galTrk.scrollLeft / w);
          if (idx !== currentSlideIdx) syncGalleryUI(idx);
        });
      }, { passive: true });
    }

    if (zoomCanvas && zoomImg) {
      zoomCanvas.addEventListener('mousemove', e => {
        if (!zoomCanvas.classList.contains('is-zoomed')) return;
        const rect = zoomCanvas.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * 100;
        const y = ((e.clientY - rect.top) / rect.height) * 100;
        zoomImg.style.transformOrigin = `${Math.max(0, Math.min(100, x))}% ${Math.max(0, Math.min(100, y))}%`;
      });
      zoomImg.addEventListener('click', e => {
        e.stopPropagation();
        setZoomed(!zoomCanvas.classList.contains('is-zoomed'));
      });
    }

    document.addEventListener('keydown', e => {
      if (!zoomModal || zoomModal.hidden) return;
      if (e.key === 'Escape') closeZoom();
      else if (e.key === 'ArrowLeft') goToSlide(currentSlideIdx - 1);
      else if (e.key === 'ArrowRight') goToSlide(currentSlideIdx + 1);
    });

    /* Every product starts without a gift note; nothing is sent to the cart until the piece is added. */
    function syncGiftUI() {
      if (!giftCb || !giftMsg) return;
      giftMsg.disabled = !giftCb.checked;
      giftWrap?.classList.toggle('open', giftCb.checked);
    }
    syncGiftUI();

    function readGiftNote() {
      if (!giftCb || !giftCb.checked || !giftMsg) return '';
      return giftMsg.value.trim();
    }

    if (giftCb && giftWrap) {
      giftCb.addEventListener('change', () => {
        giftWrap.classList.toggle('open', giftCb.checked);
        if (!giftCb.checked && giftMsg) {
          giftMsg.disabled = true;
        } else if (giftMsg) {
          giftMsg.disabled = false;
          giftMsg.focus();
        }
      });
    }

    pdp.addEventListener('click', e => {
      const galNav = e.target.closest('[data-fn-gal-nav]');
      if (galNav) {
        e.preventDefault();
        goToSlide(currentSlideIdx + (galNav.dataset.fnGalNav === 'next' ? 1 : -1));
        return;
      }

      const zoomNav = e.target.closest('[data-fn-zoom-nav]');
      if (zoomNav) {
        e.preventDefault();
        goToSlide(currentSlideIdx + (zoomNav.dataset.fnZoomNav === 'next' ? 1 : -1));
        return;
      }

      if (e.target.closest('[data-fn-zoom-toggle]')) {
        e.preventDefault();
        setZoomed(!zoomCanvas?.classList.contains('is-zoomed'));
        return;
      }

      if (e.target.closest('[data-fn-zoom-close]') || (e.target === zoomModal || e.target.id === 'fn-zoom-stage')) {
        e.preventDefault();
        closeZoom();
        return;
      }

      const zoomTrigger = e.target.closest('[data-fn-zoom-open]');
      if (zoomTrigger) {
        e.preventDefault();
        const slideIdx = zoomTrigger.dataset.index !== undefined ? Number(zoomTrigger.dataset.index) : currentSlideIdx;
        openZoom(slideIdx);
        return;
      }

      const thumb = e.target.closest('[data-fn-thumb]');
      if (thumb) {
        const idx = Number(thumb.dataset.index || 0);
        goToSlide(idx);
        return;
      }

      const szBtn = e.target.closest('[data-fn-size-btn]');
      if (szBtn) {
        const varId = szBtn.dataset.variantId;
        const sizeName = szBtn.dataset.size;
        const avail = szBtn.dataset.available === 'true';
        const priceFmt = szBtn.dataset.price;

        $$('[data-fn-size-btn]', pdp).forEach(b => b.classList.toggle('on', b === szBtn));
        if (idInput && varId) idInput.value = varId;
        if (szVal) szVal.textContent = `${sizeName}${SZ_INFO[sizeName] ? ' (' + SZ_INFO[sizeName] + ')' : ''}`;
        if (stSz) stSz.textContent = sizeName;

        addBtns.forEach(btn => {
          btn.disabled = !avail;
          if (btn.dataset.fnPdpAdd === 'main') {
            btn.textContent = avail ? `Add to bag — ${priceFmt}` : 'Out of stock';
          } else {
            btn.textContent = avail ? 'Add to bag' : 'Out of stock';
          }
        });
        if (buyBtn) buyBtn.disabled = !avail;

        if (varId && history.replaceState) {
          const url = new URL(window.location.href);
          url.searchParams.set('variant', varId);
          history.replaceState(null, '', url.toString());
        }
      }
    });

    if (form) {
      form.addEventListener('submit', async e => {
        e.preventDefault();
        if (!idInput || !idInput.value) return;
        const note = readGiftNote();
        if (note) await setCartNote(note);
        await addToCart(idInput.value, 1, note ? { 'Gift Note': note } : {});
      });
    }

    function syncBuyBtnAvailability() {
      if (!buyBtn || !idInput) return;
      const sizeBtn = $(`[data-fn-size-btn][data-variant-id="${idInput.value}"]`, pdp);
      buyBtn.disabled = sizeBtn ? sizeBtn.dataset.available !== 'true' : false;
    }

    if (buyBtn && form) {
      buyBtn.addEventListener('click', async () => {
        if (!idInput || !idInput.value || buyBtn.disabled) return;
        buyBtn.disabled = true;
        buyBtn.setAttribute('aria-busy', 'true');
        const ok = await buyNow(idInput.value, readGiftNote());
        buyBtn.removeAttribute('aria-busy');
        if (!ok) syncBuyBtnAvailability();
      });

      window.addEventListener('pageshow', e => {
        if (!e.persisted) return;
        buyBtn.removeAttribute('aria-busy');
        syncBuyBtnAvailability();
      });
    }

    const stickyAdd = $('[data-fn-pdp-add="sticky"]', pdp);
    if (stickyAdd && form) {
      stickyAdd.addEventListener('click', () => {
        form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      });
    }
  }

  /* ---------- Collection Price & Sort Controls ---------- */
  function initCollectionFilters() {
    const grid = $('#gr');
    const fp = $('#fp');
    const fo = $('#fo');
    const ct = $('#ct');
    if (!grid || (!fp && !fo)) return;

    const cards = Array.from(grid.children).filter(el => el.classList.contains('card'));
    cards.forEach((c, idx) => {
      c.dataset.origIdx = String(idx);
    });

    function applyFilterSort() {
      const pv = fp ? fp.value : '';
      const ov = fo ? fo.value : '';
      let visible = 0;

      const sorted = [...cards].sort((a, b) => {
        const pa = Number(a.dataset.price || 0);
        const pb = Number(b.dataset.price || 0);
        const ta = (a.dataset.title || '').toLowerCase();
        const tb = (b.dataset.title || '').toLowerCase();
        if (ov === 'a') return pa - pb;
        if (ov === 'd') return pb - pa;
        if (ov === 'n') return ta.localeCompare(tb);
        return Number(a.dataset.origIdx) - Number(b.dataset.origIdx);
      });

      sorted.forEach(c => {
        const rupees = Number(c.dataset.price || 0) / 100;
        let show = true;
        if (pv === '1') show = rupees < 2500;
        else if (pv === '2') show = rupees >= 2500 && rupees <= 3500;
        else if (pv === '3') show = rupees > 3500;
        c.style.display = show ? '' : 'none';
        if (show) visible++;
        grid.appendChild(c);
      });

      let emptyBox = $('.col-empty', grid);
      if (visible === 0) {
        if (!emptyBox) {
          emptyBox = document.createElement('div');
          emptyBox.className = 'col-empty';
          emptyBox.innerHTML = '<p style="margin:0 0 14px">No pieces match these filters.</p><button class="pill-btn" type="button" data-fn-clrfl>Reset filters</button>';
          grid.appendChild(emptyBox);
        }
        emptyBox.style.display = '';
      } else if (emptyBox) {
        emptyBox.style.display = 'none';
      }

      if (ct) {
        ct.textContent = visible + (visible === 1 ? ' piece' : ' pieces');
      }
    }

    fp?.addEventListener('change', applyFilterSort);
    fo?.addEventListener('change', applyFilterSort);

    document.addEventListener('click', e => {
      if (e.target.closest('[data-fn-clrfl]')) {
        if (fp) fp.value = '';
        if (fo) fo.value = '';
        applyFilterSort();
      }
    });
  }

  /* ---------- Pincode Delivery Estimator ---------- */
  const PIN_KEY = 'fn_last_pincode';

  function parseCsvList(val) {
    return String(val || '')
      .split(/[\s,;]+/)
      .map(s => s.trim())
      .filter(Boolean);
  }

  function addBusinessDays(startDate, days, holidaySet) {
    const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
    let left = Math.max(0, Number(days) || 0);
    while (left > 0) {
      d.setDate(d.getDate() + 1);
      const dow = d.getDay();
      if (dow === 0 || dow === 6) continue;
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      if (holidaySet.has(`${y}-${m}-${day}`)) continue;
      left--;
    }
    return d;
  }

  function formatEtaDate(d) {
    return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  }

  function evaluatePincode(pinRaw, saveChoice) {
    const pinMsg = $('#pin-msg');
    if (!pinMsg) return;
    const pin = String(pinRaw || '').trim();
    pinMsg.classList.remove('is-error');

    if (!/^[1-9]\d{5}$/.test(pin)) {
      pinMsg.classList.add('is-error');
      pinMsg.textContent = 'Please enter a valid 6-digit Indian pincode.';
      return;
    }

    let cfg = {
      dispatchDays: 2,
      metroMin: 2,
      metroMax: 4,
      restMin: 4,
      restMax: 6,
      metroPrefixes: '110,121,122,201,400,401,411,500,560,600,700,302,380',
      sameDayPrefixes: '110,1220,1210,2010,2013',
      blockedPincodes: '',
      holidays: '',
      sameDayNote: 'Same-day delivery available in Delhi NCR for an additional charge based on location.',
      contactUrl: '/pages/contact'
    };
    const cfgEl = $('#fn-pin-config');
    if (cfgEl) {
      try {
        cfg = Object.assign(cfg, JSON.parse(cfgEl.textContent));
      } catch (_) {}
    }

    const blocked = parseCsvList(cfg.blockedPincodes);
    if (blocked.some(rule => pin === rule || pin.startsWith(rule))) {
      pinMsg.classList.add('is-error');
      pinMsg.innerHTML = '';
      pinMsg.appendChild(document.createTextNode(`Delivery is currently unavailable for PIN ${pin}. `));
      const link = document.createElement('a');
      link.className = 'pd-policy-link';
      link.href = cfg.contactUrl || '/pages/contact';
      link.textContent = 'Contact customer care';
      pinMsg.appendChild(link);
      return;
    }

    const holidaySet = new Set(parseCsvList(cfg.holidays));
    const dispatchDate = addBusinessDays(new Date(), cfg.dispatchDays, holidaySet);
    const metroList = parseCsvList(cfg.metroPrefixes);
    const sameDayList = parseCsvList(cfg.sameDayPrefixes);

    const isMetro = metroList.some(p => pin.startsWith(p));
    const isSameDay = sameDayList.some(p => pin.startsWith(p));

    const minTransit = isMetro ? cfg.metroMin : cfg.restMin;
    const maxTransit = Math.max(minTransit, isMetro ? cfg.metroMax : cfg.restMax);
    const etaStart = addBusinessDays(dispatchDate, minTransit, holidaySet);
    const etaEnd = addBusinessDays(dispatchDate, maxTransit, holidaySet);

    const etaText =
      etaStart.getTime() === etaEnd.getTime()
        ? formatEtaDate(etaStart)
        : `${formatEtaDate(etaStart)} – ${formatEtaDate(etaEnd)}`;

    pinMsg.innerHTML = '';
    pinMsg.appendChild(
      document.createTextNode(`✓ Free standard delivery to ${pin} · Estimated delivery: ${etaText} (Prepaid only).`)
    );

    if (isSameDay && cfg.sameDayNote) {
      const sub = document.createElement('span');
      sub.className = 'pd-deliv-sub';
      sub.appendChild(document.createTextNode(`${cfg.sameDayNote} `));
      const a = document.createElement('a');
      a.href = cfg.contactUrl || '/pages/contact';
      a.textContent = 'Confirm with customer care';
      sub.appendChild(a);
      pinMsg.appendChild(sub);
    }

    if (saveChoice) {
      try {
        localStorage.setItem(PIN_KEY, pin);
      } catch (_) {}
    }
  }

  /* ---------- Global Event Delegation ---------- */
  document.addEventListener('click', async e => {
    const wishBtn = e.target.closest('[data-fn-wish]');
    if (wishBtn) {
      e.preventDefault();
      toggleWishlist(wishBtn.dataset.handle);
      return;
    }

    const qszBtn = e.target.closest('[data-fn-qsz]');
    if (qszBtn) {
      e.preventDefault();
      const cardEl = qszBtn.closest('.card');
      if (cardEl) openQuickSize(cardEl);
      return;
    }

    const qszAdd = e.target.closest('[data-fn-qsz-add]');
    if (qszAdd) {
      e.preventDefault();
      const varId = qszAdd.dataset.variantId;
      qszAdd.disabled = true;
      closeAll();
      await addToCart(varId, 1, {});
      return;
    }

    if (e.target.closest('[data-fn-close]')) {
      e.preventDefault();
      closeAll();
      return;
    }

    if (e.target.closest('[data-fn-open-cart]')) {
      e.preventDefault();
      openDrawer('#fn-cart-drawer');
      return;
    }

    if (e.target.closest('[data-fn-open-search]')) {
      e.preventDefault();
      openDrawer('#fn-search-drawer');
      return;
    }

    if (e.target.closest('[data-fn-open-menu]')) {
      e.preventDefault();
      openDrawer('#fn-menu-drawer');
      return;
    }

    if (e.target.closest('[data-fn-size-guide]')) {
      e.preventDefault();
      openSizeGuide();
      return;
    }

    const drawerCheckout = e.target.closest('#fn-cart-drawer a[href="/checkout"]');
    if (drawerCheckout && (noteTimer || noteSave)) {
      e.preventDefault();
      await flushCartNote();
      window.location.href = drawerCheckout.href;
      return;
    }

    const scrollBtn = e.target.closest('[data-fn-scroll-target]');
    if (scrollBtn) {
      e.preventDefault();
      const target = document.getElementById(scrollBtn.dataset.fnScrollTarget);
      if (!target) return;
      const dir = scrollBtn.dataset.fnScrollDir === 'prev' ? -1 : 1;
      if (target._rvNudge) {
        target._rvNudge(dir);
      } else {
        target.scrollBy({ left: dir * Math.max(280, target.clientWidth * 0.78), behavior: 'smooth' });
      }
      return;
    }

    const cartQtyBtn = e.target.closest('[data-fn-cart-qty]');
    if (cartQtyBtn) {
      e.preventDefault();
      const line = cartQtyBtn.dataset.line;
      const qty = cartQtyBtn.dataset.fnCartQty;
      cartQtyBtn.disabled = true;
      await changeCartLine(line, qty);
      return;
    }

    const upsellBtn = e.target.closest('[data-fn-upsell-add]');
    if (upsellBtn) {
      e.preventDefault();
      upsellBtn.disabled = true;
      await addToCart(upsellBtn.dataset.fnUpsellAdd, 1, {});
      return;
    }

    if (e.target.closest('[data-fn-pin-check]')) {
      e.preventDefault();
      evaluatePincode($('#pin-in')?.value, true);
      return;
    }

    const faqTab = e.target.closest('[data-fn-faq-cat]');
    if (faqTab) {
      e.preventDefault();
      const wrap = faqTab.closest('[data-fn-faq]');
      if (!wrap) return;
      const cat = faqTab.dataset.fnFaqCat || 'all';
      $$('[data-fn-faq-cat]', wrap).forEach(btn => {
        const active = btn === faqTab;
        btn.classList.toggle('on', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      let firstShown = null;
      $$('.fn-faq-item', wrap).forEach(item => {
        const show = cat === 'all' || item.dataset.faqCat === cat;
        item.hidden = !show;
        if (show && !firstShown) firstShown = item;
      });
      if (firstShown && !$$('.fn-faq-item[open]:not([hidden])', wrap).length) {
        firstShown.open = true;
      }
      return;
    }

    if (!e.target.closest('.sb2')) {
      $('#hres')?.classList.remove('on');
    }
  });

  /* Shiprocket Fastrr buttons read the cart as soon as they are clicked (inline onclick).
     Capture the click first and save a gift note still being typed in the bag drawer. */
  document.addEventListener(
    'click',
    async e => {
      const srBtn = e.target.closest('.sr-headless-checkout');
      if (!srBtn || srBtn.dataset.fnNoteSaved === '1' || !(noteTimer || noteSave)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      await flushCartNote();
      srBtn.dataset.fnNoteSaved = '1';
      srBtn.click();
      delete srBtn.dataset.fnNoteSaved;
    },
    true
  );

  document.addEventListener('input', e => {
    if (e.target.id === 'hq') {
      const hres = $('#hres');
      if (hres) {
        hres.classList.add('on');
        runSearch(e.target.value, hres);
      }
    } else if (e.target.id === 'fn-drawer-q') {
      runSearch(e.target.value, $('#fn-drawer-sres'));
    } else if (e.target.id === 'cart-note') {
      queueCartNote(e.target.value);
    }
  });

  document.addEventListener('focusin', e => {
    if (e.target.id === 'hq') {
      const hres = $('#hres');
      if (hres) {
        hres.classList.add('on');
        if (!hres.innerHTML.trim()) {
          runSearch(e.target.value, hres);
        }
      }
    }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeAll();
    if (e.key === 'Enter' && e.target && e.target.id === 'pin-in') {
      e.preventDefault();
      evaluatePincode(e.target.value, true);
    }
  });

  window.addEventListener('scroll', () => {
    $('#hd')?.classList.toggle('scrolled', window.scrollY > 10);
  }, { passive: true });

  function initInboxLayering() {
    const sel = 'inbox-online-store-chat, #ShopifyChat, #shopify-chat, [id^="shopify-chat"]';
    const apply = () => {
      $$(sel).forEach(el => {
        const isOpen = el.getAttribute('is-open') === 'true' || el.hasAttribute('open');
        const targetZ = isOpen ? '55' : '18';
        if (window.getComputedStyle(el).position === 'static') {
          el.style.setProperty('position', 'relative', 'important');
        }
        if (el.style.getPropertyValue('z-index') !== targetZ) {
          el.style.setProperty('z-index', targetZ, 'important');
        }
        if (el.shadowRoot && !el.shadowRoot.getElementById('fn-inbox-z')) {
          const st = document.createElement('style');
          st.id = 'fn-inbox-z';
          st.textContent =
            ':host { z-index: 18 !important; }\n' +
            ':host([is-open="true"]) { z-index: 55 !important; }\n' +
            '.chat-app, #ShopifyChat, iframe { z-index: 18 !important; }';
          el.shadowRoot.appendChild(st);
        }
      });
    };

    apply();
    if (typeof MutationObserver !== 'undefined') {
      const obs = new MutationObserver(() => apply());
      obs.observe(document.body, { childList: true });
      window.addEventListener('load', () => {
        apply();
        setTimeout(apply, 800);
        setTimeout(apply, 2200);
      });
    }
  }

  window.addEventListener('pageshow', e => {
    if (e.persisted) restoreBagIfNeeded();
  });

  document.addEventListener('DOMContentLoaded', () => {
    try {
      localStorage.removeItem(LEGACY_GIFT_KEY);
    } catch (_) {}
    restoreBagIfNeeded();
    syncWishlistUI();
    initAnnouncements();
    initHeroSliders();
    initReviewsMarquee();
    initProductPage();
    initCollectionFilters();
    renderWishlistPage();
    initInboxLayering();
    try {
      const savedPin = localStorage.getItem(PIN_KEY);
      const pinIn = $('#pin-in');
      if (savedPin && pinIn) {
        pinIn.value = savedPin;
        evaluatePincode(savedPin, false);
      }
    } catch (_) {}
  });
})();
