'use strict';
const { DatabaseSync } = require('node:sqlite');

function open(file = process.env.SHOP_DB || 'shop.db') {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON');
  return db;
}

module.exports = { open };
