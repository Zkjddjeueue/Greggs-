const Database = require('better-sqlite3');
const db = new Database('greggs.db');

db.exec(`
  CREATE TABLE IF NOT EXISTS keys (
    key TEXT PRIMARY KEY,
    user_id TEXT,
    created_at INTEGER,
    expires_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS cooldowns (
    user_id TEXT PRIMARY KEY,
    last_used INTEGER
  );
  CREATE TABLE IF NOT EXISTS history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT,
    email TEXT,
    product_label TEXT,
    sent_at INTEGER
  );
`);

module.exports = {
  insertKey(key, expiresAt) {
    db.prepare(`INSERT INTO keys (key, user_id, created_at, expires_at) VALUES (?, NULL, ?, ?)`)
      .run(key, Date.now(), expiresAt);
  },
  claimKey(key, userId) {
    db.prepare(`UPDATE keys SET user_id = ? WHERE key = ?`).run(userId, key);
  },
  getKey(key) {
    return db.prepare(`SELECT * FROM keys WHERE key = ?`).get(key);
  },
  deleteKey(key) {
    db.prepare(`DELETE FROM keys WHERE key = ?`).run(key);
  },
  purgeExpired() {
    db.prepare(`DELETE FROM keys WHERE expires_at < ?`).run(Date.now());
  },
  listKeys() {
    return db.prepare(`SELECT * FROM keys WHERE expires_at > ?`).all(Date.now());
  },
  hasValidKey(userId) {
    const row = db.prepare(`SELECT * FROM keys WHERE user_id = ? AND expires_at > ?`).get(userId, Date.now());
    return !!row;
  },
  getCooldown(userId) {
    const row = db.prepare(`SELECT last_used FROM cooldowns WHERE user_id = ?`).get(userId);
    return row ? row.last_used : null;
  },
  setCooldown(userId) {
    db.prepare(`INSERT INTO cooldowns (user_id, last_used) VALUES (?, ?)
      ON CONFLICT(user_id) DO UPDATE SET last_used = excluded.last_used`)
      .run(userId, Date.now());
  },
  resetCooldown(userId) {
    db.prepare(`DELETE FROM cooldowns WHERE user_id = ?`).run(userId);
  },
  addHistory(userId, email, productLabel) {
    db.prepare(`INSERT INTO history (user_id, email, product_label, sent_at) VALUES (?, ?, ?, ?)`)
      .run(userId, email, productLabel, Date.now());
  },
  getHistory(userId) {
    return db.prepare(`SELECT * FROM history WHERE user_id = ? ORDER BY sent_at DESC LIMIT 5`).all(userId);
  },
  getRecentEmails() {
    return db.prepare(`SELECT * FROM history ORDER BY sent_at DESC LIMIT 20`).all();
  },
};
