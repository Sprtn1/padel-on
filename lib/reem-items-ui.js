import {reemProducts, defaultReemDraft, reemQuantity, selectedReemProducts, reemStats, reemMessage} from './reem-items.js';
import {createOrderList} from './order-list-ui.js';

// Reem's delivery list, never merged with the general Order Counter. The page itself lives in order-list-ui.js.
const list = createOrderList({
  prefix: 'reem', catalog: 'reem', storageKey: 'padelon_admin_reem_items_v1:', products: reemProducts,
  defaultDraft: defaultReemDraft, quantity: reemQuantity, selected: selectedReemProducts, stats: reemStats, message: reemMessage,
  title: "Reem's Items List", intro: 'Prepare a delivery list for Reem, separate from the other supplier.',
  listTitle: "Reem's products", messageLabel: "Reem's message", example: 'Lipton Iced Tea — Lemon', clearQuestion: "Clear all quantities for Reem's Items List?"
});
export const reemItemsPage = list.page, reemInput = list.input, reemAction = list.action, reemAddItem = list.addItem,
  reemSaveCategory = list.saveCategory, reemEditor = list.editor, reemOpenEditor = list.openEditor,
  updateReemPreview = list.updatePreview, commitReemQuantity = list.commitQuantity,
  refreshReemItemsFromStorage = list.refreshFromStorage, reemRefreshSharedCatalog = list.refreshShared;
