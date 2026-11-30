const { loadConfig } = require('./config');
const { openDatabase } = require('./db');
const { createApp } = require('./app');

const config = loadConfig();
const db = openDatabase(config.dbPath, { debugSql: config.debugSql });
const application = createApp({ config, db });

application.start();
application.server.listen(config.port, () => {
    console.log(`Bazaar server listening on port ${config.port} (database: ${config.dbPath})`);
});

const shutdown = async () => {
    await application.stop();
    db.close();
    process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
