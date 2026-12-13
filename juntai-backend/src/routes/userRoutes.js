const express = require('express');
const router = express.Router();
const UserController = require('../controllers/UserController');

router.get('/users/suggestions', UserController.listarSugestoes);
router.post('/users', UserController.cadastrarUsuario);
router.post('/users/authenticate', UserController.autenticarUsuario);
router.post('/users/presence', UserController.atualizarPresenca);

module.exports = router;