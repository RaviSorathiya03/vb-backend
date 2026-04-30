const Joi = require('joi');
const Schema = require('@/config/validationSchema');
const Database = require('@/service/database');
const ServerError = require('@/utils/serverError');

// Update App Allow status for Party
exports.validationSchema = {
    params: Joi.object({
        party_id: Schema.uuid().required(),
    }),
    body: Joi.object({
        app_allow: Joi.boolean().required(),
    }),
};

/**
 * Update the app_allow status for a specific party
 * @param {AppRequest} req
 * @param {AppResponse} res
 * @param {NextFunction} next
 */
exports.controller = async (req, res, next) => {
    const { party_id } = req.params;
    const { app_allow } = req.body;

    const db = await Database.getConnection();

    try {
        // Fetch party to check existence and store_id for permission check
        const party = await db.queryOne('SELECT id, store_id FROM parties WHERE id = $1', [party_id]);

        if (!party) {
            throw new ServerError('NOT_FOUND', 'Party not found.');
        }

        // Check permission (using party.update)
        req.user.permissionCheck(party.store_id, 'party.update');

        // Update the app_allow column
        await db.query(`
            UPDATE parties 
            SET app_allow = $1, updated_at = NOW(), updated_by = $2
            WHERE id = $3
        `, [app_allow, req.user.id, party_id]);

        res.status(200).json({
            message: `Application access ${app_allow ? 'enabled' : 'disabled'} for the party.`,
            app_allow
        });
    } catch (error) {
        next(error);
    } finally {
        db.release();
    }
};
