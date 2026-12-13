const db = require('../config/database');

const UserModel = {
    getSuggestedUsers: async (excludeId, excludeEmail) => {
        let query = `
            SELECT users.id, users.name,
                   CASE
                       WHEN presence.last_seen >= CURRENT_TIMESTAMP - INTERVAL 90 SECOND THEN 1
                       ELSE 0
                   END AS online
            FROM users
            LEFT JOIN user_presence AS presence ON presence.user_id = users.id
        `;
        const parameters = [];
        if (excludeEmail) {
            query += ' WHERE LOWER(users.email) <> LOWER(?)';
            parameters.push(excludeEmail);
        } else if (excludeId) {
            query += ' WHERE users.id <> ?';
            parameters.push(excludeId);
        }
        query += ' ORDER BY users.created_at DESC, users.id DESC';

        const [rows] = await db.query(query, parameters);
        return rows.map((user) => ({
            id: String(user.id),
            name: user.name,
            online: Boolean(user.online),
        }));
    },
    createUser: async (name, email, passwordVerifier) => {
        const [result] = await db.query(
            'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
            [name, email, passwordVerifier]
        );
        return String(result.insertId);
    },
    updatePresence: async (email, passwordVerifier) => {
        const [users] = await db.query(
            'SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND password_hash = ? LIMIT 1',
            [email, passwordVerifier],
        );
        if (!users[0]) return false;

        await db.query(
            `INSERT INTO user_presence (user_id, last_seen)
             VALUES (?, CURRENT_TIMESTAMP)
             ON DUPLICATE KEY UPDATE last_seen = CURRENT_TIMESTAMP`,
            [users[0].id],
        );
        return true;
    }
};
module.exports = UserModel;