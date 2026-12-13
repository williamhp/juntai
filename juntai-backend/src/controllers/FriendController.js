const FriendModel = require('../models/FriendModel');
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
        res.status(401).json({ erro: 'Não foi possível confirmar a conta para acessar as amizades.' });
        return null;
    }
    return accountId;
}

function parseRequestId(value) {
    const requestId = Number(value);
    return /^\d+$/.test(value)
        && Number.isSafeInteger(requestId)
        && requestId > 0
        && requestId <= 2147483647
        ? requestId
        : null;
}

function handleError(res, message, error) {
    console.error(`${message}:`, error.message);
    return res.status(500).json({ erro: message });
}

const FriendController = {
    obterEstado: async (req, res) => {
        try {
            const accountId = await authenticate(req, res);
            if (!accountId) return;
            const state = await FriendModel.getState(accountId);
            return res.status(200).json(state);
        } catch (error) {
            return handleError(res, 'Não foi possível carregar as solicitações de amizade.', error);
        }
    },

    enviarSolicitacao: async (req, res) => {
        try {
            const accountId = await authenticate(req, res);
            if (!accountId) return;
            const recipientId = parseRequestId(String(req.body?.recipientId ?? ''));
            if (!recipientId) {
                return res.status(400).json({ erro: 'O identificador do destinatário é inválido.' });
            }
            if (recipientId === Number(accountId)) {
                return res.status(400).json({ erro: 'Não é possível enviar uma solicitação para sua própria conta.' });
            }

            const result = await FriendModel.sendRequest(accountId, String(recipientId));
            if (result.status === 'not-found') {
                return res.status(404).json({ erro: 'A conta escolhida não foi encontrada.' });
            }
            return res.status(200).json(result);
        } catch (error) {
            return handleError(res, 'Não foi possível enviar a solicitação de amizade.', error);
        }
    },

    responderSolicitacao: async (req, res) => {
        try {
            const accountId = await authenticate(req, res);
            if (!accountId) return;
            const requestId = parseRequestId(req.params.requestId);
            if (!requestId) {
                return res.status(400).json({ erro: 'O identificador da solicitação é inválido.' });
            }
            const status = req.params.action === 'accept' ? 'accepted' : 'declined';
            const updated = await FriendModel.updateRequestStatus(requestId, accountId, status);
            if (!updated) {
                return res.status(404).json({ erro: 'Esta solicitação não está mais pendente.' });
            }
            return res.status(200).json({ status });
        } catch (error) {
            return handleError(res, 'Não foi possível atualizar a solicitação de amizade.', error);
        }
    },

    marcarNotificacaoLida: async (req, res) => {
        try {
            const accountId = await authenticate(req, res);
            if (!accountId) return;
            if (typeof req.body?.notificationId !== 'string') {
                return res.status(400).json({ erro: 'O identificador da notificação é inválido.' });
            }
            const updated = await FriendModel.markNotificationRead(req.body.notificationId, accountId);
            if (!updated) {
                return res.status(404).json({ erro: 'A notificação não foi encontrada.' });
            }
            return res.status(200).json({ status: 'read' });
        } catch (error) {
            return handleError(res, 'Não foi possível atualizar a notificação.', error);
        }
    },

    marcarTodasNotificacoesLidas: async (req, res) => {
        try {
            const accountId = await authenticate(req, res);
            if (!accountId) return;
            await FriendModel.markAllNotificationsRead(accountId);
            return res.status(200).json({ status: 'read' });
        } catch (error) {
            return handleError(res, 'Não foi possível atualizar as notificações.', error);
        }
    },
};

module.exports = FriendController;
