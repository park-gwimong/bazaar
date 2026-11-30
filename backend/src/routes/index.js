const express = require('express');
const createPublicRoutes = require('./public');
const createUserRoutes = require('./user');
const createAdminRoutes = require('./admin');
const { apiNotFound } = require('../middleware/errorHandler');

/** Mounts every API route under one router (served at /api). */
module.exports = (context) => {
    const router = express.Router();

    // API responses reflect live state and must never be cached.
    router.use((req, res, next) => {
        res.setHeader('Cache-Control', 'no-store');
        next();
    });

    router.use('/public', createPublicRoutes(context));
    router.use('/user', createUserRoutes(context));
    router.use('/admin', createAdminRoutes(context));
    router.use(apiNotFound);

    return router;
};
