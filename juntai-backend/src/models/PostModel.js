const db = require('../config/database');

module.exports = {
    create: async (userId, content) => {
        const [result] = await db.query(
            'INSERT INTO posts (user_id, content) VALUES (?, ?)',
            [userId, content]
        );
        return result.insertId;
    },
    getAllFeed: async () => {
        // Junta a tabela de posts com a de usuários para pegar o nome de quem postou
        const [rows] = await db.query(`
            SELECT p.id, p.content, p.created_at, u.name AS author_name, u.avatar_url 
            FROM posts p 
            JOIN users u ON p.user_id = u.id 
            ORDER BY p.created_at DESC
        `);
        return rows;
    }
};