const express = require('express');
const FeedController = require('../controllers/FeedController');

const router = express.Router();

router.post('/feed/state', FeedController.obterFeed);
router.get('/feed/posts/:authorId/:postId/media/:attachmentId', FeedController.obterMidia);
router.post('/feed/posts', FeedController.publicar);
router.post('/feed/posts/delete', FeedController.excluir);
router.post(
    '/feed/media/:postId/:attachmentId',
    (req, res, next) => {
        express.raw({ type: ['image/*', 'video/*', 'audio/*'], limit: '10mb' })(req, res, (error) => {
            if (error) {
                const status = error.status === 413 ? 413 : 400;
                return res.status(status).json({
                    erro: status === 413
                        ? 'O arquivo excede o limite de 10 MB.'
                        : 'Não foi possível ler o arquivo enviado.',
                });
            }
            return next();
        });
    },
    FeedController.uploadMedia,
);

module.exports = router;
