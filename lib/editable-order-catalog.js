// Shared helpers for the two independent ordering catalogs.
// Product names are shared; browser storage retains draft quantities and a catalog cache.
const MAX_CUSTOM_ITEMS = 200;
export function normalizeCatalog(saved, base) {
  const ids = new Set(base.map(p => p.id));
  const names = new Set(base.map(p => p.name.trim().toLocaleLowerCase()));
  const custom = [];
  const input = Array.isArray(saved?.custom) ? saved.custom : [];
  for (const item of input) {
    if (custom.length >= MAX_CUSTOM_ITEMS) break;
    if (!item || typeof item !== 'object' || typeof item.id !== 'string' || typeof item.name !== 'string') continue;
    const name = item.name.trim();
    if (!/^custom-[a-z0-9-]{5,64}$/.test(item.id) || !name || name.length > 100 ||
        ids.has(item.id) || names.has(name.toLocaleLowerCase())) continue;
    custom.push({id:item.id, name, category:'Added Items', frequency:0, frequent:false});
    ids.add(item.id);
    names.add(name.toLocaleLowerCase());
  }
  const hidden = Array.isArray(saved?.hidden)
    ? [...new Set(saved.hidden.filter(id => typeof id === 'string' && ids.has(id)))]
    : [];
  return {custom, hidden};
}
export function catalogProducts(base, custom, hidden, includeHidden = false) {
  const hiddenSet = new Set(hidden);
  return [...custom, ...base].filter(item => hiddenSet.has(item.id) === includeHidden);
}
export function makeCustomProduct(nameValue, base, custom) {
  const name = typeof nameValue === 'string' ? nameValue.trim().replace(/\s+/g,' ') : '';
  if (!name || name.length > 100) return {error:'Enter an item name (up to 100 characters).'};
  if ([...base, ...custom].some(item => item.name.toLocaleLowerCase() === name.toLocaleLowerCase()))
    return {error:'This item already exists. If removed, restore it from Removed Items.'};
  if (custom.length >= MAX_CUSTOM_ITEMS) return {error:'Custom item limit reached.'};
  const id = 'custom-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  return {product:{id, name, category:'Added Items', frequency:0, frequent:false}};
}

const nameKey = name => name.trim().replace(/\s+/g,' ').toLowerCase();
export async function storeCatalogProduct(api, catalog, product) {
  await api.request('POST','order_catalog_items?on_conflict=catalog,name_key',
    {catalog,id:product.id,name:product.name},
    {headers:{Prefer:'resolution=ignore-duplicates,return=minimal'}});
}
export async function syncCatalogProducts(api, catalog, ui, base) {
  const owner = ui.owner;
  const read = () => api.listAll('order_catalog_items','catalog=eq.'+catalog+'&order=name_key.asc');
  let rows = await read();
  if (ui.owner !== owner) return false;
  const known = new Set([...base,...rows].map(p=>nameKey(p.name)));
  const missing = ui.custom.filter(p=>!known.has(nameKey(p.name)));
  if(missing.length){
    for(const p of missing) await storeCatalogProduct(api,catalog,p);
    rows = await read();
  }
  if(ui.owner !== owner) return false;
  const shared = normalizeCatalog({custom:rows},base).custom;
  const byName = new Map([...base,...shared].map(p=>[nameKey(p.name),p]));
  const before = JSON.stringify([ui.custom,ui.hidden,ui.draft.qty]);
  // Reconcile older device-generated IDs with the shared row, retaining local quantities.
  for(const p of ui.custom){
    const canonical = byName.get(nameKey(p.name));
    if(!canonical || canonical.id===p.id)continue;
    if(ui.draft.qty[p.id]!==undefined){
      if(ui.draft.qty[canonical.id]===undefined)ui.draft.qty[canonical.id]=ui.draft.qty[p.id];
      delete ui.draft.qty[p.id];
    }
    ui.hidden=ui.hidden.map(id=>id===p.id?canonical.id:id);
  }
  // Keep additions made during the network read; the next refresh reconciles them.
  const remaining=ui.custom.filter(p=>!byName.has(nameKey(p.name)));
  const normalized=normalizeCatalog({custom:[...shared,...remaining],hidden:ui.hidden},base);
  ui.custom=normalized.custom;ui.hidden=normalized.hidden;
  return before!==JSON.stringify([ui.custom,ui.hidden,ui.draft.qty]);
}
