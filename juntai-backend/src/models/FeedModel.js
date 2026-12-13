const db = require('../config/database');

function toIsoString(value) {
    return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapPost(row) {
    return {
        id: row.client_id,
        ownerId: String(row.author_id),
        author: row.author_name,
        email: row.author_email,
        content: row.content,
        createdAt: toIsoString(row.created_at),
        mood: row.mood_emoji && row.mood_label
            ? { emoji: row.mood_emoji, label: row.mood_label }
            : null,
        sourceType: 'friend',
        sourceName: 'Amigos',
    };
}

const FeedModel = {
    getFeed: async (accountId) => {
        const [rows] = await db.query(
            `SELECT post.client_id, post.author_id, post.content,
                    post.mood_emoji, post.mood_label, post.created_at,
                    author.name AS author_name, author.email AS author_email
             FROM feed_posts AS post
             INNER JOIN users AS author ON author.id = post.author_id
             LEFT JOIN friend_requests AS friendship
               ON friendship.status = 'accepted'
              AND (
                  (friendship.sender_id = ? AND friendship.recipient_id = post.author_id)
                  OR (friendship.recipient_id = ? AND friendship.sender_id = post.author_id)
              )
             WHERE post.author_id = ? OR friendship.id IS NOT NULL
             ORDER BY post.created_at DESC, post.author_id DESC, post.client_id DESC`,
            [accountId, accountId, accountId],
        );
        return rows.map(mapPost);
    },

    createPost: async (authorId, { clientId, content, mood }) => {
        await db.query(
            `INSERT INTO feed_posts
                (author_id, client_id, content, mood_emoji, mood_label)
             VALUES (?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE client_id = VALUES(client_id)`,
            [authorId, clientId, content, mood?.emoji || null, mood?.label || null],
        );
        const [rows] = await db.query(
            `SELECT post.client_id, post.author_id, post.content,
                    post.mood_emoji, post.mood_label, post.created_at,
                    author.name AS author_name, author.email AS author_email
             FROM feed_posts AS post
             INNER JOIN users AS author ON author.id = post.author_id
             WHERE post.author_id = ? AND post.client_id = ?
             LIMIT 1`,
            [authorId, clientId],
        );
        if (!rows[0]) throw new Error('The saved feed post could not be loaded.');
        return mapPost(rows[0]);
    },

    deletePost: async (authorId, clientId) => {
        const [result] = await db.query(
            'DELETE FROM feed_posts WHERE author_id = ? AND client_id = ?',
            [authorId, clientId],
        );
        return result.affectedRows > 0;
    },
};

module.exports = FeedModel;
