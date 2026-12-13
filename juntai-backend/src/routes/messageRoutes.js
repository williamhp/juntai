const express = require('express');
const router = express.Router();
const MessageController = require('../controllers/MessageController');

router.post('/messages/state', MessageController.obterEstado);
router.post('/messages', MessageController.enviar);
router.post('/messages/read', MessageController.marcarLidas);

module.exports = router;
