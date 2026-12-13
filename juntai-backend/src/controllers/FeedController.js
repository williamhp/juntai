const FeedModel = require('../models/FeedModel');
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
        res.status(401).json({ erro: 'Não foi possível confirmar a conta para acessar o Feed.' });
        return null;
    }
    return accountId;
}

function handleError(res, message, error) {
    console.error(`${message}:`, error.message);
    return res.status(500).json({ erro: message });
}

const FeedController = {
    obterFeed: async (req, res) => {
        try {
            const accountId = await authenticate(req, res);
            if (!accountId) return;
            return res.status(200).json({
                accountId,
                posts: await FeedModel.getFeed(accountId),
            });
        } catch (error) {
            return handleError(res, 'Não foi possível carregar o Feed.', error);
        }
    },

    publicar: async (req, res) => {
        try {
            const accountId = await authenticate(req, res);
            if (!accountId) return;
            const clientId = typeof req.body?.clientId === 'string' ? req.body.clientId : '';
            const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
            const rawMood = req.body?.mood;
            const mood = rawMood === null || rawMood === undefined
                ? null
                : typeof rawMood.emoji === 'string'
                    && rawMood.emoji.length <= 16
                    && typeof rawMood.label === 'string'
                    && rawMood.label.trim().length > 0
                    && rawMood.label.length <= 50
                    ? { emoji: rawMood.emoji, label: rawMood.label.trim() }
                    : undefined;

            if (!/^[\w.:-]{1,80}$/.test(clientId)) {
                return res.status(400).json({ erro: 'O identificador da publicação é inválido.' });
            }
            if (content.length > 2000 || (!content && !mood)) {
                return res.status(400).json({ erro: 'A publicação deve ter até 2000 caracteres ou um humor válido.' });
            }
            if (mood === undefined) {
                return res.status(400).json({ erro: 'O humor da publicação é inválido.' });
            }

            const post = await FeedModel.createPost(accountId, { clientId, content, mood });
            return res.status(201).json({ post });
        } catch (error) {
            return handleError(res, 'Não foi possível publicar no Feed.', error);
        }
    },

    excluir: async (req, res) => {
        try {
            const accountId = await authenticate(req, res);
            if (!accountId) return;
            const clientId = typeof req.body?.clientId === 'string' ? req.body.clientId : '';
            if (!/^[\w.:-]{1,80}$/.test(clientId)) {
                return res.status(400).json({ erro: 'O identificador da publicação é inválido.' });
            }
            await FeedModel.deletePost(accountId, clientId);
            return res.status(200).json({ status: 'deleted' });
        } catch (error) {
            return handleError(res, 'Não foi possível excluir a publicação do Feed.', error);
        }
    },
};

module.exports = FeedController;
