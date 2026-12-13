-- BookMatrix | Read-only queries for the BookMatrix connection on port 3307
-- Click inside a statement and press Ctrl+Enter to run just that statement.

-- 1. Check the server, selected database and installed schema.
SELECT @@port AS mysql_port, DATABASE() AS current_database,
       (SELECT COUNT(*) FROM information_schema.tables
         WHERE table_schema = 'bookmatrix_dev' AND table_type = 'BASE TABLE') AS project_tables,
       (SELECT COUNT(*) FROM bookmatrix_dev.categories) AS categories,
       (SELECT MAX(version) FROM bookmatrix_dev.schema_migrations) AS latest_migration;

-- 2. Browse the next events and their available tickets.
SELECT e.title, c.name AS category, v.city, e.starts_at, e.ticket_price,
       e.capacity - e.tickets_sold AS tickets_available
FROM bookmatrix_dev.events AS e
JOIN bookmatrix_dev.categories AS c ON c.id = e.category_id
JOIN bookmatrix_dev.venues AS v ON v.id = e.venue_id
WHERE e.status = 'SCHEDULED' AND e.archived_at IS NULL AND e.starts_at > NOW()
ORDER BY e.starts_at, e.id
LIMIT 20;

-- 3. Inspect the tables, installed migrations and relationships.
SHOW TABLES FROM bookmatrix_dev;
SELECT version, description, applied_at
FROM bookmatrix_dev.schema_migrations ORDER BY version;

SELECT table_name, column_name, referenced_table_name, referenced_column_name
FROM information_schema.key_column_usage
WHERE table_schema = 'bookmatrix_dev' AND referenced_table_name IS NOT NULL
ORDER BY table_name, column_name;

-- 4. Display the current SQL definition of any table. SHOW does not create it.
SHOW CREATE TABLE bookmatrix_dev.events;
SHOW CREATE TABLE bookmatrix_dev.categories;
SHOW CREATE TABLE bookmatrix_dev.venues;
SHOW CREATE TABLE bookmatrix_dev.event_seats;
SHOW CREATE TABLE bookmatrix_dev.bookings;
SHOW CREATE TABLE bookmatrix_dev.payments;
SHOW CREATE TABLE bookmatrix_dev.admission_tickets;
SHOW CREATE TABLE bookmatrix_dev.users;
SHOW CREATE TABLE bookmatrix_dev.notifications;
SHOW CREATE TABLE bookmatrix_dev.wishlist;
SHOW CREATE TABLE bookmatrix_dev.waitlist;
SHOW CREATE TABLE bookmatrix_dev.reviews;
SHOW CREATE TABLE bookmatrix_dev.audit_log;
SHOW CREATE TABLE bookmatrix_dev.schema_migrations;
