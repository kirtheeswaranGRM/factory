import express from 'express';
import pool from '../config/db';
import { authenticateAdmin } from '../middleware/auth';

const router = express.Router();

// Get all purchase requests
router.get('/requests', authenticateAdmin, async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM purchase_requests ORDER BY created_at DESC');
        res.json(result.rows);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// Approve a purchase request
router.patch('/requests/:id/approve', authenticateAdmin, async (req, res) => {
    const { id } = req.params;
    try {
        const result = await pool.query(
            "UPDATE purchase_requests SET status = 'APPROVED_BY_ADMIN' WHERE id = $1 RETURNING *",
            [id]
        );
        res.json(result.rows[0]);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// Update a purchase request (vendor details)
router.patch('/requests/:id', authenticateAdmin, async (req, res) => {
    const { id } = req.params;
    const { vendor_name, vendor_price, requested_quantity } = req.body;
    try {
        const result = await pool.query(
            "UPDATE purchase_requests SET vendor_name = $1, vendor_price = $2, requested_quantity = $3 WHERE id = $4 RETURNING *",
            [vendor_name, vendor_price, requested_quantity, id]
        );
        res.json(result.rows[0]);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// Get all pending purchase orders (from Accounts)
router.get('/orders/pending', authenticateAdmin, async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT * FROM purchase_orders WHERE status = 'PENDING_ADMIN_PURCHASE_APPROVAL' ORDER BY created_at DESC"
        );
        res.json(result.rows);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// Approve a purchase order
router.patch('/orders/:id/approve', authenticateAdmin, async (req, res) => {
    const { id } = req.params;
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        
        const result = await client.query(
            "UPDATE purchase_orders SET status = 'APPROVED_BY_ADMIN', admin_approval_date = NOW() WHERE id = $1 RETURNING *",
            [id]
        );
        
        if (result.rows.length === 0) {
            throw new Error('Purchase order not found');
        }
        
        const po = result.rows[0];
        
        // Update inventory stock
        await client.query(
            `UPDATE inventory_materials 
             SET opening_stock = opening_stock + $1, 
                 closing_stock = closing_stock + $1 
             WHERE material_name = $2`,
            [po.purchased_quantity, po.material_name]
        );

        await client.query('COMMIT');
        res.json(po);
    } catch (err: any) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});

// Get purchase history
router.get('/history', authenticateAdmin, async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT * FROM purchase_orders WHERE status = 'APPROVED_BY_ADMIN' ORDER BY admin_approval_date DESC"
        );
        res.json(result.rows);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

export default router;
