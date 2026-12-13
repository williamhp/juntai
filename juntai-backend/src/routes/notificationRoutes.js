const express = require('express');
const router = express.Router();
const NotificationController = require('../controllers/NotificationController');

router.post('/notifications/state', NotificationController.obterEstado);
router.post('/notifications', NotificationController.criar);
router.post('/notifications/read', NotificationController.marcarLida);
router.post('/notifications/read-all', NotificationController.marcarTodasLidas);

module.exports = router;
