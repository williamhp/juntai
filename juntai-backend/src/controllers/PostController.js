const PostModel = require('../models/PostModel');

module.exports = {
    create: async (req, res) => {
        try {
            const { content } = req.body;
            const userId = req.userId; // Vem do middleware de autenticação
            
            const postId = await PostModel.create(userId, content);
            res.status(201).json({ message: 'Postado!', postId });
        } catch (error) {
            res.status(500).json({ error: 'Erro ao postar.' });
        }
    },
    getFeed: async (req, res) => {
        try {
            const posts = await PostModel.getAllFeed();
            res.json(posts);
        } catch (error) {
            res.status(500).json({ error: 'Erro ao carregar feed.' });
        }
    }
};