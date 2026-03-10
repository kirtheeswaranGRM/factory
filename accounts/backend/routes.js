const pool = require('../../backend/db');

module.exports = (express, bcrypt) => {
    const router = express.Router();

    /**
     * @route   POST /login
     */
    router.post('/login', async (req, res) => {
        const { email, password } = req.body;
        try {
            const result = await pool.query(
                'SELECT id, username, password, role FROM users WHERE LOWER(username) = LOWER($1) AND role = $2',
                [email.trim(), 'ACCOUNTS']
            );
            if (result.rows.length > 0) {
                const user = result.rows[0];
                const isMatch = await bcrypt.compare(password, user.password);
                if (isMatch) {
                    const { password: _, ...userWithoutPassword } = user;
                    return res.json({ success: true, user: userWithoutPassword });
                }
            }
            return res.status(401).json({ success: false, message: "Invalid Accounts credentials." });
        } catch (err) {
            res.status(500).json({ success: false, error: err.message });
        }
    });

    /**
     * @route   GET /invoices
     */
    router.get('/invoices', async (req, res) => {
        try {
            const result = await pool.query(
                "SELECT id, customer_name, total_amount, approval_status, invoice_date FROM sales_invoices WHERE approval_status = 'approved' ORDER BY invoice_date DESC"
            );
            res.json(result.rows);
        } catch (err) {
            res.status(500).json([]);
        }
    });

    return router;
};
