
const db = require('../config/db');

async function saveSearch({ userId, searchQuery, filters = null }) {
    if (!userId || !searchQuery?.trim()) {
        throw new Error('User ID and search query are required.');
    }

    const filtersJson = filters
        ? JSON.stringify(filters)
        : null;

    const [result] = await db.query(
        `INSERT INTO search_history
            (user_id, search_query, filters)
         VALUES (?, ?, ?)`,
        [userId, searchQuery.trim(), filtersJson]
    );

    return result.insertId;
}

async function getSearchHistory(userId, limit = 30, offset = 0) {
    const safeLimit = Math.min(Math.max(Number(limit) || 30, 1), 100);
    const safeOffset = Math.max(Number(offset) || 0, 0);

    const [rows] = await db.query(
        `SELECT search_id, search_query, filters, searched_at
         FROM search_history
         WHERE user_id = ?
         ORDER BY searched_at DESC
         LIMIT ? OFFSET ?`,
        [userId, safeLimit, safeOffset]
    );

    return rows;
}

async function deleteSearch({ userId, searchId }) {
    const [result] = await db.query(
        `DELETE FROM search_history
         WHERE user_id = ? AND search_id = ?`,
        [userId, searchId]
    );

    return result.affectedRows > 0;
}

async function clearSearchHistory(userId) {
    const [result] = await db.query(
        `DELETE FROM search_history
         WHERE user_id = ?`,
        [userId]
    );

    return result.affectedRows;
}

async function getRecentSearches(userId, limit = 10) {
    const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 50);

    const [rows] = await db.query(
        `SELECT search_query, MAX(searched_at) AS last_searched
         FROM search_history
         WHERE user_id = ?
         GROUP BY search_query
         ORDER BY last_searched DESC
         LIMIT ?`,
        [userId, safeLimit]
    );

    return rows;
}

module.exports = {
    saveSearch,
    getSearchHistory,
    deleteSearch,
    clearSearchHistory,
    getRecentSearches
};
