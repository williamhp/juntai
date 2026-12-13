const db = require('../config/database');

module.exports = {
    create: async (name, description, category, creatorId) => {
        const [result] = await db.query(
            'INSERT INTO communities (name, description, category, creator_id) VALUES (?, ?, ?, ?)',
            [name, description, category, creatorId]
        );
        return result.insertId;
    },
    getAll: async () => {
        const [rows] = await db.query('SELECT * FROM communities');
        return rows;
    }
};