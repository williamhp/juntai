const express = require('express');
const router = express.Router();
const PostController = require('../controllers/PostController');
const authMiddleware = require('../middlewares/authMiddleware');

router.get('/', PostController.getFeed);
router.post('/', authMiddleware, PostController.create); // Exige login para postar

module.exports = router;