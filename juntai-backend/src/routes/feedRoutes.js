const express = require('express');
const FeedController = require('../controllers/FeedController');

const router = express.Router();

router.post('/feed/state', FeedController.obterFeed);
router.post('/feed/posts', FeedController.publicar);
router.post('/feed/posts/delete', FeedController.excluir);

module.exports = router;
