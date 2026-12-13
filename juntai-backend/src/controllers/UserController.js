const UserModel = require('../models/UserModel');

function parseRegistration(body) {
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const salt = typeof body?.salt === 'string' ? body.salt : '';
    const passwordHash = typeof body?.passwordHash === 'string' ? body.passwordHash : '';

    if (!name || name.length > 100) {
        return { error: 'Informe um nome com até 100 caracteres.' };
    }
    if (email.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return { error: 'Informe um endereço de e-mail válido.' };
    }
    if (!/^[a-f\d]{32}$/i.test(salt) || !/^[a-f\d]{64}$/i.test(passwordHash)) {
        return { error: 'Os dados de autenticação enviados são inválidos.' };
    }

    return {
        name,
        email,
        passwordVerifier: `pbkdf2$120000$sha256$${salt}$${passwordHash}`,
    };
}

const UserController = {
    listarSugestoes: async (req, res) => {
        const excludeId = req.query.excludeId;
        const excludeEmail = req.query.excludeEmail;
        const numericExcludeId = excludeId === undefined ? null : Number(excludeId);
        if (excludeId !== undefined && (
            !/^\d+$/.test(excludeId)
            || !Number.isSafeInteger(numericExcludeId)
            || numericExcludeId < 1
            || numericExcludeId > 2147483647
        )) {
            return res.status(400).json({ erro: 'O identificador da conta é inválido.' });
        }
        if (excludeEmail !== undefined && (
            typeof excludeEmail !== 'string'
            || excludeEmail.length > 150
            || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(excludeEmail)
        )) {
            return res.status(400).json({ erro: 'O e-mail da conta é inválido.' });
        }

        try {
            const users = await UserModel.getSuggestedUsers(numericExcludeId, excludeEmail);
            return res.status(200).json({ accounts: users });
        } catch (error) {
            console.error('Não foi possível carregar sugestões de usuários:', error.message);
            return res.status(500).json({ erro: 'Não foi possível carregar as sugestões de usuários.' });
        }
    },

    cadastrarUsuario: async (req, res) => {
        const registration = parseRegistration(req.body);
        if (registration.error) {
            return res.status(400).json({ erro: registration.error });
        }

        try {
            const id = await UserModel.createUser(
                registration.name,
                registration.email,
                registration.passwordVerifier,
            );
            return res.status(201).json({
                account: { id, name: registration.name },
            });
        } catch (error) {
            if (error.code === 'ER_DUP_ENTRY' || error.errno === 1062) {
                return res.status(409).json({ erro: 'Já existe uma conta cadastrada com este e-mail.' });
            }
            console.error('Não foi possível cadastrar a conta:', error.message);
            return res.status(500).json({ erro: 'Não foi possível cadastrar a conta.' });
        }
    },

    autenticarUsuario: async (req, res) => {
        const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        const password = typeof req.body?.password === 'string' ? req.body.password : '';
        if (
            email.length > 150
            || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
            || !password
            || password.length > 1024
        ) {
            return res.status(400).json({ erro: 'Informe um e-mail e uma senha válidos.' });
        }

        try {
            const account = await UserModel.authenticateUser(email, password);
            if (!account) {
                return res.status(401).json({ erro: 'E-mail ou senha inválidos.' });
            }
            return res.status(200).json({ account });
        } catch (error) {
            console.error('Não foi possível autenticar a conta:', error.message);
            return res.status(500).json({ erro: 'Não foi possível autenticar a conta.' });
        }
    },

    atualizarPresenca: async (req, res) => {
        const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        const passwordVerifier = typeof req.body?.passwordVerifier === 'string'
            ? req.body.passwordVerifier
            : '';
        if (
            email.length > 150
            || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
            || !/^pbkdf2\$120000\$sha256\$[a-f\d]{32}\$[a-f\d]{64}$/i.test(passwordVerifier)
        ) {
            return res.status(400).json({ erro: 'Os dados de autenticação enviados são inválidos.' });
        }

        try {
            const updated = await UserModel.updatePresence(email, passwordVerifier);
            if (!updated) {
                return res.status(401).json({ erro: 'Não foi possível confirmar a conta para atualizar a presença.' });
            }
            return res.status(200).json({ status: 'online' });
        } catch (error) {
            console.error('Não foi possível atualizar a presença do usuário:', error.message);
            return res.status(500).json({ erro: 'Não foi possível atualizar sua presença.' });
        }
    },
};

module.exports = UserController;
