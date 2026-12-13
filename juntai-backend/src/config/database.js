const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2');
const backendRoot = path.resolve(__dirname, '../..');

require('dotenv').config({ path: path.join(backendRoot, '.env') });

const requiredVariables = ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME'];
const missingVariables = requiredVariables.filter((name) => !process.env[name]);

if (missingVariables.length) {
    throw new Error(`Missing database configuration: ${missingVariables.join(', ')}`);
}

const port = Number(process.env.DB_PORT || 4000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('DB_PORT must be an integer between 1 and 65535.');
}

const ssl = { rejectUnauthorized: true };
if (process.env.DB_CA_PATH) {
    const caPath = path.isAbsolute(process.env.DB_CA_PATH)
        ? process.env.DB_CA_PATH
        : path.resolve(backendRoot, process.env.DB_CA_PATH);

    if (!fs.existsSync(caPath) || !fs.statSync(caPath).isFile()) {
        throw new Error(`TiDB CA certificate not found at DB_CA_PATH: ${caPath}`);
    }

    ssl.ca = fs.readFileSync(caPath, 'utf8');
}

const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    connectTimeout: 10000
});

module.exports = pool.promise();
