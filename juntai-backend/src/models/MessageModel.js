const db = require('../config/database');
const NotificationModel = require('./NotificationModel');

function formatMessage(row) {
    return {
        id: String(row.id),
        senderId: String(row.sender_id),
        recipientId: String(row.recipient_id),
        text: row.message_text,
        sentAt: row.created_at instanceof Date ? row.created_at.toISOString() : new Date(row.created_at).toISOString(),
        time: new Date(row.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        readAt: row.read_at
            ? (row.read_at instanceof Date ? row.read_at.toISOString() : new Date(row.read_at).toISOString())
            : null,
    };
}

const MessageModel = {
    getState: async (accountId) => {
        const [contacts] = await db.query(
            `SELECT DISTINCT users.id, users.name, users.email
             FROM friend_requests AS friendship
             INNER JOIN users ON users.id = CASE
                 WHEN friendship.sender_id = ? THEN friendship.recipient_id
                 ELSE friendship.sender_id
             END
             WHERE (friendship.sender_id = ? OR friendship.recipient_id = ?)
               AND friendship.status = 'accepted'
             ORDER BY users.name`,
            [accountId, accountId, accountId],
        );
        const [messages] = await db.query(
            `SELECT id, sender_id, recipient_id, message_text, created_at, read_at
             FROM direct_messages
             WHERE sender_id = ? OR recipient_id = ?
             ORDER BY created_at ASC, id ASC`,
            [accountId, accountId],
        );
        return {
            accountId,
            contacts: contacts.map((contact) => ({
                id: String(contact.id),
                name: contact.name,
                email: contact.email,
            })),
            messages: messages.map(formatMessage),
        };
    },

    send: async (senderId, recipientId, text) => {
        const [friendships] = await db.query(
            `SELECT id FROM friend_requests
             WHERE user_low = LEAST(?, ?)
               AND user_high = GREATEST(?, ?)
               AND status = 'accepted'
             LIMIT 1`,
            [senderId, recipientId, senderId, recipientId],
        );
        if (!friendships[0]) return null;

        const [result] = await db.query(
            `INSERT INTO direct_messages (sender_id, recipient_id, message_text)
             VALUES (?, ?, ?)`,
            [senderId, recipientId, text],
        );
        const [rows] = await db.query(
            `SELECT id, sender_id, recipient_id, message_text, created_at, read_at
             FROM direct_messages WHERE id = ? LIMIT 1`,
            [result.insertId],
        );
        await NotificationModel.createForFriends({
            actorId: senderId,
            recipientId,
            type: 'message',
            title: 'Nova mensagem',
            message: 'Você recebeu uma nova mensagem.',
            path: '/mensagens',
        });
        return formatMessage(rows[0]);
    },

    markConversationRead: async (accountId, otherAccountId) => {
        await db.query(
            `UPDATE direct_messages SET read_at = CURRENT_TIMESTAMP
             WHERE sender_id = ? AND recipient_id = ? AND read_at IS NULL`,
            [otherAccountId, accountId],
        );
    },
};

module.exports = MessageModel;
