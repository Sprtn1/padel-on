import {orderProducts, defaultOrderDraft, orderQuantity, selectedOrderProducts, orderStats, orderMessage} from './order-counter.js';
import {createOrderList} from './order-list-ui.js';

// The general supplier list. The page itself lives in order-list-ui.js.
const list = createOrderList({
  prefix: 'order', catalog: 'order', storageKey: 'padelon_admin_order_counter_v1:', products: orderProducts,
  defaultDraft: defaultOrderDraft, quantity: orderQuantity, selected: selectedOrderProducts, stats: orderStats, message: orderMessage,
  title: 'Order Counter', intro: 'Enter stock quantities, then send the complete order on WhatsApp.',
  listTitle: 'Products', messageLabel: 'Your order message', example: 'Kinder Bueno Dark', clearQuestion: 'Clear all quantities?'
});
export const orderCounterPage = list.page, orderInput = list.input, orderAction = list.action, orderAddItem = list.addItem,
  orderSaveCategory = list.saveCategory, orderEditor = list.editor, orderOpenEditor = list.openEditor,
  updateOrderPreview = list.updatePreview, commitOrderQuantity = list.commitQuantity,
  refreshOrderCounterFromStorage = list.refreshFromStorage, orderRefreshSharedCatalog = list.refreshShared;
