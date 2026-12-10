
const router = require('express').Router();
const auth = require('../middleware/auth');
const reportsController = require('../controllers/reports.controller');

router.get('/dashboard', auth, reportsController.dashboard);

module.exports = router;
