const db = require('../config/database');

function toIsoString(value) {
    return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function formatTime(value) {
    return new Date(value).toLocaleString('pt-BR', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
    });
}

const FriendModel = {
    getState: async (accountId) => {
        const [rows] = await db.query(
            `SELECT request.id, request.sender_id, request.recipient_id, request.status,
                    request.created_at, request.updated_at,
                    request.recipient_read_at, request.sender_read_at,
                    sender.name AS sender_name, recipient.name AS recipient_name
             FROM friend_requests AS request
             INNER JOIN users AS sender ON sender.id = request.sender_id
             INNER JOIN users AS recipient ON recipient.id = request.recipient_id
             WHERE (request.sender_id = ? OR request.recipient_id = ?)
               AND request.status IN ('pending', 'accepted')
             ORDER BY request.updated_at DESC, request.id DESC`,
            [accountId, accountId],
        );

        const requests = [];
        const friendships = [];
        const notifications = [];
        for (const row of rows) {
            const id = String(row.id);
            const senderId = String(row.sender_id);
            const recipientId = String(row.recipient_id);
            const createdAt = toIsoString(row.created_at);
            const updatedAt = toIsoString(row.updated_at);

            if (row.status === 'accepted') {
                friendships.push({
                    members: [senderId, recipientId].sort(),
                    createdAt: updatedAt,
                });
                if (senderId === accountId) {
                    notifications.push({
                        id: `friend-accepted:${id}`,
                        recipientId: accountId,
                        actorId: recipientId,
                        actorName: row.recipient_name,
                        type: 'friend',
                        title: 'Solicitação aceita',
                        message: `${row.recipient_name} aceitou sua solicitação de amizade.`,
                        path: '/amigos',
                        createdAt: updatedAt,
                        time: formatTime(updatedAt),
                        readAt: row.sender_read_at ? toIsoString(row.sender_read_at) : null,
                    });
                }
                continue;
            }

            requests.push({
                id,
                fromId: senderId,
                toId: recipientId,
                status: row.status,
                createdAt,
                updatedAt,
            });
            if (recipientId === accountId) {
                notifications.push({
                    id: `friend-request:${id}`,
                    recipientId: accountId,
                    actorId: senderId,
                    actorName: row.sender_name,
                    type: 'friend',
                    title: 'Nova solicitação de amizade',
                    message: `${row.sender_name} quer adicionar você como amigo.`,
                    path: '/amigos',
                    createdAt,
                    time: formatTime(createdAt),
                    readAt: row.recipient_read_at ? toIsoString(row.recipient_read_at) : null,
                });
            }
        }

        return { accountId, requests, friendships, notifications };
    },

    sendRequest: async (senderId, recipientId) => {
        const lowId = Math.min(Number(senderId), Number(recipientId));
        const highId = Math.max(Number(senderId), Number(recipientId));
        const [recipients] = await db.query('SELECT id FROM users WHERE id = ? LIMIT 1', [recipientId]);
        if (!recipients[0]) return { status: 'not-found', request: null };

        await db.query(
            `INSERT INTO friend_requests
                (user_low, user_high, sender_id, recipient_id, status, created_at, updated_at)
             VALUES (?, ?, ?, ?, 'pending', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
             ON DUPLICATE KEY UPDATE
                sender_id = IF(status = 'declined', VALUES(sender_id), sender_id),
                recipient_id = IF(status = 'declined', VALUES(recipient_id), recipient_id),
                created_at = IF(status = 'declined', CURRENT_TIMESTAMP, created_at),
                updated_at = IF(status = 'declined', CURRENT_TIMESTAMP, updated_at),
                recipient_read_at = IF(status = 'declined', NULL, recipient_read_at),
                sender_read_at = IF(status = 'declined', NULL, sender_read_at),
                status = IF(status = 'declined', 'pending', status)`,
            [lowId, highId, senderId, recipientId],
        );
        const [rows] = await db.query(
            `SELECT id, sender_id, recipient_id, status, created_at, updated_at
             FROM friend_requests WHERE user_low = ? AND user_high = ? LIMIT 1`,
            [lowId, highId],
        );
        const row = rows[0];
        const request = {
            id: String(row.id),
            fromId: String(row.sender_id),
            toId: String(row.recipient_id),
            status: row.status,
            createdAt: toIsoString(row.created_at),
            updatedAt: toIsoString(row.updated_at),
        };
        if (row.status === 'accepted') return { status: 'friends', request };
        return {
            status: String(row.sender_id) === senderId ? 'sent' : 'incoming',
            request,
        };
    },

    updateRequestStatus: async (requestId, accountId, status) => {
        const ownerColumn = status === 'accepted' || status === 'declined'
            ? 'recipient_id'
            : null;
        if (!ownerColumn) throw new Error('Invalid friend request status.');

        const [result] = await db.query(
            `UPDATE friend_requests
             SET status = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ? AND ${ownerColumn} = ? AND status = 'pending'`,
            [status, requestId, accountId],
        );
        return result.affectedRows > 0;
    },

    markNotificationRead: async (notificationId, accountId) => {
        const match = /^friend-(request|accepted):(\d+)$/.exec(notificationId);
        if (!match) return false;

        const isRequest = match[1] === 'request';
        const status = isRequest ? 'pending' : 'accepted';
        const ownerColumn = isRequest ? 'recipient_id' : 'sender_id';
        const readColumn = isRequest ? 'recipient_read_at' : 'sender_read_at';
        const [result] = await db.query(
            `UPDATE friend_requests SET ${readColumn} = COALESCE(${readColumn}, CURRENT_TIMESTAMP)
             WHERE id = ? AND ${ownerColumn} = ? AND status = ?`,
            [match[2], accountId, status],
        );
        if (result.affectedRows > 0) return true;
        const [rows] = await db.query(
            `SELECT id FROM friend_requests
             WHERE id = ? AND ${ownerColumn} = ? AND status = ?`,
            [match[2], accountId, status],
        );
        return Boolean(rows[0]);
    },

    markAllNotificationsRead: async (accountId) => {
        await db.query(
            `UPDATE friend_requests SET recipient_read_at = CURRENT_TIMESTAMP
             WHERE recipient_id = ? AND status = 'pending' AND recipient_read_at IS NULL`,
            [accountId],
        );
        await db.query(
            `UPDATE friend_requests SET sender_read_at = CURRENT_TIMESTAMP
             WHERE sender_id = ? AND status = 'accepted' AND sender_read_at IS NULL`,
            [accountId],
        );
    },
};

module.exports = FriendModel;
