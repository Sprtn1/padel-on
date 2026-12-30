// Shared page for the two supplier lists (Order Counter and Reem's Items List).
// Each list keeps its own catalog, browser storage and message; only the page code is common.
import {normalizeCatalog, catalogProducts, catalogCategories, makeCustomProduct, storeCatalogProduct, storeCatalogCategory,
  syncCatalogProducts, guessCategory, normalizeUnits, ORDER_UNITS, OTHER_CATEGORY} from './editable-order-catalog.js';
import {searchProducts} from './pos-search.js';

const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/** Opens WhatsApp with the text ready; staff pick the chat and press send themselves. */
export const whatsappShareUrl = message => 'https://wa.me/?text=' + encodeURIComponent(message);

/**
 * @param {object} c prefix ('order' or 'reem': data attributes, actions and element ids), catalog, storageKey,
 *   products, defaultDraft, quantity, selected, stats, message and the page's own wording.
 */
export function createOrderList(c) {
  const px = c.prefix, inputAttr = `data-${px}-input`, idAttr = `data-${px}-id`;
  const inputKey = px + 'Input', idKey = px + 'Id';
  let lastSavedSnapshot = null;
  const ui = {filter: 'all', search: '', owner: '', editing: false, form: null, draft: c.defaultDraft(), custom: [], hidden: []};
  const byId = id => globalThis.document?.getElementById(id) ?? null;

  function ensureOwner(owner) {
    const key = c.storageKey + encodeURIComponent(String(owner || 'admin'));
    if (ui.owner === key) return;
    ui.owner = key; lastSavedSnapshot = null; ui.filter = 'all'; ui.search = ''; ui.editing = false; ui.form = null;
    ui.draft = c.defaultDraft(); ui.custom = []; ui.hidden = [];
    try {
      lastSavedSnapshot = localStorage.getItem(key);
      const saved = JSON.parse(lastSavedSnapshot || 'null');
      if (saved && typeof saved === 'object') {
        ({custom: ui.custom, hidden: ui.hidden} = normalizeCatalog(saved, c.products));
        const all = [...ui.custom, ...c.products];
        if (saved.qty && typeof saved.qty === 'object' && !Array.isArray(saved.qty)) {
          for (const product of all) {
            const n = c.quantity(saved.qty[product.id]);
            if (n) ui.draft.qty[product.id] = n;
          }
        }
        ui.draft.units = normalizeUnits(saved.units, all);
        if (typeof saved.intro === 'string') ui.draft.intro = saved.intro.slice(0, 240);
        if (typeof saved.outro === 'string') ui.draft.outro = saved.outro.slice(0, 240);
      }
    } catch {}
  }
  function save() {
    try {
      const snapshot = JSON.stringify({...ui.draft, custom: ui.custom, hidden: ui.hidden});
      localStorage.setItem(ui.owner, snapshot);
      lastSavedSnapshot = snapshot;
    } catch {}
  }
  // Another signed-in browser tab may have changed this local ordering list.
  // Re-read it without resetting the current search or product filter.
  function refreshFromStorage(owner) {
    ensureOwner(owner);
    try {
      const snapshot = localStorage.getItem(ui.owner);
      if (snapshot === lastSavedSnapshot) return false;
      const {filter, search, editing, form} = ui;
      ui.owner = '';
      ensureOwner(owner);
      Object.assign(ui, {filter, search, editing, form});
      return true;
    } catch { return false; }
  }
  const active = () => catalogProducts(c.products, ui.custom, ui.hidden);
  const removed = () => catalogProducts(c.products, ui.custom, ui.hidden, true);
  const isSelected = p => c.quantity(ui.draft.qty[p.id]) > 0;
  // Every category staff can pick: the list's own, any added later, then "Other items".
  const categories = () => [...new Set([...catalogCategories(c.products),
    ...ui.custom.map(p => p.category).filter(x => x !== OTHER_CATEGORY), OTHER_CATEGORY])];
  const currentFilter = products => ui.filter === 'all' || ui.filter === 'selected' ||
    products.some(p => 'cat:' + p.category === ui.filter) ? ui.filter : 'all';

  function shown(products = active()) {
    // A search looks through the whole list, whichever category button is active.
    if (ui.search.trim()) {
      const found = new Set(searchProducts(products, ui.search).items);
      return products.filter(p => found.has(p));
    }
    const filter = currentFilter(products);
    return filter === 'all' ? products : products.filter(p => filter === 'selected' ? isSelected(p) : 'cat:' + p.category === filter);
  }
  function chipsHTML() {
    const products = active(), filter = ui.search.trim() ? '' : currentFilter(products);
    const chip = (value, label) => `<button type="button" class="order-filter ${filter === value ? 'active' : ''}" data-action="${px}-filter" data-filter="${escapeHTML(value)}" aria-pressed="${filter === value}">${label}</button>`;
    return chip('all', 'All') + chip('selected', `Selected (<span id="${px}-selected-count">${products.filter(isSelected).length}</span>)`) +
      catalogCategories(products).map(x => chip('cat:' + x, escapeHTML(x))).join('');
  }
  function rowHTML(p) {
    const n = c.quantity(ui.draft.qty[p.id]), id = escapeHTML(p.id), name = escapeHTML(p.name), unit = ui.draft.units?.[p.id] || '';
    const custom = ui.editing && ui.custom.some(x => x.id === p.id);
    return `<div class="order-item ${n ? 'selected' : ''}" data-${px}-row="${id}">
      <div class="order-product-info"><strong>${name}</strong>${custom ? `<select class="form-input order-move" ${inputAttr}="category" ${idAttr}="${id}" aria-label="Category of ${name}">${categories().map(x => `<option ${x === p.category ? 'selected' : ''}>${escapeHTML(x)}</option>`).join('')}</select>` : ''}</div>
      ${ui.editing ? `<button type="button" class="order-remove-btn" data-action="${px}-remove-item" data-id="${id}" aria-label="Remove ${name}" title="Remove ${name}">×</button>` : `<select class="form-input order-unit" ${inputAttr}="unit" ${idAttr}="${id}" aria-label="Pieces or cartons of ${name}"><option value="">Unit</option>${Object.entries(ORDER_UNITS).map(([key, [, many]]) => `<option value="${key}" ${unit === key ? 'selected' : ''}>${many}</option>`).join('')}</select>
      <div class="order-stepper">
        <button type="button" data-action="${px}-step" data-id="${id}" data-delta="-1" aria-label="Decrease ${name}">−</button>
        <input ${inputAttr}="quantity" ${idAttr}="${id}" type="number" min="0" max="9999" step="1" inputmode="numeric" aria-label="Quantity for ${name}" value="${n}"/>
        <button type="button" data-action="${px}-step" data-id="${id}" data-delta="1" aria-label="Increase ${name}">+</button>
      </div>`}
    </div>`;
  }
  function catalogHTML() {
    const matches = shown();
    if (!matches.length) return '<p class="order-empty">' + (ui.search.trim() ? 'No matching products. Try a different search.' : ui.filter === 'selected' ? 'Nothing selected yet.' : 'No products here.') + '</p>';
    let category = '';
    return matches.map(p => {
      const heading = p.category === category ? '' : `<h3 class="order-category">${escapeHTML(p.category)}</h3>`;
      category = p.category;
      return heading + rowHTML(p);
    }).join('');
  }
  function removedHTML() {
    if (!ui.editing) return '';
    const items = removed();
    return `<details class="order-removed" ${items.length ? 'open' : ''}><summary>Removed items (${items.length})</summary>
      <div class="order-removed-list">${items.length ? items.map(item => `<div class="order-removed-item">
        <span>${escapeHTML(item.name)}</span>
        <button type="button" class="btn btn-light btn-xs" data-action="${px}-restore-item" data-id="${escapeHTML(item.id)}">Restore</button>
      </div>`).join('') : '<p>No removed items.</p>'}</div></details>`;
  }
  const listHTML = () => `<div class="order-catalog">${catalogHTML()}</div>${removedHTML()}`;
  // Redraw only the products, so typing and filtering stay instant and the page keeps its place.
  function patchList() {
    const list = byId(px + '-list'), chips = byId(px + '-chips');
    if (!list || !chips) return false;
    const left = chips.scrollLeft;
    list.innerHTML = listHTML(); chips.innerHTML = chipsHTML(); chips.scrollLeft = left;
    return true;
  }
  const shareAttrs = (selected, message) => selected ? `href="${escapeHTML(whatsappShareUrl(message))}"` : 'aria-disabled="true"';

  function page(owner) {
    ensureOwner(owner);
    const products = active(), stats = c.stats(ui.draft, products), message = c.message(ui.draft, products);
    return `<div class="heading-row">
    <div><div class="eyebrow">Settings / Ordering tools</div><h1>${c.title}</h1><p>${escapeHTML(c.intro)}</p></div>
    <div class="heading-actions"><button class="btn btn-light" data-action="${px}-back">← Back to Settings</button></div>
  </div>
  <div class="order-layout">
    <section class="panel order-panel">
      <div class="order-panel-head order-list-head">
        <div><h2>${escapeHTML(c.listTitle)}</h2><p><strong id="${px}-products-count">${stats.products}</strong> products · <strong id="${px}-units-count">${stats.units}</strong> total quantity</p></div>
        <div class="order-list-tools"><button type="button" class="btn btn-light" data-action="${px}-edit-list" aria-pressed="${ui.editing}">${ui.editing ? 'Done' : 'Edit list'}</button><button type="button" class="btn btn-primary" data-action="${px}-new-item">+ Add item</button></div>
      </div>
      <div class="order-search-box"><input ${inputAttr}="search" id="${px}-search" type="search" class="form-input" aria-label="Search products or flavors" placeholder="Search products or flavors…" autocomplete="off" value="${escapeHTML(ui.search)}"/></div>
      <div class="order-filters" id="${px}-chips" role="group" aria-label="Categories" data-preserve-scroll="${px}-chips">${chipsHTML()}</div>
      <div id="${px}-list">${listHTML()}</div>
    </section>
    <section class="panel order-panel order-preview-panel">
      <div class="order-panel-head"><h2>Ready-to-send message</h2><p>The message updates as quantities change.</p></div>
      <div class="order-preview-body">
        <label class="order-message-label" for="${px}-result">${escapeHTML(c.messageLabel)}</label>
        <textarea id="${px}-result" class="form-input order-result" readonly spellcheck="false" aria-live="polite">${escapeHTML(message)}</textarea>
        <div class="order-actions"><a class="btn btn-primary order-share" id="${px}-share" target="_blank" rel="noopener noreferrer" ${shareAttrs(stats.products, message)}>Open in WhatsApp</a><button class="btn btn-light" data-action="${px}-copy">Copy message</button><button class="btn btn-light" data-action="${px}-clear">Clear quantities</button></div>
        <div class="order-message-fields">
          <label><span>Opening line</span><input class="form-input" ${inputAttr}="intro" maxlength="240" value="${escapeHTML(ui.draft.intro)}"/></label>
          <label><span>Closing line</span><input class="form-input" ${inputAttr}="outro" maxlength="240" value="${escapeHTML(ui.draft.outro)}"/></label>
        </div>
        <p class="order-note">Added items and their categories are shared. Quantities and removed items stay on this device.</p>
      </div>
    </section>
  </div>`;
  }
  function updatePreview() {
    const products = active(), stats = c.stats(ui.draft, products), message = c.message(ui.draft, products);
    const text = {'products-count': stats.products, 'units-count': stats.units, 'selected-count': stats.products};
    for (const [id, value] of Object.entries(text)) { const node = byId(px + '-' + id); if (node) node.textContent = value; }
    const result = byId(px + '-result'), share = byId(px + '-share');
    if (result) result.value = message;
    if (share) {
      if (stats.products) { share.href = whatsappShareUrl(message); share.removeAttribute('aria-disabled'); }
      else { share.removeAttribute('href'); share.setAttribute('aria-disabled', 'true'); }
    }
  }

  /** The Add item pop-up, shown in the app's shared dialog like the cafeteria's Add product. */
  function editor() {
    const f = ui.form;
    if (!f) return null;
    const content = `<form class="order-add-form" id="${px}-add-form" data-save="${px}-add-item" autocomplete="off">
      <label class="form-field"><span>Product name</span><input class="form-input" id="${px}-new-name" name="item_name" ${inputAttr}="new-name" required maxlength="100" value="${escapeHTML(f.name)}" placeholder="${escapeHTML(c.example)}"/></label>
      <label class="form-field"><span>Category <small>picked from the name, change it if needed</small></span><input class="form-input" id="${px}-new-category" name="item_category" ${inputAttr}="new-category" required maxlength="60" value="${escapeHTML(f.category)}" placeholder="Type the name first"/></label>
      <div class="order-category-picks" role="group" aria-label="Existing categories">${categories().map(x => `<button type="button" class="order-pick ${x === f.category ? 'active' : ''}" data-action="${px}-pick-category" data-kind="${escapeHTML(x)}" aria-pressed="${x === f.category}">${escapeHTML(x)}</button>`).join('')}</div>
      <div class="modal-actions"><button type="button" class="btn btn-light" data-action="close-modal">Cancel</button><button type="submit" class="btn btn-primary">Add item</button></div>
    </form>`;
    return {title: 'Add item', subtitle: 'It joins its category, next to similar products, on every device.', content};
  }
  function openEditor() { ui.form = {name: '', category: '', picked: false}; }
  function showCategory() {
    const input = byId(px + '-new-category');
    if (!input) return;
    if (input.value !== ui.form.category) input.value = ui.form.category;
    for (const b of input.form?.querySelectorAll('.order-pick') ?? []) {
      const on = b.dataset.kind === ui.form.category;
      b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on));
    }
  }

  function input(target) {
    const kind = target.dataset[inputKey];
    if (kind === 'search') { ui.search = target.value; patchList(); return 'search'; }
    if (kind === 'new-name' || kind === 'new-category') {
      if (!ui.form) return '';
      if (kind === 'new-name') {
        ui.form.name = target.value;
        if (!ui.form.picked) ui.form.category = target.value.trim() ? guessCategory(target.value, c.products) : '';
      } else { ui.form.category = target.value; ui.form.picked = Boolean(target.value.trim()); }
      showCategory();
      return kind;
    }
    if (kind === 'quantity' || kind === 'unit') {
      const id = target.dataset[idKey];
      if (!active().some(p => p.id === id)) return '';
      if (kind === 'unit') {
        ui.draft.units ??= {};
        if (Object.hasOwn(ORDER_UNITS, target.value)) ui.draft.units[id] = target.value; else delete ui.draft.units[id];
      } else {
        ui.draft.qty[id] = c.quantity(target.value);
        target.closest('.order-item')?.classList.toggle('selected', ui.draft.qty[id] > 0);
      }
    } else if (kind === 'intro' || kind === 'outro') {
      ui.draft[kind] = target.value.slice(0, 240);
    } else return '';
    save(); updatePreview();
    return kind;
  }

  // Commit the number without replacing the click target when an input loses focus.
  function commitQuantity(target) {
    const key = target.dataset[idKey];
    if (!active().some(p => p.id === key)) return;
    const n = c.quantity(ui.draft.qty[key]); target.value = String(n);
    if (ui.filter === 'selected' && !ui.search.trim() && n === 0) dropRow(target.closest('.order-item'));
  }
  function dropRow(row) {
    const catalog = row?.closest('.order-catalog');
    if (!catalog) return;
    row.remove();
    for (const heading of catalog.querySelectorAll('.order-category')) {
      if (!heading.nextElementSibling || heading.nextElementSibling.matches('.order-category')) heading.remove();
    }
    if (!catalog.querySelector('.order-item')) catalog.innerHTML = catalogHTML();
  }

  async function addItem(rawName, rawCategory, toast, api) {
    const result = makeCustomProduct(rawName, c.products, ui.custom, rawCategory);
    if (result.error) { toast(result.error, true); return false; }
    const owner = ui.owner;
    try {
      await storeCatalogProduct(api, c.catalog, result.product);
      if (ui.owner !== owner) return false;
      ui.custom.unshift(result.product); ui.search = ''; ui.filter = 'cat:' + result.product.category; ui.form = null;
      save();
      try { if (await syncCatalogProducts(api, c.catalog, ui, c.products)) save(); }
      catch { toast('Item saved; catalog will refresh when connected.', true); return true; }
      toast('Added to ' + result.product.category); return true;
    } catch (e) { toast(e.message || 'Could not save item. Try again.', true); return false; }
  }
  async function saveCategory(target, toast, api) {
    const item = ui.custom.find(p => p.id === target.dataset[idKey]), owner = ui.owner;
    if (!item || item.category === target.value) return false;
    target.disabled = true;
    try {
      const chosen = await storeCatalogCategory(api, c.catalog, item, target.value);
      if (ui.owner !== owner) return false;
      // The list may have been refreshed during the save, so look the item up again.
      ui.custom = ui.custom.map(p => p.id === item.id ? {...p, chosen, category: chosen} : p);
      save(); toast('Moved to ' + chosen); return true;
    } catch (e) { target.value = item.category; target.disabled = false; toast(e.message || 'Could not move the item.', true); return false; }
  }

  // Returns true when the whole page must be drawn again.
  async function action(target, toast) {
    const act = target.dataset.action, id = target.dataset.id;
    if (act === px + '-edit-list') { ui.editing = !ui.editing; return true; }
    if (act === px + '-pick-category') {
      if (ui.form && categories().includes(target.dataset.kind)) { ui.form.category = target.dataset.kind; ui.form.picked = true; showCategory(); }
      return false;
    }
    if (act === px + '-remove-item') {
      const item = active().find(p => p.id === id);
      if (!item) return false;
      if (!confirm('Remove "' + item.name + '" from this list? You can restore it later.')) return false;
      ui.hidden.push(item.id); delete ui.draft.qty[item.id];
      save(); toast('Item removed. Restore it at the bottom of Edit list.');
      if (!patchList()) return true;
      updatePreview(); return false;
    }
    if (act === px + '-restore-item') {
      if (!removed().some(p => p.id === id)) return false;
      ui.hidden = ui.hidden.filter(x => x !== id);
      save(); toast('Item restored');
      return !patchList();
    }
    if (act === px + '-filter') {
      const value = target.dataset.filter;
      if (!['all', 'selected'].includes(value) && !active().some(p => 'cat:' + p.category === value)) return false;
      ui.filter = value;
      const box = byId(px + '-search');
      ui.search = ''; if (box) box.value = '';
      return !patchList();
    }
    if (act === px + '-step') {
      if (!active().some(p => p.id === id)) return false;
      const delta = Number(target.dataset.delta);
      if (delta !== -1 && delta !== 1) return false;
      const n = ui.draft.qty[id] = c.quantity(c.quantity(ui.draft.qty[id]) + delta);
      save();
      const row = target.closest?.('.order-item'), field = row?.querySelector('input');
      if (!field) return true;
      field.value = String(n); row.classList.toggle('selected', n > 0);
      updatePreview();
      if (!n && ui.filter === 'selected' && !ui.search.trim()) dropRow(row);
      return false;
    }
    if (act === px + '-clear') {
      if (c.selected(ui.draft, active()).length && !confirm(c.clearQuestion)) return false;
      ui.draft.qty = {}; save(); toast('Quantities cleared'); return true;
    }
    if (act === px + '-copy') {
      if (!c.selected(ui.draft, active()).length) { toast('Add at least one quantity first', true); return false; }
      const message = c.message(ui.draft, active());
      try { await navigator.clipboard.writeText(message); toast('Message copied'); }
      catch {
        const textarea = byId(px + '-result');
        textarea?.focus(); textarea?.select();
        if (textarea && document.execCommand('copy')) toast('Message copied');
        else toast('Select the message and copy it manually.', true);
      }
      return false;
    }
    return false;
  }
  async function refreshShared(owner, api) {
    const localChanged = refreshFromStorage(owner);
    const sharedChanged = await syncCatalogProducts(api, c.catalog, ui, c.products);
    if (sharedChanged) save();
    return localChanged || sharedChanged;
  }
  return {page, input, action, addItem, saveCategory, editor, openEditor, updatePreview, commitQuantity, refreshFromStorage, refreshShared};
}
