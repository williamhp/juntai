const express = require('express');
const router = express.Router();
const UserController = require('../controllers/UserController');

router.get('/users/suggestions', UserController.listarSugestoes);
router.post('/users', UserController.cadastrarUsuario);

module.exports = router;