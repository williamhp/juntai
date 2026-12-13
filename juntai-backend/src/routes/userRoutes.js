const express = require('express');
const router = express.Router();
const UserController = require('../controllers/UserController');

router.get('/users', UserController.listarUsuarios);
router.post('/users', UserController.cadastrarUsuario);

module.exports = router;