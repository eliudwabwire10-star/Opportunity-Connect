
const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
    host: process.env.MYSQLHOST,
    port: Number(process.env.MYSQLPORT || 3306),
    user: process.env.MYSQLUSER,
    password: process.env.MYSQLPASSWORD,
    database: process.env.MYSQLDATABASE,

    waitForConnections: true,
    connectionLimit: 10,
    maxIdle: 10,
    idleTimeout: 60000,
    queueLimit: 0,

    enableKeepAlive: true,
    keepAliveInitialDelay: 0,

    timezone: 'Z'
});

async function testDatabaseConnection() {
    let connection;

    try {
        connection = await pool.getConnection();

        const [rows] = await connection.query(
            `SELECT
                DATABASE() AS database_name,
                NOW() AS server_time`
        );

        console.log('-----------------------------------');
        console.log('DATABASE CONNECTION SUCCESSFUL');
        console.log('Database:', rows[0].database_name);
        console.log('Server time:', rows[0].server_time);
        console.log('-----------------------------------');

        return true;

    } catch (error) {
        console.error('DATABASE CONNECTION FAILED:', error.message);
        return false;

    } finally {
        if (connection) {
            connection.release();
        }
    }
}

module.exports = {
    pool,

    // These methods allow services to use db.query() and db.getConnection().
    query: (...args) => pool.query(...args),
    execute: (...args) => pool.execute(...args),
    getConnection: () => pool.getConnection(),

    testDatabaseConnection,

    closeDatabaseConnection: () => pool.end()
};
