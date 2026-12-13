const db = require('../config/database');

const UserModel = {
    getAllUsers: async () => {
        const [rows] = await db.query('SELECT id, name, email, course FROM users');
        return rows;
    },
    createUser: async (name, email, passwordHash) => {
        const [result] = await db.query(
            'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)', 
            [name, email, passwordHash]
        );
        return result.insertId;
    }
};
module.exports = UserModel;