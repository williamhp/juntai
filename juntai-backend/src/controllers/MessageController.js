const MessageModel = require('../models/MessageModel');
const UserModel = require('../models/UserModel');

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
        res.status(401).json({ erro: 'Não foi possível confirmar a conta para acessar as mensagens.' });
        return null;
    }
    return accountId;
}

function parseAccountId(value) {
    const accountId = Number(value);
    return /^\d+$/.test(String(value))
        && Number.isSafeInteger(accountId)
        && accountId > 0
        && accountId <= 2147483647
        ? accountId
        : null;
}

function handleError(res, message, error) {
    console.error(`${message}:`, error.message);
    return res.status(500).json({ erro: message });
}

const MessageController = {
    obterEstado: async (req, res) => {
        try {
            const accountId = await authenticate(req, res);
            if (!accountId) return;
            return res.status(200).json(await MessageModel.getState(accountId));
        } catch (error) {
            return handleError(res, 'Não foi possível carregar as conversas.', error);
        }
    },

    enviar: async (req, res) => {
        try {
            const accountId = await authenticate(req, res);
            if (!accountId) return;
            const recipientId = parseAccountId(req.body?.recipientId);
            const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
            if (!recipientId || recipientId === Number(accountId)) {
                return res.status(400).json({ erro: 'O destinatário da mensagem é inválido.' });
            }
            if (!text || text.length > 2000) {
                return res.status(400).json({ erro: 'A mensagem deve ter entre 1 e 2000 caracteres.' });
            }

            const message = await MessageModel.send(accountId, String(recipientId), text);
            if (!message) {
                return res.status(403).json({ erro: 'Você só pode enviar mensagens para amigos aceitos.' });
            }
            return res.status(201).json({ message });
        } catch (error) {
            return handleError(res, 'Não foi possível enviar a mensagem.', error);
        }
    },

    marcarLidas: async (req, res) => {
        try {
            const accountId = await authenticate(req, res);
            if (!accountId) return;
            const otherAccountId = parseAccountId(req.body?.otherAccountId);
            if (!otherAccountId || otherAccountId === Number(accountId)) {
                return res.status(400).json({ erro: 'A conversa selecionada é inválida.' });
            }
            await MessageModel.markConversationRead(accountId, String(otherAccountId));
            return res.status(200).json({ status: 'read' });
        } catch (error) {
            return handleError(res, 'Não foi possível marcar as mensagens como lidas.', error);
        }
    },
};

module.exports = MessageController;
