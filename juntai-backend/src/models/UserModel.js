const db = require('../config/database');

const UserModel = {
    getSuggestedUsers: async (excludeId) => {
        const [rows] = excludeId
            ? await db.query(
                'SELECT id, name FROM users WHERE id <> ? ORDER BY created_at DESC, id DESC',
                [excludeId]
            )
            : await db.query('SELECT id, name FROM users ORDER BY created_at DESC, id DESC');
        return rows.map((user) => ({ id: String(user.id), name: user.name }));
    },
    createUser: async (name, email, passwordVerifier) => {
        const [result] = await db.query(
            'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
            [name, email, passwordVerifier]
        );
        return String(result.insertId);
    }
};
module.exports = UserModel;