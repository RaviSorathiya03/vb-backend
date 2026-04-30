const express = require('express');
const { validate } = require('@/utils/validationHelper');
const { privateRoute, isRootUser } = require('@/middleware/auth');
const withDatabase = require('@/utils/withDatabase');

// store analytics
const storeAnalyticsRoutes = require('./store-analytics.route');

// store
const createStore = require('@/components/store/createStore');
const listStores = require('@/components/store/listStores');
const updateStore = require('@/components/store/updateStore');
const getStore = require('@/components/store/getStore');
const getStoreMeta = require('@/components/store/getStoreMeta');
const updateStoreMeta = require('@/components/store/updateStoreMeta');

// party
const createParty = require('@/components/party/createParty');
const listParties = require('@/components/party/listParties');

// transaction
const createTransaction = require('@/components/transaction/createTransaction');
const listTransactions = require('@/components/transaction/listTransactions');
const listOrders = require('@/components/order/listOrders');

// inventory
const listInventories = require('@/components/inventory/listInventories');
const updateInventory = require('@/components/inventory/updateInventory');
const updateInventoryMaxQuantity = require('@/components/inventory/updateInventoryMaxQuantity');
const updateInventoryMaxOrderQuantityPercent = require('@/components/inventory/updateInventoryMaxOrderQuantityPercent');

// store account
const createAccount = require('@/components/accounts/createAccount');
const listAccounts = require('@/components/accounts/listAccounts');

// note
const createNote = require('@/components/note/createNote');
const listNotes = require('@/components/note/listNotes');

// reminder
const createReminder = require('@/components/reminder/createReminder');
const listReminders = require('@/components/reminder/listReminders');

// stock transfer
const createStockTransfer = require('@/components/stockTransfer/createStockTransfer');
const listStockTransfers = require('@/components/stockTransfer/listStockTransfers');

// expense
const listExpenses = require('@/components/store/listExpenses');

// all transactions
const listAllTransactions = require('@/components/store/listAllTransactions');

// party stores
const listPartyStores = require('@/components/store/listPartyStores');

// employee
const createEmployee = require('@/components/employee/createEmployee');
const listEmployees = require('@/components/employee/listEmployees');

// day book
const getDayBook = require('@/components/store/etc/getDayBook');

// party csv export
const exportPartyCsv = require('@/components/store/etc/exportPartyCsv');

// is black toggle
const IsBlackToggle = require('@/components/store/BlackToggle');

const router = express.Router();

// store
router.route('/')
  .get(privateRoute, listStores.controller)
  .post(validate(createStore.validationSchema), privateRoute, isRootUser, withDatabase(createStore.controller));

router.route('/is-black')
  .post(privateRoute, IsBlackToggle.controller)
  .delete(privateRoute, IsBlackToggle.controller);

router.route('/:store_id')
  .get(validate(getStore.validationSchema), privateRoute, withDatabase(getStore.controller))
  .put(validate(updateStore.validationSchema), privateRoute, isRootUser, withDatabase(updateStore.controller));

// store analytics
router.use('/:store_id/analytics', storeAnalyticsRoutes);

// store meta
router.route('/:store_id/meta')
  .get(validate(getStoreMeta.validationSchema), privateRoute, withDatabase(getStoreMeta.controller))
  .put(validate(updateStoreMeta.validationSchema), privateRoute, withDatabase(updateStoreMeta.controller));

// party
router.route('/:store_id/parties')
  .get(validate(listParties.validationSchema), privateRoute, listParties.controller)
  .post(validate(createParty.validationSchema), privateRoute, createParty.controller);

// inventory
router.route('/:store_id/inventories')
  .get(validate(listInventories.validationSchema), privateRoute, listInventories.controller)
  .put(validate(updateInventory.validationSchema), privateRoute, updateInventory.controller);

// inventory max quantity
router.route('/:store_id/inventories/max-quantity')
  .put(validate(updateInventoryMaxQuantity.validationSchema), privateRoute, updateInventoryMaxQuantity.controller);

// inventory max order quantity percent
router.route('/:store_id/inventories/max-order-quantity-percent')
  .put(validate(updateInventoryMaxOrderQuantityPercent.validationSchema), privateRoute, updateInventoryMaxOrderQuantityPercent.controller);

// transaction
router.route('/:store_id/transactions')
  .get(validate(listTransactions.validationSchema), privateRoute, listTransactions.controller)
  .post(validate(createTransaction.validationSchema), privateRoute, createTransaction.controller);

// order
const createOrder = require('@/components/order/createOrder');
router.route('/:store_id/orders')
  .get(validate(listOrders.validationSchema), privateRoute, listOrders.controller)
  .post(validate(createOrder.validationSchema), privateRoute, createOrder.controller);

// store account
router.route('/:store_id/accounts')
  .get(validate(listAccounts.validationSchema), privateRoute, listAccounts.controller)
  .post(validate(createAccount.validationSchema), privateRoute, createAccount.controller);

// note
router.route('/:store_id/notes')
  .get(validate(listNotes.validationSchema), privateRoute, listNotes.controller)
  .post(validate(createNote.validationSchema), privateRoute, createNote.controller);

// reminder
router.route('/:store_id/reminders')
  .get(validate(listReminders.validationSchema), privateRoute, listReminders.controller)
  .post(validate(createReminder.validationSchema), privateRoute, createReminder.controller);

// stock transfer
router.route('/:store_id/stock-transfers')
  .get(validate(listStockTransfers.validationSchema), privateRoute, listStockTransfers.controller)
  .post(validate(createStockTransfer.validationSchema), privateRoute, createStockTransfer.controller);

// expense
router.route('/:store_id/expenses')
  .get(validate(listExpenses.validationSchema), privateRoute, listExpenses.controller);

// all transactions
router.route('/:store_id/all-transactions')
  .get(validate(listAllTransactions.validationSchema), privateRoute, listAllTransactions.controller);

// party stores
router.route('/:store_id/party-stores')
  .get(validate(listPartyStores.validationSchema), privateRoute, listPartyStores.controller);

// employee
router.route('/:store_id/employees')
  .get(validate(listEmployees.validationSchema), privateRoute, withDatabase(listEmployees.controller))
  .post(validate(createEmployee.validationSchema), privateRoute, withDatabase(createEmployee.controller));

// day book
router.route('/:store_id/day-book')
  .get(validate(getDayBook.validationSchema), privateRoute, withDatabase(getDayBook.controller));

// party csv export
router.route('/:store_id/export-party-csv')
  .get(validate(exportPartyCsv.validationSchema), privateRoute, withDatabase(exportPartyCsv.controller));

module.exports = router;
