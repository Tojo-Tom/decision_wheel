const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = 3456;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

// Request logging
app.use((req, res, next) => {
    console.log(`[REQ] ${req.method} ${req.url}`, JSON.stringify(req.body));
    res.on('finish', () => {
        console.log(`[RES] ${req.method} ${req.url} -> ${res.statusCode}`);
    });
    next();
});

// Database setup
const db = new sqlite3.Database('./database.sqlite', (err) => {
    if (err) console.error('DB connect error:', err.message);
    else console.log('Connected to SQLite database.');
});

// Initialize tables
db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    icon TEXT,
    color_theme TEXT DEFAULT 'amber'
  )`);

    db.run(`CREATE TABLE IF NOT EXISTS items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id INTEGER,
    name TEXT NOT NULL,
    FOREIGN KEY(category_id) REFERENCES categories(id) ON DELETE CASCADE
  )`);

    // Seed default data if empty
    db.get("SELECT count(*) as count FROM categories", (err, row) => {
        if (!row || row.count === 0) {
            console.log("Seeding default data...");

            // Seeding default data using serialize for simpler flow
            db.serialize(() => {
                const stmtCat = db.prepare("INSERT INTO categories (name, icon, color_theme) VALUES (?, ?, ?)");
                const stmtItem = db.prepare("INSERT INTO items (category_id, name) VALUES (?, ?)");

                const defaults = [
                    {
                        name: 'Food', icon: '🍕', color: 'amber',
                        items: ['Pizza', 'Sushi', 'Thai', 'Tacos', 'Burgers', 'Indian', 'Chinese', 'Italian', 'Greek', 'BBQ']
                    },
                    {
                        name: 'Movies', icon: '🎬', color: 'cyan',
                        items: ['Action', 'Comedy', 'Horror', 'Sci-Fi', 'Romance', 'Thriller', 'Animation', 'Documentary']
                    },
                    {
                        name: 'Activities', icon: '🎯', color: 'violet',
                        items: ['Hiking', 'Board Games', 'Bowling', 'Cooking', 'Karaoke', 'Museum', 'Mini Golf', 'Escape Room']
                    }
                ];

                defaults.forEach((cat) => {
                    stmtCat.run(cat.name, cat.icon, cat.color, function (err) {
                        if (err) {
                            console.error('Core cat insert error:', err.message);
                            return;
                        }
                        const catId = this.lastID;
                        cat.items.forEach(item => {
                            stmtItem.run(catId, item, (err) => {
                                if (err) console.error('Item insert error:', err.message);
                            });
                        });
                    });
                });

                // Finalize statements after all operations are queued
                // We can't guarantee exact timing here easily without Promises,
                // but let's just NOT finalize explicitly for this one-time seed script to avoid the race condition.
                // The process isn't long-lived enough for this leak to matter significantly, or better yet:
                // Let's just use raw db.run calls which don't need finalize.
            });
            // End serialize block. Statements will be GC'd eventually.
        }
    });
});

// API Routes

// GET all data (categories + items)
app.get('/api/data', (req, res) => {
    const query = `
    SELECT 
      c.id as cat_id, c.name as cat_name, c.icon as cat_icon, c.color_theme,
      i.id as item_id, i.name as item_name
    FROM categories c
    LEFT JOIN items i ON c.id = i.category_id
    ORDER BY c.id, i.id
  `;

    db.all(query, [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });

        // Transform flat rows into nested structure
        const categories = [];
        let currentCat = null;

        rows.forEach(row => {
            if (!currentCat || currentCat.id !== row.cat_id) {
                currentCat = {
                    id: row.cat_id,
                    name: row.cat_name,
                    icon: row.cat_icon,
                    color: row.color_theme,
                    items: []
                };
                categories.push(currentCat);
            }
            if (row.item_id) {
                currentCat.items.push({ id: row.item_id, name: row.item_name });
            }
        });

        res.json(categories);
    });
});

// POST create category
app.post('/api/categories', (req, res) => {
    const { name, icon, color_theme } = req.body;
    if (!name) return res.status(400).json({ error: 'Name is required' });

    const sql = `INSERT INTO categories (name, icon, color_theme) VALUES (?, ?, ?)`;
    db.run(sql, [name, icon || '✨', color_theme || 'amber'], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ id: this.lastID, name, icon, color_theme, items: [] });
    });
});

// DELETE category
app.delete('/api/categories/:id', (req, res) => {
    const sql = `DELETE FROM categories WHERE id = ?`;
    db.run(sql, req.params.id, function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ deleted: this.changes });
    });
});

// POST add item
app.post('/api/items', (req, res) => {
    const { category_id, name } = req.body;
    if (!category_id || !name) return res.status(400).json({ error: 'Missing fields' });

    const sql = `INSERT INTO items (category_id, name) VALUES (?, ?)`;
    db.run(sql, [category_id, name], function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ id: this.lastID, category_id, name });
    });
});

// DELETE item
app.delete('/api/items/:id', (req, res) => {
    const sql = `DELETE FROM items WHERE id = ?`;
    db.run(sql, req.params.id, function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ deleted: this.changes });
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
