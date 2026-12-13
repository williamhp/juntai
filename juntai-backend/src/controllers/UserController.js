const UserModel = require('../models/UserModel');

const UserController = {
    listarUsuarios: async (req, res) => {
        try {
            const users = await UserModel.getAllUsers();
            res.status(200).json(users); // 200 = OK
        } catch (error) {
            res.status(500).json({ erro: 'Erro ao buscar usuários', detalhe: error.message });
        }
    },
    cadastrarUsuario: async (req, res) => {
        const { name, email, password } = req.body;
        try {
            // Aqui você faria o hash da senha antes de salvar
            await UserModel.createUser(name, email, password);
            res.status(201).json({ mensagem: 'Usuário criado com sucesso!' }); // 201 = Criado
        } catch (error) {
            res.status(400).json({ erro: 'Erro ao criar usuário', detalhe: error.message });
        }
    }
};
module.exports = UserController;