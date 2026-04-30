const { checkCreditStatus, calculatePendingAmount, updatePartyPendingAmount } = require('./src/components/party/creditCheck');
const Database = require('./src/service/database');

async function test() {
    const partyId = '94e7e0bb-9910-4beb-9b6c-9eb20d98f6a2'; // Replace with a valid party ID
    console.log(`Checking credit for party: ${partyId}`);

    try {
        // 1. Calculate Expected
        const pendingAmount = await calculatePendingAmount(partyId, 30);
        console.log(`Calculated Pending Amount (30 days): ${pendingAmount}`);

        // 2. Run Update
        await updatePartyPendingAmount(partyId);
        console.log('Ran updatePartyPendingAmount...');

        // 3. Verify in DB
        const db = await Database.getConnection();
        const party = await db.queryOne('SELECT pending_amount FROM parties WHERE id = $1', [partyId]);
        console.log(`DB Pending Amount: ${party.pending_amount}`);
        db.release();

    } catch (error) {
        console.error('Error:', error);
    }
}

test();
