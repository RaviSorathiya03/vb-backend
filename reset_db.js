
const { Client } = require('pg');

const client = new Client({
    connectionString: 'postgresql://root:root@127.0.0.1:5432/pg_manager?sslmode=disable',
});

async function reset() {
    await client.connect();

    try {
        console.log('Terminating other connections...');
        await client.query(`
      SELECT pg_terminate_backend(pid) 
      FROM pg_stat_activity 
      WHERE datname = 'pg_manager' AND pid <> pg_backend_pid();
    `);

        console.log('Dropping public schema...');
        await client.query('DROP SCHEMA public CASCADE');

        console.log('Recreating public schema...');
        await client.query('CREATE SCHEMA public');

        console.log('Granting permissions...');
        await client.query('GRANT ALL ON SCHEMA public TO public');
        await client.query('GRANT ALL ON SCHEMA public TO root');

        console.log('Database reset complete.');
    } catch (err) {
        console.error('Error resetting DB:', err);
    } finally {
        await client.end();
    }
}

reset();
