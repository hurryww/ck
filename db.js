// 简单的 mysql2 连接封装，读取 config.json
const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

let config;
try {
  config = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json')));
} catch (err) {
  // fallback to example config
  config = {
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'lingke_warehouse',
    port: 3306
  };
}

const pool = mysql.createPool({
  host: config.host || 'localhost',
  user: config.user || 'root',
  password: config.password || '',
  database: config.database || 'lingke_warehouse',
  port: config.port || 3306,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

module.exports = {
  query: function () {
    return pool.query.apply(pool, arguments);
  },
  pool
};