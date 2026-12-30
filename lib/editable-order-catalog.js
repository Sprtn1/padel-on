// Shared helpers for the two independent ordering catalogs.
// Product names and categories are shared; browser storage retains draft quantities and a catalog cache.
import {compactText, editsWithin} from './pos-search.js';
const MAX_CUSTOM_ITEMS = 200;
export const OTHER_CATEGORY = 'Other items';

// What a name says about its category. The first rule whose category exists in the list wins.
const CATEGORY_HINTS = [
  [/\bindomie|\bnoodle/, 'Indomie Cups'],
  [/\bpringles?\b/, 'Pringles'],
  [/\biced? ?tea|\blipton/, 'Lipton Iced Tea'],
  [/\bgatorade|\bred ?bull|\bboom ?boo|\benergy|\bdark ?blue|\bpowerade|\bmonster\b/, 'Gatorade & Energy Drinks'],
  [/\bperrier|\bfree[sz]e?\b|\bsparkling water/, 'Perrier & Freeze'],
  [/\brice ?cakes?\b|\bgong\b/, 'Rice cakes'],
  [/\bprotein|\bprotien|\bfitness|\bmak ?bar|\bgranola bar/, 'Fitness & protein bars'],
  [/\blabneh|\byogh?urt|\blaban\b|\bayran|\bpudding/, 'Yogurt & chilled'],
  [/\bcoffee|\bnescaf|\bcapp?uccino|\bespresso|\blatte\b|\bmilk ?shake|\bhot choc|\bsachets?\b/, 'Coffee & Milkshakes'],
  [/\bcoffee|\bnescaf|\bcapp?uccino|\bespresso|\bhot choc|\bsachets?\b|\bnajj?ar|\braqwa|\bcapsules?\b|\bcup[sz]?\b|\bstirr?ers?\b|\bnapkins?\b|\btissues?\b|\bspoons?\b|\bstraws?\b|\bsugar\b/, 'Coffee & supplies'],
  [/\bpepsi|\bcola\b|\bcoke\b|\b(?:7|seven) ?up\b|\bsprite|\bmirinda|\bmiranda|\bkinza|\bfanta|\bsoda\b/, 'Soft Drinks'],
  [/\bpacha|\bmaccaw|\bjuice/, 'Pacha & Maccaw'],
  [/\bwater\b|\btannourine|\bsohat/, 'Water'],
  [/\brimas|\bcakes?\b|\bbrownies?\b|\bmuffins?\b/, 'Rimas Cakes'],
  [/\bcrax|\bsticks?\b/, 'Crax sticks'],
  [/\bgum\b|\bgummies|\bcand(?:y|ies)\b|\bmentos|\bclorets|\btrident|\blollipop/, 'Gum & candy'],
  [/\bchips?\b|\bdolsi|\bpop ?corn|\bcrackers?\b/, 'Chips & snacks'],
  [/\bcastania|\bnuts?\b|\bcashew|\bpistachio|\bpeanut|\balmond|\bcorn\b|\bchips?\b|\bcrackers?\b|\bsnacks?\b/, 'Castania & Snacks'],
  [/\bchoco|\btwirl|\bcadb|\bkinder|\bbiscuits?\b|\bcookies?\b|\bwafers?\b|\bgalaxy|\bbounty/, 'Chocolates & biscuits']
];
// First words that describe a product rather than name a brand.
const GENERIC_WORDS = new Set(['water','iced','dark','plastic','snack','with','the','and']);
const nameWords = value => String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
  .toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Suggests the category of a new item from its name and the products already on the list. */
export function guessCategory(name, base) {
  const words = nameWords(name), text = words.join(' ');
  if (!words.length) return OTHER_CATEGORY;
  const brands = new Map();
  for (const p of base) {
    const brand = nameWords(p.name)[0];
    if (!brand || brand.length < 4 || GENERIC_WORDS.has(brand)) continue;
    brands.set(brand, brands.has(brand) && brands.get(brand) !== p.category ? null : p.category);
  }
  if (brands.get(words[0])) return brands.get(words[0]);
  const categories = new Set(base.map(p => p.category));
  for (const [pattern, category] of CATEGORY_HINTS) if (categories.has(category) && pattern.test(text)) return category;
  for (const word of words) if (brands.get(word)) return brands.get(word);
  // A small typo in the brand still finds its category.
  if (words[0].length >= 5) for (const [brand, category] of brands) {
    if (category && Math.abs(brand.length - words[0].length) <= 1 && editsWithin(words[0], brand) <= 1) return category;
  }
  return OTHER_CATEGORY;
}

const FILLER_WORDS = new Set(['with','and','the','of','ml','box','pack','per','small','big']);
function similarityWords(name) {
  const words = nameWords(name).filter(w => !/^\d/.test(w) && !FILLER_WORDS.has(w));
  // "Makbar" and "Mak Bar" are the same brand.
  if (words.length > 1) words.push(words[0] + words[1]);
  return new Set(words.map(w => w.length > 3 ? w.replace(/[sz]$/,'') : w));
}
const cleanCategory = value => {
  const text = typeof value === 'string' ? value.trim().replace(/\s+/g,' ') : '';
  return text && text.length <= 60 ? text : null;
};
/** Puts every added item in its category, right after the products most similar to it. */
export function arrangeCatalog(base, custom) {
  const groups = new Map();
  for (const p of base) { if (!groups.has(p.category)) groups.set(p.category, []); groups.get(p.category).push(p); }
  const fresh = [...new Set(custom.map(p => p.category || OTHER_CATEGORY))].filter(c => !groups.has(c) && c !== OTHER_CATEGORY)
    .sort((a, b) => a.localeCompare(b));
  for (const category of [...fresh, OTHER_CATEGORY]) if (!groups.has(category)) groups.set(category, []);
  const words = new Map();
  const wordsOf = p => { if (!words.has(p)) words.set(p, similarityWords(p.name)); return words.get(p); };
  for (const item of [...custom].sort((a, b) => a.name.localeCompare(b.name))) {
    const group = groups.get(item.category || OTHER_CATEGORY), mine = wordsOf(item);
    let best = 0, at = group.length;
    group.forEach((p, i) => {
      let shared = 0;
      for (const w of wordsOf(p)) if (mine.has(w)) shared++;
      if (shared && shared >= best) { best = shared; at = i + 1; }
    });
    group.splice(at, 0, item);
  }
  return [...groups.values()].flat();
}
export function catalogCategories(products) { return [...new Set(products.map(p => p.category))]; }

// Pieces or cartons: optional, so an order without a unit reads exactly as before.
export const ORDER_UNITS = Object.freeze({pcs:['piece','pieces'], ctn:['carton','cartons']});
export function normalizeUnits(units, products) {
  const out = {};
  for (const p of products) if (Object.hasOwn(ORDER_UNITS, units?.[p.id] ?? '')) out[p.id] = units[p.id];
  return out;
}
export function unitSuffix(draft, id, quantity) {
  const unit = draft?.units?.[id];
  return Object.hasOwn(ORDER_UNITS, unit ?? '') ? ' ' + ORDER_UNITS[unit][quantity === 1 ? 0 : 1] : '';
}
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
    // chosen = picked by staff and shared. Older items have none and are sorted by their name.
    const chosen = cleanCategory(item.chosen);
    custom.push({id:item.id, name, chosen, category:chosen || guessCategory(name, base), frequency:0, frequent:false});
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
  return arrangeCatalog(base, custom).filter(item => hiddenSet.has(item.id) === includeHidden);
}
export function makeCustomProduct(nameValue, base, custom, categoryValue = '') {
  const name = typeof nameValue === 'string' ? nameValue.trim().replace(/\s+/g,' ') : '';
  if (!name || name.length > 100) return {error:'Enter an item name (up to 100 characters).'};
  // "Lipton Iced Tea Tropical" and "Lipton Iced Tea — Tropical" are the same product.
  const key = compactText(name) || name.toLocaleLowerCase();
  const same = [...base, ...custom].find(item => (compactText(item.name) || item.name.toLocaleLowerCase()) === key);
  if (same) return {error:'"' + same.name + '" already exists. If removed, restore it from Edit list.'};
  if (custom.length >= MAX_CUSTOM_ITEMS) return {error:'Custom item limit reached.'};
  const id = 'custom-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  const chosen = cleanCategory(categoryValue);
  return {product:{id, name, chosen, category:chosen || guessCategory(name, base), frequency:0, frequent:false}};
}

const nameKey = name => name.trim().replace(/\s+/g,' ').toLowerCase();
export async function storeCatalogProduct(api, catalog, product) {
  await api.request('POST','order_catalog_items?on_conflict=catalog,name_key',
    {catalog,id:product.id,name:product.name,...(product.chosen?{category:product.chosen}:{})},
    {headers:{Prefer:'resolution=ignore-duplicates,return=minimal'}});
}
export async function storeCatalogCategory(api, catalog, product, category) {
  const chosen = cleanCategory(category);
  if (!chosen) throw Error('Choose a category.');
  const rows = await api.request('PATCH','order_catalog_items?catalog=eq.'+catalog+'&id=eq.'+encodeURIComponent(product.id),{category:chosen});
  if (!Array.isArray(rows) || rows.length !== 1) throw Error('The category could not be changed. Refresh and try again.');
  return chosen;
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
  const shared = normalizeCatalog({custom:rows.map(r=>({id:r.id,name:r.name,chosen:r.category}))},base).custom;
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
    const units=ui.draft.units;
    if(units&&units[p.id]!==undefined){units[canonical.id]??=units[p.id];delete units[p.id];}
    ui.hidden=ui.hidden.map(id=>id===p.id?canonical.id:id);
  }
  // Keep additions made during the network read; the next refresh reconciles them.
  const remaining=ui.custom.filter(p=>!byName.has(nameKey(p.name)));
  const normalized=normalizeCatalog({custom:[...shared,...remaining],hidden:ui.hidden},base);
  ui.custom=normalized.custom;ui.hidden=normalized.hidden;
  return before!==JSON.stringify([ui.custom,ui.hidden,ui.draft.qty]);
}
