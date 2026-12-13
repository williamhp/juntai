const NotificationModel = require('../models/NotificationModel');
const UserModel = require('../models/UserModel');

const allowedTypes = new Set(['post', 'reaction', 'video', 'music']);
const allowedPaths = new Set(['/feed', '/amigos', '/mensagens', '/videos', '/musicas', '/comunidades']);

function parseCredentials(body) {
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const passwordVerifier = typeof body?.passwordVerifier === 'string' ? body.passwordVerifier : '';
    if (
        email.length > 150
        || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        || !/^pbkdf2\$120000\$sha256\$[a-f\d]{32}\$[a-f\d]{64}$/i.test(passwordVerifier)
    ) {
        return null;
    }
    return { email, passwordVerifier };
}

async function authenticate(req, res) {
    const credentials = parseCredentials(req.body);
    if (!credentials) {
        res.status(400).json({ erro: 'Os dados de autenticação enviados são inválidos.' });
        return null;
    }
    const accountId = await UserModel.getAuthenticatedUserId(
        credentials.email,
        credentials.passwordVerifier,
    );
    if (!accountId) {
        res.status(401).json({ erro: 'Não foi possível confirmar a conta para acessar as notificações.' });
        return null;
    }
    return accountId;
}

function handleError(res, message, error) {
    console.error(`${message}:`, error.message);
    return res.status(500).json({ erro: message });
}

const NotificationController = {
    obterEstado: async (req, res) => {
        try {
            const accountId = await authenticate(req, res);
            if (!accountId) return;
            return res.status(200).json({ notifications: await NotificationModel.getState(accountId) });
        } catch (error) {
            return handleError(res, 'Não foi possível carregar as notificações.', error);
        }
    },

    criar: async (req, res) => {
        try {
            const actorId = await authenticate(req, res);
            if (!actorId) return;
            const { type, title, message, path } = req.body || {};
            const recipientId = req.body?.recipientId === undefined
                ? null
                : String(req.body.recipientId);
            if (
                !allowedTypes.has(type)
                || typeof title !== 'string'
                || !title.trim()
                || title.length > 100
                || typeof message !== 'string'
                || !message.trim()
                || message.length > 500
                || !allowedPaths.has(path)
            ) {
                return res.status(400).json({ erro: 'Os dados da notificação são inválidos.' });
            }
            if (recipientId && (
                !/^\d+$/.test(recipientId)
                || !Number.isSafeInteger(Number(recipientId))
                || Number(recipientId) < 1
                || Number(recipientId) > 2147483647
                || recipientId === actorId
            )) {
                return res.status(400).json({ erro: 'O destinatário da notificação é inválido.' });
            }

            const recipients = await NotificationModel.createForFriends({
                actorId,
                type,
                title: title.trim(),
                message: message.trim(),
                path,
                recipientId,
            });
            if (recipients === null) {
                return res.status(403).json({ erro: 'Notificações só podem ser enviadas a amigos aceitos.' });
            }
            return res.status(201).json({ sent: recipients.length });
        } catch (error) {
            return handleError(res, 'Não foi possível enviar a notificação.', error);
        }
    },

    marcarLida: async (req, res) => {
        try {
            const accountId = await authenticate(req, res);
            if (!accountId) return;
            if (typeof req.body?.notificationId !== 'string') {
                return res.status(400).json({ erro: 'O identificador da notificação é inválido.' });
            }
            const updated = await NotificationModel.markRead(req.body.notificationId, accountId);
            if (!updated) return res.status(404).json({ erro: 'A notificação não foi encontrada.' });
            return res.status(200).json({ status: 'read' });
        } catch (error) {
            return handleError(res, 'Não foi possível atualizar a notificação.', error);
        }
    },

    marcarTodasLidas: async (req, res) => {
        try {
            const accountId = await authenticate(req, res);
            if (!accountId) return;
            await NotificationModel.markAllRead(accountId);
            return res.status(200).json({ status: 'read' });
        } catch (error) {
            return handleError(res, 'Não foi possível atualizar as notificações.', error);
        }
    },
};

module.exports = NotificationController;
