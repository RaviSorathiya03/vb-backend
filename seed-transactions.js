const Database = require('./src/service/database');
const { updatePartyPendingAmount } = require('./src/components/party/creditCheck');

// CONFIGURATION
const STORE_ID = '9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f'; // Replace with your store ID
const PARTY_ID = '94e7e0bb-9910-4beb-9b6c-9eb20d98f6a2'; // Replace with your party ID
const USER_ID = '8435d336-2396-41e3-9844-315185966466'; // Replace with your user ID (for created_by)

async function seed() {
    const db = await Database.getConnection();
    try {
        console.log('Starting seed for 2025...');

        // Get any valid user
        const user = await db.queryOne(`SELECT id FROM users LIMIT 1`);
        if (!user) throw new Error('No users found');
        const USER_ID = user.id;

        // Get any valid account
        const account = await db.queryOne(`SELECT id FROM accounts LIMIT 1`);
        if (!account) throw new Error('No accounts found');
        const ACCOUNT_ID = account.id;

        // Get any product to use for pricing reference
        const product = await db.queryOne(`SELECT id, price FROM products LIMIT 1`);
        if (!product) throw new Error('No products found');

        const startDate = new Date('2025-01-01');
        const endDate = new Date('2025-12-31');
        let currentDate = new Date(startDate);

        let totalSales = 0;
        let totalPayments = 0;

        // Get initial serial number
        const maxSerialResult = await db.queryOne('SELECT MAX(serial_number) as max_serial FROM transactions');
        let currentSerial = (Number(maxSerialResult.max_serial) || 0);

        // Get initial account serial
        const maxAccountSerialResult = await db.queryOne('SELECT MAX(serial_number) as max_serial FROM account_transactions');
        let currentAccountSerial = (Number(maxAccountSerialResult.max_serial) || 0);

        while (currentDate <= endDate) {
            // 30% chance of a transaction on any given day
            if (Math.random() < 0.3) {
                const isSale = Math.random() < 0.7; // 70% chance of sale, 30% payment

                let amount = 0;
                let query = '';
                let params = [];

                if (isSale) {
                    currentSerial++;
                    // Create Sale
                    amount = Math.floor(Math.random() * 10000) + 500; // Random amount

                    query = `
            INSERT INTO transactions
            (id, store_id, party_id, serial_number, type, date, total, status, created_by, updated_by, created_at, updated_at, "from")
            VALUES (gen_random_uuid(), $1, $2, $3, 'sale', $4, $5, 'delivered', $6, $6, $4, $4, 'web')
          `;
                    params = [STORE_ID, PARTY_ID, currentSerial, currentDate, amount, USER_ID];
                    totalSales += amount;
                    console.log(`[${currentDate.toISOString().split('T')[0]}] Sale: ${amount}`);
                } else {
                    currentAccountSerial++;
                    // Create Payment
                    amount = Math.floor(Math.random() * 5000) + 1000;
                    query = `
            INSERT INTO account_transactions
            (id, account_id, serial_number, type, category, amount, date, associated_party_id, created_by, created_at)
            VALUES (gen_random_uuid(), $1, $2, 'credit', 'party_payment', $3, $4, $5, $6, $4)
          `;
                    params = [ACCOUNT_ID, currentAccountSerial, amount, currentDate, PARTY_ID, USER_ID];
                    totalPayments += amount;
                    console.log(`[${currentDate.toISOString().split('T')[0]}] Payment: ${amount}`);
                }

                await db.query(query, params);
            }

            // Next day
            currentDate.setDate(currentDate.getDate() + 1);
        }

        console.log('-----------------------------------');
        console.log(`Total Sales 2025: ${totalSales}`);
        console.log(`Total Payments 2025: ${totalPayments}`);

        // Recalculate pending amount
        console.log('Recalculating pending amount...');
        await updatePartyPendingAmount(PARTY_ID);
        console.log('Done!');

    } catch (error) {
        console.error('Seed failed:', error);
    } finally {
        db.release();
    }
}

seed();
