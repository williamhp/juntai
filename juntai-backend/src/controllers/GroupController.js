const GroupModel = require('../models/GroupModel');

module.exports = {
    create: async (req, res) => {
        try {
            const { name, description, category } = req.body;
            const creatorId = req.userId;
            const groupId = await GroupModel.create(name, description, category, creatorId);
            res.status(201).json({ message: 'Grupo criado!', groupId });
        } catch (error) {
            res.status(500).json({ error: 'Erro ao criar grupo.' });
        }
    },
    list: async (req, res) => {
        try {
            const groups = await GroupModel.getAll();
            res.json(groups);
        } catch (error) {
            res.status(500).json({ error: 'Erro ao listar grupos.' });
        }
    }
};