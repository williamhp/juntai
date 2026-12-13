const jwt = require('jsonwebtoken');

module.exports = (req, res, next) => {
    const token = req.headers.authorization?.split(' ')[1]; // Pega o token do Header
    if (!token) return res.status(401).json({ error: 'Acesso negado.' });

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'segredo_juntai');
        req.userId = decoded.id; // Salva o ID do usuário na requisição
        next();
    } catch (error) {
        res.status(401).json({ error: 'Token inválido.' });
    }
};