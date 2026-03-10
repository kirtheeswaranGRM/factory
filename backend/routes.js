const express = require('express');
const router = express.Router();
const pool = require('./db');
const PDFDocument = require('pdfkit');
const { monthlySummary } = require('./downreports');
const https = require('https');
const querystring = require('querystring');
const bcrypt = require('bcryptjs');
const { Expo } = require('expo-server-sdk');
let expo = new Expo();

// ==========================================
// INVENTORY ROUTES
// ==========================================
router.get('/inventory/materials', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM inventory_materials ORDER BY material_name ASC');
        res.json(result.rows);
    } catch (err) {
        res.status(500).json([]);
    }
});

router.get('/inventory/colors', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM inventory_colors ORDER BY color_name ASC');
        res.json(result.rows);
    } catch (err) {
        res.status(500).json([]);
    }
});
// ==========================================
// UPDATED PRODUCT ROUTE
// ==========================================
router.get('/inventory/products', async (req, res) => {
    try {
        // Updated table name to singular: inventory_product
        const result = await pool.query('SELECT * FROM inventory_product ORDER BY product_name ASC');
        
        // Log this to your server terminal to verify data is coming through
        console.log("Found products:", result.rows); 
        
        res.json(result.rows);
    } catch (err) {
        console.error("Database Error:", err.message);
        res.status(500).json([]);
    }
});

router.get('/inventory/molds', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM inventory_molds ORDER BY mold_name ASC');
        res.json(result.rows);
    } catch (err) {
        res.status(500).json([]);
    }
});

// ==========================================
// SEND PUSH NOTIFICATION
// ==========================================
router.post('/notifications/send-push', async (req, res) => {
    const { roles, title, body, data } = req.body;
    try {
        // Fetch push tokens for the specified roles
        const result = await pool.query(
            'SELECT push_token FROM users WHERE role = ANY($1) AND push_token IS NOT NULL',
            [roles]
        );
        
        const pushTokens = result.rows.map(row => row.push_token);
        
        let messages = [];
        for (let pushToken of pushTokens) {
            if (!Expo.isExpoPushToken(pushToken)) {
                console.error(`Push token ${pushToken} is not a valid Expo push token`);
                continue;
            }
            
            messages.push({
                to: pushToken,
                sound: 'default',
                title: title || 'Factory Notification',
                body: body,
                data: data || {},
            });
        }
        
        let chunks = expo.chunkPushNotifications(messages);
        let tickets = [];
        (async () => {
            for (let chunk of chunks) {
                try {
                    let ticketChunk = await expo.sendPushNotificationsAsync(chunk);
                    console.log(ticketChunk);
                    tickets.push(...ticketChunk);
                } catch (error) {
                    console.error(error);
                }
            }
        })();
        
        res.json({ success: true, recipientsCount: pushTokens.length });
    } catch (err) {
        console.error("Send Push Error:", err.message);
        res.status(500).json({ error: "Failed to send push notification" });
    }
});

// ==========================================
// PUSH NOTIFICATION TOKEN
// ==========================================
router.put('/users/push-token', async (req, res) => {
    const { userId, token } = req.body;
    try {
        await pool.query(
            'UPDATE users SET push_token = $1 WHERE id = $2',
            [token, userId]
        );
        res.json({ success: true });
    } catch (err) {
        console.error("Save Push Token Error:", err.message);
        res.status(500).json({ error: "Failed to save push token" });
    }
});

// ==========================================
// LOGIN
// ==========================================
router.post('/login', async (req, res) => {
    const { email, password, userRole } = req.body;
    console.log(`[LOGIN ATTEMPT] Email: "${email}", Role: "${userRole}"`);
    try {
        const result = await pool.query(
            'SELECT id, username, password, role FROM users WHERE LOWER(username) = LOWER($1) AND role = $2',
            [email.trim(), userRole]
        );
        
        console.log(`[LOGIN DEBUG] Found ${result.rows.length} users matching.`);

        if (result.rows.length > 0) {
            const user = result.rows[0];
            console.log(`[LOGIN DEBUG] Comparing password for user: ${user.username}`);
            const isMatch = await bcrypt.compare(password, user.password);
            console.log(`[LOGIN DEBUG] Password match result: ${isMatch}`);
            
            if (isMatch) {
                const { password: _, ...userWithoutPassword } = user;
                res.json({ success: true, user: userWithoutPassword });
            } else {
                res.status(401).json({ success: false, message: "Invalid credentials." });
            }
        } else {
            res.status(401).json({ success: false, message: "Invalid credentials." });
        }
    } catch (err) {
        console.error("[LOGIN ERROR]", err);
        res.status(500).json({ error: err.message });
    }
});

// ==========================================
// ATTENDANCE LOGGING
// ==========================================
router.post('/head-attendance/log', async (req, res) => {
    const { email, role } = req.body;
    try {
        const checkResult = await pool.query(
            'SELECT * FROM head_attendance WHERE email = $1 AND login_time::date = CURRENT_DATE',
            [email]
        );
        if (checkResult.rows.length > 0) {
            return res.status(200).json({ success: true, message: "Already marked." });
        }
        const result = await pool.query(
            'INSERT INTO head_attendance (email, role) VALUES ($1, $2) RETURNING *',
            [email, role]
        );
        res.status(200).json({ success: true, data: result.rows[0] });
    } catch (err) {
        res.status(500).json({ error: "Failed to log attendance" });
    }
});

// ==========================================
// PRODUCTION HEAD ROUTES
// ==========================================
router.get('/head/pending_reports', async (req, res) => {
    try {
        const query = `
            SELECT 
                l.log_id,
                COALESCE(m.machine_name, 'UNIT ' || l.machine_id) AS machine_display_name, 
                l.shift,
                l.product_name,
                l.total_output,
                -- We use CASE to force 'None' (any case) to NULL so CONCAT_WS skips it
                NULLIF(CONCAT_WS(', ', 
                    CASE WHEN LOWER(TRIM(l.material_type_1)) = 'none' THEN NULL ELSE NULLIF(TRIM(l.material_type_1), '') END,
                    CASE WHEN LOWER(TRIM(l.material_type_2)) = 'none' THEN NULL ELSE NULLIF(TRIM(l.material_type_2), '') END,
                    CASE WHEN LOWER(TRIM(l.material_type_3)) = 'none' THEN NULL ELSE NULLIF(TRIM(l.material_type_3), '') END,
                    CASE WHEN LOWER(TRIM(l.material_type_4)) = 'none' THEN NULL ELSE NULLIF(TRIM(l.material_type_4), '') END,
                    CASE WHEN LOWER(TRIM(l.material_color)) = 'none' THEN NULL ELSE NULLIF(TRIM(l.material_color), '') END
                ), '') AS material_list,
                -- Numeric sum for totals
                (COALESCE(l.material_qty_1::numeric, 0) + 
                 COALESCE(l.material_qty_2::numeric, 0) + 
                 COALESCE(l.material_qty_3::numeric, 0) + 
                 COALESCE(l.material_qty_4::numeric, 0) + 
                 COALESCE(l.color_qty::numeric, 0)) AS total_mat_qty,
                l.mold_type,
                l.cavity,
                TO_CHAR((l.stop_time - l.start_time), 'HH24"h "MI"m"') AS run_time_display,
                l.stop_reason,
                l.created_at
            FROM production_logs l
            LEFT JOIN machine_status m ON l.machine_id = m.id
            WHERE l.approval_status = 'pending' OR l.approval_status IS NULL
            ORDER BY l.log_id DESC
        `;
        const result = await pool.query(query);
        
        res.status(200).json(result.rows || []);
    } catch (err) {
        console.error("Fetch Error:", err);
        res.status(500).json({ error: "Internal Server Error" });
    }
});

router.post('/head/update_approval', async (req, res) => {
    const { log_id, status, operator_name, rejection_reason } = req.body;
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        
        await client.query(
            `UPDATE production_logs 
             SET approval_status = $1, operator_name = $2, rejection_reason = $3 
             WHERE log_id = $4`, 
            [status, operator_name || null, rejection_reason || null, log_id]
        );

        let machineName = 'Unknown Machine';
        if (status === 'approved') {
            // Get production details to update stock and get machine name
            const logRes = await client.query(
                `SELECT l.product_name, l.total_output, COALESCE(m.machine_name, 'UNIT ' || l.machine_id) as machine_name 
                 FROM production_logs l 
                 LEFT JOIN machine_status m ON l.machine_id = m.id 
                 WHERE l.log_id = $1`,
                [log_id]
            );
            
            if (logRes.rows.length > 0) {
                const { product_name, total_output, machine_name } = logRes.rows[0];
                machineName = machine_name;
                
                if (product_name && total_output) {
                    // Update inventory product (REMOVED - manual entry required)
                    /*
                    await client.query(
                        'UPDATE inventory_product SET closing_stock = closing_stock + $1 WHERE product_name = $2',
                        [total_output, product_name]
                    );
                    */
                }
            }
        } else {
            // Just get machine name for rejection notification
            const logRes = await client.query(
                `SELECT COALESCE(m.machine_name, 'UNIT ' || l.machine_id) as machine_name 
                 FROM production_logs l 
                 LEFT JOIN machine_status m ON l.machine_id = m.id 
                 WHERE l.log_id = $1`,
                [log_id]
            );
            if (logRes.rows.length > 0) machineName = logRes.rows[0].machine_name;
        }

        // Add notification with machine details
        await client.query(
            `INSERT INTO notifications (type, message, related_id) 
             VALUES ($1, $2, $3)`,
            ['approval_update', `Production report #${log_id} from ${machineName} was ${status}${status === 'rejected' ? ' due to: ' + rejection_reason : ''}`, log_id]
        );

        await client.query('COMMIT');
        res.json({ success: true });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error("Update Approval Error:", err.message);
        res.status(500).json({ error: "Update failed" });
    } finally {
        client.release();
    }
});

// ==========================================
// ADD STOCK (PRODUCTION HEAD)
// ==========================================
router.post('/head/add-stock', async (req, res) => {
    const { table, item_id, vendor_name, qty, invoice } = req.body;
    try {
        let updateColumn = 'closing_stock';
        if (table === 'inventory_colors') updateColumn = 'stock_qty_kgs';
        if (table === 'inventory_packing') updateColumn = 'stock_qty_pcs';

        await pool.query(
            `UPDATE ${table} SET ${updateColumn} = ${updateColumn} + $1 WHERE id = $2`,
            [parseFloat(qty), item_id]
        );
        
        // Log purchase history or other tracking if needed
        res.json({ success: true });
    } catch (err) {
        console.error("Add Stock Error:", err.message);
        res.status(500).json({ error: err.message });
    }
});

// ==========================================
// SMS SERVICE (REMOVED - Use Frontend Expo SMS)
// ==========================================
const sendSMS = async (number, message) => {
    console.log(`[SMS-LOG] To: ${number} | Message: ${message}`);
    console.log(`[SMS-INFO] Twilio integration removed. Using Expo SMS on mobile side.`);
    return true; 
};

// ==========================================
// OPERATOR / MACHINE ROUTES
// ==========================================
router.get('/machines', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM machine_status ORDER BY id ASC');
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/hourly_logs', async (req, res) => {
    const { 
        machine_id, machine_name, shift, total_output, hourly_output, 
        chiller_check, compressor_check, mould_check, machine_check, 
        remarks, timestamp, operator_id, hour_range 
    } = req.body;
    
    console.log(`[HOURLY-LOG] Machine: ${machine_name}, Hour: ${hour_range}, Operator: ${operator_id}`);

    try {
        const tOutput = parseInt(total_output) || 0;
        const hOutput = parseInt(hourly_output) || 0;

        await pool.query(
            `INSERT INTO hourly_logs (
                machine_id, machine_name, shift, total_output, hourly_output, 
                chiller_check, compressor_check, mould_check, machine_check, 
                remarks, "timestamp", operator_id, hour_range
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
            [
                machine_id, machine_name, shift || null, tOutput, hOutput, 
                chiller_check || false, compressor_check || false, mould_check || false, machine_check || false, 
                remarks || "", timestamp || new Date(), operator_id || null, hour_range || ""
            ]
        );

        // Format Date and Time for SMS (Task 2)
        const now = new Date(timestamp || new Date());
        const dateStr = now.toLocaleDateString('en-GB'); 
        const dayStr = now.toLocaleDateString('en-GB', { weekday: 'long' }); 

        // SMS notification removed from server (Handled by mobile app)
        // await sendSMS(operatorNumber, smsMessage);

        res.status(200).json({ success: true });
    } catch (err) {
        console.error("Hourly Log Error:", err.message);
        res.status(500).json({ error: err.message });
    }
});

router.put('/machines/power-toggle', async (req, res) => {
    const { action } = req.body;
    console.log(`[POWER-TOGGLE] Action: ${action}`);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        let result = null; 
        
        if (action === 'pause') {
            result = await client.query(`
                UPDATE machine_status 
                SET 
                    accumulated_output = COALESCE(accumulated_output, 0) + COALESCE(
                        FLOOR(EXTRACT(EPOCH FROM (now() - start_time)) / NULLIF(cycle_timing, 0)) * COALESCE(cavity, 1), 0
                    )::integer,
                    total_output = COALESCE(total_output, 0) + COALESCE(
                        FLOOR(EXTRACT(EPOCH FROM (now() - start_time)) / NULLIF(cycle_timing, 0)) * COALESCE(cavity, 1), 0
                    )::integer,
                    status = 'paused', 
                    start_time = NULL, 
                    stop_reason = 'POWER CUT'
                WHERE LOWER(status) = 'running'
                RETURNING id, machine_name, accumulated_output, total_output`); 

            console.log(`[PAUSE] Updated ${result.rows.length} machines`);
            if (result.rows.length > 0) console.table(result.rows);
        } else if (action === 'resume') {
            result = await client.query(`
                UPDATE machine_status 
                SET 
                    status = 'running', 
                    start_time = now(), 
                    resume_time = now(), 
                    session_start_time = COALESCE(session_start_time, now()), 
                    stop_reason = NULL 
                WHERE LOWER(status) = 'paused' AND stop_reason = 'POWER CUT'
                RETURNING id, machine_name, status, start_time`);
            
            console.log(`[RESUME] Updated ${result.rows.length} machines`);
            if (result.rows.length > 0) console.table(result.rows);
        } else {
            throw new Error(`Invalid action: ${action}`);
        }
        
        await client.query('COMMIT');
        res.json({ success: true });
    } catch (err) {
        console.error("[ERROR] /machines/power-toggle:", err);
        if (client) await client.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    } finally { 
        if (client) client.release(); 
    }
});

// UPDATED: Added product_name ($23) to machine status update
router.put('/machine_status/:id', async (req, res) => {
    const { id } = req.params;
    const { 
        status, total_output, start_time, shift, 
        material_type_1, material_qty_1, material_type_2, material_qty_2, 
        material_type_3, material_qty_3, material_type_4, material_qty_4, 
        material_color, color_qty, mold_type, cavity, cycle_timing,
        stop_reason, accumulated_output, hourly_units, session_start_time, resume_time,
        product_name // New Field
    } = req.body;

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        
        const currentRes = await client.query('SELECT status FROM machine_status WHERE id = $1', [id]);
        const currentStatus = currentRes.rows[0]?.status;

        if (currentStatus === 'paused' && status === 'running') {
            await client.query('ROLLBACK');
            return res.json({ success: true, message: "Blocked overwrite from active app" });
        }

        const isRunning = status === 'running';
        const startingNow = isRunning && currentStatus !== 'running';
        
        console.log(`[MACHINE STATUS] ID: ${id}, Current: ${currentStatus}, New: ${status}, Starting: ${startingNow}`);
        
        const query = `
            UPDATE machine_status SET 
                status = $1, total_output = $2, start_time = $3, shift = $4,
                material_type_1 = $5, material_qty_1 = $6, material_type_2 = $7, material_qty_2 = $8,
                material_type_3 = $9, material_qty_3 = $10, material_type_4 = $11, material_qty_4 = $12,
                material_color = $13, color_qty = $14, mold_type = $15, cavity = $16, cycle_timing = $17,
                stop_reason = $18, accumulated_output = $19, hourly_units = $20, 
                session_start_time = $21, resume_time = $22,
                product_name = $23 
            WHERE id = $24`;

        const values = [
            status, total_output, isRunning ? start_time : null, shift,
            material_type_1, material_qty_1, material_type_2, material_qty_2,
            material_type_3, material_qty_3, material_type_4, material_qty_4,
            material_color, color_qty, mold_type, cavity, cycle_timing,
            stop_reason, accumulated_output, hourly_units || 0,
            session_start_time, resume_time, product_name, id
        ];

        await client.query(query, values);

        // Auto Material Consumption logic - ONLY ON START
        if (startingNow) {
            const materialsToUpdate = [
                { name: material_type_1, qty: material_qty_1 },
                { name: material_type_2, qty: material_qty_2 },
                { name: material_type_3, qty: material_qty_3 },
                { name: material_type_4, qty: material_qty_4 }
            ];

            for (const mat of materialsToUpdate) {
                if (mat.name && mat.name.toLowerCase() !== 'none' && parseFloat(mat.qty) > 0) {
                    console.log(`[CONSUMPTION] Deducting ${mat.qty} from ${mat.name}`);
                    const updateRes = await client.query(
                        `UPDATE inventory_materials 
                         SET used_stock = COALESCE(used_stock, 0) + $1, 
                             closing_stock = COALESCE(opening_stock, 0) - (COALESCE(used_stock, 0) + $1)
                         WHERE material_name = $2 AND (COALESCE(opening_stock, 0) - (COALESCE(used_stock, 0) + $1)) >= 0
                         RETURNING *`,
                        [parseFloat(mat.qty), mat.name]
                    );
                    if (updateRes.rows.length === 0) {
                        console.error(`[CONSUMPTION ERROR] Insufficient stock for ${mat.name}`);
                        throw new Error(`Insufficient stock or material not found: ${mat.name}`);
                    }
                }
            }

            if (material_color && material_color.toLowerCase() !== 'none' && material_color.toLowerCase() !== 'natural' && parseFloat(color_qty) > 0) {
                console.log(`[CONSUMPTION] Deducting ${color_qty} kgs from color ${material_color}`);
                const colorUpdateRes = await client.query(
                    `UPDATE inventory_colors 
                     SET stock_qty_kgs = COALESCE(stock_qty_kgs, 0) - $1 
                     WHERE color_name = $2 AND (COALESCE(stock_qty_kgs, 0) - $1) >= 0
                     RETURNING *`,
                    [parseFloat(color_qty), material_color]
                );
                if (colorUpdateRes.rows.length === 0) {
                    console.error(`[CONSUMPTION ERROR] Insufficient color stock for ${material_color}`);
                    throw new Error(`Insufficient color stock or color not found: ${material_color}`);
                }
            }
        }

        await client.query('COMMIT');
        res.json({ success: true });
    } catch (err) { 
        if (client) await client.query('ROLLBACK');
        res.status(500).json({ error: err.message }); 
    } finally {
        if (client) client.release();
    }
});

// UPDATED: Added product_name to production logs
router.post('/production_logs', async (req, res) => {
    const { 
        machine_id, shift, material_type_1, material_qty_1, material_type_2, material_qty_2, 
        material_type_3, material_qty_3, material_type_4, material_qty_4, 
        material_color, color_qty, mold_type, cavity, cycle_timing,
        start_time, stop_time, total_output, stop_reason,
        product_name // New Field
    } = req.body;

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        const query = `
            INSERT INTO production_logs (
                machine_id, shift, material_type_1, material_qty_1, material_type_2, material_qty_2, 
                material_type_3, material_qty_3, material_type_4, material_qty_4, 
                material_color, color_qty, mold_type, cavity, cycle_timing,
                start_time, stop_time, total_output, stop_reason, approval_status,
                product_name
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, 'pending', $20)`;

        const [logResult] = await Promise.all([
            client.query(query, [
                machine_id, shift, material_type_1, material_qty_1, material_type_2, material_qty_2,
                material_type_3, material_qty_3, material_type_4, material_qty_4,
                material_color, color_qty, mold_type, cavity, cycle_timing,
                start_time, stop_time, total_output, stop_reason, product_name
            ]),
            client.query(
                `INSERT INTO notifications (type, message, related_id) 
                 VALUES ($1, $2, $3)`,
                ['production_report', `New production report from Machine ${machine_id} for ${product_name} pending approval`, null]
            )
        ]);

        await client.query('COMMIT');
        res.status(200).json({ success: true });
    } catch (err) { 
        await client.query('ROLLBACK');
        res.status(500).json({ error: err.message }); 
    } finally {
        client.release();
    }
});

// ==========================================
// PURCHASE REQUESTS (PRODUCTION HEAD)
// ==========================================
router.get('/inventory/low-stock', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT *, material_name as display_name, closing_stock as current_stock, vendor_name, vendor_price FROM inventory_materials WHERE closing_stock < 50 ORDER BY material_name ASC'
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post('/purchase-requests', async (req, res) => {
    let { material_id, material_name, current_stock, requested_quantity, requested_by, vendor_price, vendor_name } = req.body;
    try {
        // If vendor details are missing or generic, try to fetch from inventory
        if (!vendor_name || vendor_name === 'Not Specified' || !vendor_price || parseFloat(vendor_price) === 0) {
            const tableName = material_id && material_id < 1000 ? 'inventory_materials' : 'inventory_product';
            const matResult = await pool.query(
                `SELECT vendor_name, vendor_price FROM ${tableName} WHERE id = $1`,
                [material_id]
            );
            
            if (matResult.rows.length > 0) {
                const inv = matResult.rows[0];
                if (!vendor_name || vendor_name === 'Not Specified') vendor_name = inv.vendor_name || 'Not Specified';
                if (!vendor_price || parseFloat(vendor_price) === 0) vendor_price = inv.vendor_price || 0.00;
            }
        }

        const result = await pool.query(
            `INSERT INTO purchase_requests (material_id, material_name, current_stock, requested_quantity, requested_by, vendor_price, vendor_name)
             VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
            [material_id, material_name, current_stock, requested_quantity, requested_by, vendor_price, vendor_name]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/purchase-requests', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM purchase_requests ORDER BY created_at DESC');
        res.json(result.rows);
    } catch (err) {
        res.status(500).json([]);
    }
});

router.patch('/purchase-requests/:id/approve', async (req, res) => {
    const { id } = req.params;
    try {
        const result = await pool.query(
            "UPDATE purchase_requests SET status = 'APPROVED_BY_ADMIN' WHERE id = $1 RETURNING *",
            [id]
        );
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/purchase-requests/approved', async (req, res) => {
    try {
        // Only show approved requests that haven't been turned into a purchase order yet
        const result = await pool.query(`
            SELECT pr.* 
            FROM purchase_requests pr
            LEFT JOIN purchase_orders po ON pr.id = po.request_id
            WHERE pr.status = 'APPROVED_BY_ADMIN' AND po.id IS NULL
            ORDER BY pr.created_at DESC
        `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json([]);
    }
});

// ==========================================
// PURCHASE ORDERS (ACCOUNTS & ADMIN)
// ==========================================
router.post('/purchase-orders', async (req, res) => {
    const { request_id, material_id, material_name, requested_quantity, purchased_quantity, vendor_name, price, created_by } = req.body;
    try {
        const result = await pool.query(
            `INSERT INTO purchase_orders (request_id, material_id, material_name, requested_quantity, purchased_quantity, vendor_name, price, created_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
            [request_id, material_id, material_name, requested_quantity, purchased_quantity, vendor_name, price, created_by]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get('/purchase-orders/pending', async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT * FROM purchase_orders WHERE status = 'PENDING_ADMIN_PURCHASE_APPROVAL' ORDER BY created_at DESC"
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json([]);
    }
});

router.get('/purchase-orders/history', async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT * FROM purchase_orders WHERE status = 'APPROVED_BY_ADMIN' ORDER BY admin_approval_date DESC"
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json([]);
    }
});

router.patch('/purchase-orders/:id/approve', async (req, res) => {
    const { id } = req.params;
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        
        // 1. Approve the purchase order
        const result = await client.query(
            "UPDATE purchase_orders SET status = 'APPROVED_BY_ADMIN', admin_approval_date = NOW() WHERE id = $1 RETURNING *",
            [id]
        );
        
        if (result.rows.length === 0) {
            throw new Error('Purchase order not found');
        }
        
        const po = result.rows[0];
        
        // 2. Update inventory stock (REMOVED - manual entry required)
        /*
        await client.query(
            `UPDATE inventory_materials 
             SET opening_stock = opening_stock + $1, 
                 closing_stock = closing_stock + $1 
             WHERE material_name = $2`,
            [po.purchased_quantity, po.material_name]
        );
        */

        await client.query('COMMIT');
        res.json(po);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});

router.get('/purchase/orders/:id/pdf', async (req, res) => {
    const { id } = req.params;
    const { isAdmin } = req.query;
    try {
        const result = await pool.query('SELECT * FROM purchase_orders WHERE id = $1', [id]);
        if (result.rows.length === 0) return res.status(404).send("Order not found");
        
        const order = result.rows[0];
        
        // Only allow download if approved or if admin
        if (order.status !== 'APPROVED_BY_ADMIN' && isAdmin !== 'true') {
            return res.status(403).send("Order pending admin approval");
        }

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=PurchaseOrder_${id}.pdf`);
        const doc = new PDFDocument({ margin: 50 });
        doc.pipe(res);

        doc.fontSize(20).font('Helvetica-Bold').text('PURCHASE ORDER', { align: 'center' });
        doc.moveDown();
        doc.fontSize(10).font('Helvetica').text(`Order #: ${order.id}`, { align: 'right' });
        doc.text(`Date: ${new Date(order.created_at).toLocaleDateString()}`, { align: 'right' });
        doc.moveDown();

        doc.fontSize(12).font('Helvetica-Bold').text('Vendor Details:');
        doc.fontSize(10).font('Helvetica').text(`Vendor Name: ${order.vendor_name}`);
        doc.moveDown();

        doc.fontSize(12).font('Helvetica-Bold').text('Item Details:');
        const tableTop = 200;
        doc.font('Helvetica-Bold').text('Material', 50, tableTop);
        doc.text('Qty', 350, tableTop, { width: 100, align: 'right' });
        doc.text('Total Price', 450, tableTop, { width: 100, align: 'right' });
        doc.moveTo(50, tableTop + 15).lineTo(550, tableTop + 15).stroke();

        let y = tableTop + 25;
        doc.font('Helvetica');
        doc.text(order.material_name, 50, y, { width: 300 });
        doc.text(order.purchased_quantity.toString(), 350, y, { width: 100, align: 'right' });
        doc.text(`₹${order.price}`, 450, y, { width: 100, align: 'right' });

        doc.moveTo(50, y + 20).lineTo(550, y + 20).stroke();
        doc.fontSize(12).font('Helvetica-Bold').text(`Grand Total: ₹${order.price}`, 400, y + 40, { width: 150, align: 'right' });
        
        doc.moveDown(4);
        doc.fontSize(10).font('Helvetica').text('Authorized Signature', 50, y + 100);
        doc.text('Accounts Department', 400, y + 100, { align: 'right' });

        doc.end();
    } catch (err) {
        res.status(500).send("Error generating PDF");
    }
});

// ==========================================
// ATTENDANCE & OPERATORS
// ==========================================
router.get('/operators/:shift', async (req, res) => {
    const { shift } = req.params;
    try {
        const result = await pool.query("SELECT operator_id, name FROM operators WHERE assigned_shift = $1", [shift]);
        res.json(result.rows || []);
    } catch (err) { res.status(500).json({ error: "Database error" }); }
});

router.post('/operators/add', async (req, res) => {
    const { operator_id, name, assigned_shift } = req.body;
    try {
        await pool.query('INSERT INTO operators (operator_id, name, assigned_shift) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [operator_id, name, assigned_shift]);
        res.status(200).json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/operators/remove/:id', async (req, res) => {
    try {
        await pool.query('DELETE FROM operators WHERE operator_id = $1', [req.params.id]);
        res.status(200).json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/reports/operator_list_pdf', async (req, res) => {
    try {
        const result = await pool.query('SELECT operator_id, name, assigned_shift FROM operators ORDER BY assigned_shift ASC, name ASC');
        const doc = new PDFDocument({ margin: 40, size: 'A4' });
        res.setHeader('Content-Type', 'application/pdf');
        doc.pipe(res);
        doc.fontSize(20).text('MASTER OPERATOR LIST', { align: 'center' });
        doc.moveDown();
        result.rows.forEach(op => {
            doc.fontSize(10).text(`${op.operator_id} | ${op.name} | ${op.assigned_shift}`);
        });
        doc.end();
    } catch (err) { res.status(500).send("PDF Error"); }
});

router.post('/attendance/enroll', async (req, res) => {
    try {
        for (let r of req.body) {
            await pool.query(
                `INSERT INTO attendance (staff_id, staff_name, shift, status, attendance_date) 
                 VALUES ($1, $2, $3, $4, $5) ON CONFLICT (staff_id, attendance_date) DO UPDATE SET status = EXCLUDED.status`,
                [r.staff_id, r.staff_name, r.shift, r.status, r.attendance_date]
            );
        }
        res.status(200).json({ success: true });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/attendance/check', async (req, res) => {
    const { date, shift } = req.query;
    try {
        const result = await pool.query('SELECT COUNT(*) FROM attendance WHERE attendance_date = $1 AND shift = $2', [date, shift]);
        res.status(200).json({ alreadyMarked: parseInt(result.rows[0]?.count || 0) > 0 });
    } catch (err) { res.status(500).json({ alreadyMarked: false }); }
});

router.get('/attendance/report', async (req, res) => {
    const { from, to, shift } = req.query;
    try {
        const query = `SELECT * FROM attendance WHERE attendance_date BETWEEN $1 AND $2 AND shift = $3 ORDER BY staff_name ASC`;
        const result = await pool.query(query, [from, to, shift]);
        const doc = new PDFDocument({ margin: 20, layout: 'landscape' });
        res.setHeader('Content-Type', 'application/pdf');
        doc.pipe(res);
        doc.text(`Attendance Report: ${shift}`, { align: 'center' });
        result.rows.forEach(r => {
            doc.text(`${r.staff_name} | ${r.status}`);
        });
        doc.end();
    } catch (err) { res.status(500).send("Error"); }
});

router.get('/reports/monthly_summary', monthlySummary);

// ==========================================
// NOTIFICATIONS
// ==========================================
router.get('/notifications', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 50');
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.put('/notifications/:id/read', async (req, res) => {
    try {
        await pool.query('UPDATE notifications SET is_read = TRUE WHERE id = $1', [req.params.id]);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.put('/notifications/read-all', async (req, res) => {
    try {
        await pool.query('UPDATE notifications SET is_read = TRUE');
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
