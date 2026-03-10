const pool = require('../db');
const PDFDocument = require('pdfkit');

// TASK 2: Sales Home Page – Product Inventory View
exports.getProducts = async (req, res) => {
    try {
        const result = await pool.query('SELECT *, product_name AS display_name, closing_stock AS stock_qty FROM inventory_product ORDER BY product_name ASC');
        res.json(result.rows);
    } catch (err) {
        console.error("Error fetching sales products:", err.message);
        res.status(500).json([]);
    }
};

// TASK 3: Customer Page (Create and List Customers)
exports.getCustomers = async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM sales_customers ORDER BY name ASC');
        res.json(result.rows);
    } catch (err) {
        res.status(500).json([]);
    }
};

exports.addCustomer = async (req, res) => {
    const { name, category } = req.body;
    try {
        const result = await pool.query(
            'INSERT INTO sales_customers (name, category) VALUES ($1, $2) RETURNING id',
            [name, category]
        );
        res.json({ success: true, customerId: result.rows[0].id });
    } catch (err) {
        res.status(500).json({ error: "Failed to add customer" });
    }
};

// History Endpoint
exports.getInvoices = async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM sales_invoices ORDER BY invoice_date DESC');
        res.json(result.rows);
    } catch (err) {
        res.status(500).json([]);
    }
};

// Approval Endpoint for Admin
exports.updateInvoiceStatus = async (req, res) => {
    const { id } = req.params;
    const { status } = req.body;
    try {
        await pool.query(
            'UPDATE sales_invoices SET approval_status = $1 WHERE id = $2',
            [status, id]
        );

        // Add notification
        await pool.query(
            `INSERT INTO notifications (type, message, related_id) 
             VALUES ($1, $2, $3)`,
            ['sales_approval', `Sales Invoice #${id} was ${status}`, id]
        );

        res.json({ success: true, message: `Invoice ${status}` });
    } catch (err) {
        res.status(500).json({ error: "Failed to update status" });
    }
};

// TASK 4: Invoice Page (Create + Download Invoice PDF)
exports.createInvoice = async (req, res) => {
    const { customer_id, customer_name, category, products, total_amount } = req.body;
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const invoiceRes = await client.query(
            'INSERT INTO sales_invoices (customer_id, customer_name, category, total_amount, approval_status) VALUES ($1, $2, $3, $4, $5) RETURNING id',
            [customer_id || null, customer_name, category, total_amount, 'pending']
        );
        const invoiceId = invoiceRes.rows[0].id;

        for (const p of products) {
            await client.query(
                'INSERT INTO sales_invoice_items (invoice_id, product_id, product_name, quantity, price_per_unit, line_total) VALUES ($1, $2, $3, $4, $5, $6)',
                [invoiceId, p.product_id, p.product_name, p.quantity, p.price_per_unit, p.line_total]
            );
        }

        // Add notification for new invoice
        await client.query(
            `INSERT INTO notifications (type, message, related_id) 
             VALUES ($1, $2, $3)`,
            ['sales_invoice', `New sales invoice from ${customer_name} pending approval`, invoiceId]
        );

        await client.query('COMMIT');
        res.json({ success: true, invoiceId });
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: "Failed to create invoice" });
    } finally {
        client.release();
    }
};

exports.generateInvoicePDF = async (req, res) => {
    const { id } = req.params;
    const { isAdmin } = req.query; // Admin can always download
    try {
        const invoiceRes = await pool.query('SELECT * FROM sales_invoices WHERE id = $1', [id]);
        if (invoiceRes.rows.length === 0) return res.status(404).send("Invoice not found");
        
        const invoice = invoiceRes.rows[0];

        if (invoice.approval_status !== 'approved' && isAdmin !== 'true') {
            return res.status(403).send("Invoice pending admin approval");
        }
        
        // Use JOIN to ensure product names are displayed
        const itemsRes = await pool.query(`
            SELECT 
                i.*, 
                COALESCE(NULLIF(i.product_name, ''), p.product_name) as final_product_name 
            FROM sales_invoice_items i
            LEFT JOIN inventory_product p ON i.product_id = p.id
            WHERE i.invoice_id = $1
        `, [id]);
        const items = itemsRes.rows;

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=Invoice_${id}.pdf`);
        const doc = new PDFDocument({ margin: 50 });
        doc.pipe(res);

        doc.fontSize(20).font('Helvetica-Bold').text('SALES INVOICE', { align: 'center' });
        doc.moveDown();
        doc.fontSize(10).font('Helvetica').text(`Invoice #: ${invoice.id}`, { align: 'right' });
        doc.text(`Date: ${new Date(invoice.invoice_date).toLocaleDateString()}`, { align: 'right' });
        doc.moveDown();

        doc.fontSize(12).font('Helvetica-Bold').text('Bill To:');
        doc.fontSize(10).font('Helvetica').text(`Customer Name: ${invoice.customer_name}`);
        doc.text(`Category: ${invoice.category}`);
        doc.moveDown();

        const tableTop = 250;
        doc.font('Helvetica-Bold').text('Product', 50, tableTop);
        doc.text('Qty', 250, tableTop, { width: 50, align: 'right' });
        doc.text('Price', 320, tableTop, { width: 70, align: 'right' });
        doc.text('Total', 420, tableTop, { width: 100, align: 'right' });
        doc.moveTo(50, tableTop + 15).lineTo(550, tableTop + 15).stroke();

        let y = tableTop + 25;
        doc.font('Helvetica');
        items.forEach(item => {
            doc.text(item.final_product_name || 'N/A', 50, y, { width: 200 });
            doc.text(item.quantity.toString(), 250, y, { width: 50, align: 'right' });
            doc.text(item.price_per_unit.toString(), 320, y, { width: 70, align: 'right' });
            doc.text(item.line_total.toString(), 420, y, { width: 100, align: 'right' });
            y += 20;
        });

        doc.moveTo(50, y).lineTo(550, y).stroke();
        doc.fontSize(12).font('Helvetica-Bold').text(`Grand Total: ${invoice.total_amount}`, 420, y + 10, { width: 100, align: 'right' });
        doc.end();
    } catch (err) {
        res.status(500).send("Error generating PDF");
    }
};

exports.getInvoiceItems = async (req, res) => {
    const { id } = req.params;
    try {
        const result = await pool.query(
            'SELECT * FROM sales_invoice_items WHERE invoice_id = $1',
            [id]
        );
        res.json(result.rows);
    } catch (err) {
        console.error("Error fetching invoice items:", err.message);
        res.status(500).json([]);
    }
};
