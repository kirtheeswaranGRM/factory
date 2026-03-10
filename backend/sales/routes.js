const express = require('express');
const router = express.Router();
const controllers = require('./controllers');

// Product Inventory
router.get('/products', controllers.getProducts);

// Customer Endpoints
router.get('/customers', controllers.getCustomers);
router.post('/customers', controllers.addCustomer);

// Invoice Endpoints
router.get('/invoices', controllers.getInvoices);
router.post('/invoices', controllers.createInvoice);
router.put('/invoices/:id/status', controllers.updateInvoiceStatus);
router.get('/invoices/:id/pdf', controllers.generateInvoicePDF);
router.get('/invoices/:id/items', controllers.getInvoiceItems);

module.exports = router;
