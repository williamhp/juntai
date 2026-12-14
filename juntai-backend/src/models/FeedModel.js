const db = require('../config/database');

function toIsoString(value) {
    return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapPosts(rows) {
    const posts = new Map();
    for (const row of rows) {
        const key = `${row.author_id}:${row.client_id}`;
        let post = posts.get(key);
        if (!post) {
            post = {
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
                attachments: [],
            };
            posts.set(key, post);
        }
        if (row.attachment_id) {
            post.attachments.push({
                id: row.attachment_id,
                type: row.attachment_type,
                name: row.attachment_name,
                mimeType: row.attachment_mime_type,
            });
        }
    }
    return [...posts.values()];
}

const postSelect = `
    SELECT post.client_id, post.author_id, post.content,
           post.mood_emoji, post.mood_label, post.created_at,
           author.name AS author_name, author.email AS author_email,
           attachment.attachment_id, attachment.type AS attachment_type,
           attachment.name AS attachment_name,
           attachment.mime_type AS attachment_mime_type
    FROM feed_posts AS post
    INNER JOIN users AS author ON author.id = post.author_id
    LEFT JOIN feed_post_attachments AS attachment
      ON attachment.author_id = post.author_id
     AND attachment.post_client_id = post.client_id
     AND attachment.uploaded = 1
`;

const FeedModel = {
    getFeed: async (accountId) => {
        const [rows] = await db.query(
            `${postSelect}
             LEFT JOIN friend_requests AS friendship
               ON friendship.status = 'accepted'
              AND (
                  (friendship.sender_id = ? AND friendship.recipient_id = post.author_id)
                  OR (friendship.recipient_id = ? AND friendship.sender_id = post.author_id)
              )
             WHERE (post.author_id = ? OR friendship.id IS NOT NULL)
               AND (
                   post.author_id = ?
                   OR NOT EXISTS (
                       SELECT 1 FROM feed_post_attachments AS pending
                       WHERE pending.author_id = post.author_id
                         AND pending.post_client_id = post.client_id
                         AND pending.uploaded = 0
                   )
               )
             ORDER BY post.created_at DESC, post.author_id DESC, post.client_id DESC`,
            [accountId, accountId, accountId, accountId],
        );
        return mapPosts(rows);
    },

    createPost: async (authorId, { clientId, content, mood, attachments }) => {
        const connection = await db.getConnection();
        try {
            await connection.beginTransaction();
            await connection.query(
                `INSERT INTO feed_posts
                    (author_id, client_id, content, mood_emoji, mood_label)
                 VALUES (?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                    content = VALUES(content),
                    mood_emoji = VALUES(mood_emoji),
                    mood_label = VALUES(mood_label)`,
                [authorId, clientId, content, mood?.emoji || null, mood?.label || null],
            );
            for (const attachment of attachments) {
                await connection.query(
                    `INSERT INTO feed_post_attachments
                        (author_id, post_client_id, attachment_id, type, name, mime_type)
                     VALUES (?, ?, ?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE
                        type = VALUES(type),
                        name = VALUES(name),
                        mime_type = VALUES(mime_type)`,
                    [
                        authorId,
                        clientId,
                        attachment.id,
                        attachment.type,
                        attachment.name,
                        attachment.mimeType,
                    ],
                );
            }
            await connection.commit();
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
        return FeedModel.getPost(authorId, clientId);
    },

    getPost: async (authorId, clientId) => {
        const [rows] = await db.query(
            `SELECT post.client_id, post.author_id, post.content,
                    post.mood_emoji, post.mood_label, post.created_at,
                    author.name AS author_name, author.email AS author_email,
                    attachment.attachment_id, attachment.type AS attachment_type,
                    attachment.name AS attachment_name,
                    attachment.mime_type AS attachment_mime_type
             FROM feed_posts AS post
             INNER JOIN users AS author ON author.id = post.author_id
             LEFT JOIN feed_post_attachments AS attachment
               ON attachment.author_id = post.author_id
              AND attachment.post_client_id = post.client_id
             WHERE post.author_id = ? AND post.client_id = ?
             ORDER BY attachment.attachment_id`,
            [authorId, clientId],
        );
        return mapPosts(rows)[0] || null;
    },

    saveMedia: async (authorId, postId, attachmentId, mimeType, mediaData) => {
        const connection = await db.getConnection();
        try {
            await connection.beginTransaction();
            const [attachments] = await connection.query(
                `SELECT mime_type FROM feed_post_attachments
                 WHERE author_id = ? AND post_client_id = ? AND attachment_id = ?
                 LIMIT 1`,
                [authorId, postId, attachmentId],
            );
            if (!attachments[0] || attachments[0].mime_type !== mimeType) {
                await connection.rollback();
                return false;
            }
            await connection.query(
                `INSERT INTO feed_media
                    (author_id, post_client_id, attachment_id, media_data)
                 VALUES (?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE media_data = VALUES(media_data)`,
                [authorId, postId, attachmentId, mediaData],
            );
            await connection.query(
                `UPDATE feed_post_attachments SET uploaded = 1
                 WHERE author_id = ? AND post_client_id = ? AND attachment_id = ?`,
                [authorId, postId, attachmentId],
            );
            await connection.commit();
            return true;
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },

    getMedia: async (viewerId, authorId, postId, attachmentId) => {
        const [rows] = await db.query(
            `SELECT media.media_data, attachment.mime_type
             FROM feed_media AS media
             INNER JOIN feed_posts AS post
               ON post.author_id = media.author_id
              AND post.client_id = media.post_client_id
             INNER JOIN feed_post_attachments AS attachment
               ON attachment.author_id = media.author_id
              AND attachment.post_client_id = media.post_client_id
              AND attachment.attachment_id = media.attachment_id
             LEFT JOIN friend_requests AS friendship
               ON friendship.status = 'accepted'
              AND (
                  (friendship.sender_id = ? AND friendship.recipient_id = post.author_id)
                  OR (friendship.recipient_id = ? AND friendship.sender_id = post.author_id)
              )
             WHERE media.author_id = ?
               AND media.post_client_id = ?
               AND media.attachment_id = ?
               AND attachment.uploaded = 1
               AND (post.author_id = ? OR friendship.id IS NOT NULL)
             LIMIT 1`,
            [viewerId, viewerId, authorId, postId, attachmentId, viewerId],
        );
        return rows[0] || null;
    },

    deletePost: async (authorId, clientId) => {
        const connection = await db.getConnection();
        try {
            await connection.beginTransaction();
            await connection.query(
                'DELETE FROM feed_media WHERE author_id = ? AND post_client_id = ?',
                [authorId, clientId],
            );
            await connection.query(
                'DELETE FROM feed_post_attachments WHERE author_id = ? AND post_client_id = ?',
                [authorId, clientId],
            );
            await connection.query(
                'DELETE FROM feed_posts WHERE author_id = ? AND client_id = ?',
                [authorId, clientId],
            );
            await connection.commit();
            return true;
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },
};

module.exports = FeedModel;
