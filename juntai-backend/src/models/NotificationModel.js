const db = require('../config/database');

const NotificationModel = {
    getState: async (accountId) => {
        const [rows] = await db.query(
            `SELECT notification.id, notification.recipient_id, notification.actor_id,
                    actor.name AS actor_name, notification.type, notification.title,
                    notification.message, notification.path, notification.created_at,
                    notification.read_at
             FROM notifications AS notification
             INNER JOIN users AS actor ON actor.id = notification.actor_id
             WHERE notification.recipient_id = ?
             ORDER BY notification.created_at DESC, notification.id DESC
             LIMIT 100`,
            [accountId],
        );
        return rows.map((row) => ({
            id: `global-notification:${row.id}`,
            recipientId: String(row.recipient_id),
            actorId: String(row.actor_id),
            actorName: row.actor_name,
            type: row.type,
            title: row.title,
            message: row.message,
            path: row.path,
            createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : new Date(row.created_at).toISOString(),
            time: new Date(row.created_at).toLocaleString('pt-BR', {
                day: '2-digit',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
            }),
            readAt: row.read_at
                ? (row.read_at instanceof Date ? row.read_at.toISOString() : new Date(row.read_at).toISOString())
                : null,
        }));
    },

    createForFriends: async ({ actorId, type, title, message, path, recipientId }) => {
        const [actorRows] = await db.query('SELECT name FROM users WHERE id = ? LIMIT 1', [actorId]);
        if (!actorRows[0]) return [];

        let recipientIds;
        if (recipientId) {
            const [friendRows] = await db.query(
                `SELECT id FROM friend_requests
                 WHERE user_low = LEAST(?, ?)
                   AND user_high = GREATEST(?, ?)
                   AND status = 'accepted'
                 LIMIT 1`,
                [actorId, recipientId, actorId, recipientId],
            );
            if (!friendRows[0]) return null;
            recipientIds = [String(recipientId)];
        } else {
            const [friends] = await db.query(
                `SELECT CASE
                    WHEN sender_id = ? THEN recipient_id
                    ELSE sender_id
                 END AS friend_id
                 FROM friend_requests
                 WHERE (sender_id = ? OR recipient_id = ?)
                   AND status = 'accepted'`,
                [actorId, actorId, actorId],
            );
            recipientIds = [...new Set(friends.map((friend) => String(friend.friend_id)))];
        }

        if (!recipientIds.length) return [];
        const values = recipientIds.map(() => '(?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)').join(', ');
        const parameters = recipientIds.flatMap((id) => [
            id,
            actorId,
            type,
            title,
            message,
            path,
        ]);
        await db.query(
            `INSERT INTO notifications
                (recipient_id, actor_id, type, title, message, path, created_at)
             VALUES ${values}`,
            parameters,
        );
        return recipientIds;
    },

    markRead: async (notificationId, accountId) => {
        const match = /^global-notification:(\d+)$/.exec(notificationId);
        if (!match) return false;
        const [result] = await db.query(
            `UPDATE notifications SET read_at = COALESCE(read_at, CURRENT_TIMESTAMP)
             WHERE id = ? AND recipient_id = ?`,
            [match[1], accountId],
        );
        if (result.affectedRows > 0) return true;
        const [rows] = await db.query(
            'SELECT id FROM notifications WHERE id = ? AND recipient_id = ? LIMIT 1',
            [match[1], accountId],
        );
        return Boolean(rows[0]);
    },

    markAllRead: async (accountId) => {
        await db.query(
            'UPDATE notifications SET read_at = CURRENT_TIMESTAMP WHERE recipient_id = ? AND read_at IS NULL',
            [accountId],
        );
    },
};

module.exports = NotificationModel;
