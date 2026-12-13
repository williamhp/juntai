const express = require('express');
const router = express.Router();
const GroupController = require('../controllers/GroupController');
const authMiddleware = require('../middlewares/authMiddleware');

router.get('/', GroupController.list);
router.post('/', authMiddleware, GroupController.create);

module.exports = router;