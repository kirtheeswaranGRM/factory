import express from 'express';
import pool from '../config/db';
import { authenticateAdmin } from '../middleware/auth';

const router = express.Router();

// Get all invoices
router.get('/invoices', authenticateAdmin, async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM sales_invoices ORDER BY invoice_date DESC');
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Error fetching invoices' });
    }
});

// ==========================================
// CUSTOMER ROUTES
// ==========================================

// Get all customers
router.get('/customers', authenticateAdmin, async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM sales_customers ORDER BY name ASC');
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Error fetching customers' });
    }
});

// Add new customer
router.post('/customers', authenticateAdmin, async (req, res) => {
    const { name, category } = req.body;
    try {
        const result = await pool.query(
            'INSERT INTO sales_customers (name, category) VALUES ($1, $2) RETURNING *',
            [name, category]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Error creating customer' });
    }
});

// Update customer
router.put('/customers/:id', authenticateAdmin, async (req, res) => {
    const { id } = req.params;
    const { name, category } = req.body;
    try {
        const result = await pool.query(
            'UPDATE sales_customers SET name = $1, category = $2 WHERE id = $3 RETURNING *',
            [name, category, id]
        );
        res.json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Error updating customer' });
    }
});

// Delete customer
router.delete('/customers/:id', authenticateAdmin, async (req, res) => {
    const { id } = req.params;
    try {
        await pool.query('DELETE FROM sales_customers WHERE id = $1', [id]);
        res.json({ message: 'Customer deleted' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Error deleting customer' });
    }
});

// Update invoice status
router.put('/invoices/:id/status', authenticateAdmin, async (req, res) => {
    const { id } = req.params;
    const { status } = req.body;
    try {
        const result = await pool.query(
            'UPDATE sales_invoices SET approval_status = $1 WHERE id = $2 RETURNING *',
            [status, id]
        );
        res.json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Error updating invoice status' });
    }
});

router.delete('/invoices/:id', authenticateAdmin, async (req, res) => {
    const { id } = req.params;
    try {
        await pool.query('DELETE FROM sales_invoices WHERE id = $1', [id]);
        res.json({ message: 'Invoice deleted' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Error deleting invoice' });
    }
});

export default router;
