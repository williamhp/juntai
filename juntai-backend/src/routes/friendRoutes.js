const express = require('express');
const router = express.Router();
const FriendController = require('../controllers/FriendController');

router.post('/friend-requests/state', FriendController.obterEstado);
router.post('/friend-requests', FriendController.enviarSolicitacao);
router.post('/friend-requests/notifications/read', FriendController.marcarNotificacaoLida);
router.post('/friend-requests/notifications/read-all', FriendController.marcarTodasNotificacoesLidas);
router.post('/friend-requests/:requestId/:action', (req, res, next) => {
    if (!['accept', 'decline'].includes(req.params.action)) {
        return res.status(404).json({ erro: 'Ação de solicitação não encontrada.' });
    }
    return FriendController.responderSolicitacao(req, res, next);
});

module.exports = router;
