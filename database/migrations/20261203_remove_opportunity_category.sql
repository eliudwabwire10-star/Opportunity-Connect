-- Opnect migration: remove the opportunity Category classification.
-- Opportunity classification is now based on sector, opportunity type, and county.
-- The legacy categories table is retained for now; this migration removes only
-- the category_id relationship and column from opportunities.

SET @category_fk = (
    SELECT CONSTRAINT_NAME
    FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'opportunities'
      AND COLUMN_NAME = 'category_id'
      AND REFERENCED_TABLE_NAME = 'categories'
    LIMIT 1
);

SET @drop_category_fk_sql = IF(
    @category_fk IS NULL,
    'SELECT 1',
    CONCAT('ALTER TABLE opportunities DROP FOREIGN KEY `', @category_fk, '`')
);

PREPARE drop_category_fk_stmt FROM @drop_category_fk_sql;
EXECUTE drop_category_fk_stmt;
DEALLOCATE PREPARE drop_category_fk_stmt;

SET @category_index_exists = (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'opportunities'
      AND INDEX_NAME = 'idx_opportunity_category'
);

SET @drop_category_index_sql = IF(
    @category_index_exists = 0,
    'SELECT 1',
    'ALTER TABLE opportunities DROP INDEX idx_opportunity_category'
);

PREPARE drop_category_index_stmt FROM @drop_category_index_sql;
EXECUTE drop_category_index_stmt;
DEALLOCATE PREPARE drop_category_index_stmt;

SET @category_column_exists = (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'opportunities'
      AND COLUMN_NAME = 'category_id'
);

SET @drop_category_column_sql = IF(
    @category_column_exists = 0,
    'SELECT 1',
    'ALTER TABLE opportunities DROP COLUMN category_id'
);

PREPARE drop_category_column_stmt FROM @drop_category_column_sql;
EXECUTE drop_category_column_stmt;
DEALLOCATE PREPARE drop_category_column_stmt;
