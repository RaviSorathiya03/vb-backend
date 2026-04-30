const Database = require('../../service/database');
const Logger = require('../../service/logger');
const { updatePartyPendingAmount } = require('../../components/party/creditCheck');

const updatePendingAmounts = async () => {
    Logger.info('Starting nightly pending amounts update...');
    const db = await Database.getConnection();

    try {
        // Get all parties
        const parties = await db.queryAll('SELECT id FROM parties');

        if (!parties || parties.length === 0) {
            Logger.info('No parties found to update pending amounts.');
            return;
        }

        Logger.info(`Found ${parties.length} parties. Updating pending amounts...`);

        let updatedCount = 0;
        let errorCount = 0;

        for (const party of parties) {
            try {
                await updatePartyPendingAmount(party.id);
                updatedCount++;
            } catch (err) {
                Logger.error(`Error updating pending amount for party ${party.id}: ${err.message}`);
                errorCount++;
            }
        }

        Logger.info(`Nightly pending amounts update completed. Successfully updated: ${updatedCount}, Errors: ${errorCount}`);

    } catch (error) {
        Logger.error('Failed to execute nightly pending amounts update:', error);
    } finally {
        db.release();
    }
};

module.exports = updatePendingAmounts;
