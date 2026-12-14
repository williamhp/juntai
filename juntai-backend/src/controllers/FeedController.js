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

function parseHeaderCredentials(req) {
    return parseCredentials({
        email: req.get('x-juntai-email'),
        passwordVerifier: req.get('x-juntai-verifier'),
    });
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

async function authenticateMediaRequest(req, res) {
    const credentials = parseHeaderCredentials(req);
    if (!credentials) {
        res.status(400).json({ erro: 'Os dados de autenticação enviados são inválidos.' });
        return null;
    }
    const accountId = await UserModel.getAuthenticatedUserId(
        credentials.email,
        credentials.passwordVerifier,
    );
    if (!accountId) {
        res.status(401).json({ erro: 'Não foi possível confirmar a conta para acessar a mídia.' });
        return null;
    }
    return accountId;
}

const allowedMimeTypes = {
    photo: new Set(['image/avif', 'image/bmp', 'image/gif', 'image/jpeg', 'image/png', 'image/webp']),
    video: new Set(['video/mp4', 'video/webm', 'video/quicktime']),
    music: new Set([
        'audio/aac',
        'audio/flac',
        'audio/mp4',
        'audio/mpeg',
        'audio/ogg',
        'audio/opus',
        'audio/wav',
        'audio/webm',
        'audio/x-wav',
    ]),
};

function parseAccountId(value) {
    const accountId = Number(value);
    return /^\d+$/.test(String(value))
        && Number.isSafeInteger(accountId)
        && accountId > 0
        && accountId <= 2147483647
        ? accountId
        : null;
}

function parseAttachments(value) {
    if (!Array.isArray(value) || value.length > 3) return null;
    const ids = new Set();
    const attachments = [];
    for (const attachment of value) {
        const id = typeof attachment?.id === 'string' ? attachment.id : '';
        const type = attachment?.type;
        const name = typeof attachment?.name === 'string' ? attachment.name.trim() : '';
        const mimeType = typeof attachment?.mimeType === 'string'
            ? attachment.mimeType.toLowerCase()
            : '';
        if (
            !/^[\w.:-]{1,80}$/.test(id)
            || ids.has(id)
            || !Object.prototype.hasOwnProperty.call(allowedMimeTypes, type)
            || !allowedMimeTypes[type].has(mimeType)
            || !name
            || name.length > 180
        ) {
            return null;
        }
        ids.add(id);
        attachments.push({ id, type, name, mimeType });
    }
    return attachments;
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
            const attachments = req.body?.attachments === undefined
                ? []
                : parseAttachments(req.body.attachments);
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
            if (!attachments) {
                return res.status(400).json({ erro: 'Os anexos da publicação são inválidos.' });
            }

            const post = await FeedModel.createPost(accountId, { clientId, content, mood, attachments });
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

    uploadMedia: async (req, res) => {
        try {
            const accountId = await authenticateMediaRequest(req, res);
            if (!accountId) return;
            const postId = req.params.postId;
            const attachmentId = req.params.attachmentId;
            const mimeType = typeof req.get('content-type') === 'string'
                ? req.get('content-type').toLowerCase()
                : '';
            if (
                !/^[\w.:-]{1,80}$/.test(postId)
                || !/^[\w.:-]{1,80}$/.test(attachmentId)
                || !Buffer.isBuffer(req.body)
                || !req.body.length
                || req.body.length > 10 * 1024 * 1024
            ) {
                return res.status(400).json({ erro: 'O arquivo enviado é inválido ou excede 10 MB.' });
            }
            const saved = await FeedModel.saveMedia(
                accountId,
                postId,
                attachmentId,
                mimeType,
                req.body,
            );
            if (!saved) {
                return res.status(404).json({ erro: 'O anexo não existe ou o tipo do arquivo não corresponde.' });
            }
            return res.status(200).json({ status: 'uploaded' });
        } catch (error) {
            return handleError(res, 'Não foi possível salvar o arquivo da publicação.', error);
        }
    },

    obterMidia: async (req, res) => {
        try {
            const accountId = await authenticateMediaRequest(req, res);
            if (!accountId) return;
            const authorId = parseAccountId(req.params.authorId);
            const { postId, attachmentId } = req.params;
            if (
                !authorId
                || !/^[\w.:-]{1,80}$/.test(postId)
                || !/^[\w.:-]{1,80}$/.test(attachmentId)
            ) {
                return res.status(400).json({ erro: 'O identificador do arquivo é inválido.' });
            }
            const media = await FeedModel.getMedia(accountId, authorId, postId, attachmentId);
            if (!media) {
                return res.status(404).json({ erro: 'O arquivo não existe ou você não pode visualizá-lo.' });
            }
            res.set('Content-Type', media.mime_type);
            res.set('X-Content-Type-Options', 'nosniff');
            res.set('Cache-Control', 'private, no-store');
            return res.status(200).send(media.media_data);
        } catch (error) {
            return handleError(res, 'Não foi possível carregar o arquivo da publicação.', error);
        }
    },
};

module.exports = FeedController;
