const Joi = require('joi');
const { MessageMedia } = require('whatsapp-web.js');
const Database = require('@/service/database');
const Schema = require('@/config/validationSchema');

const ServerError = require('@/utils/serverError');
const WhatsAppService = require('@/service/whatsapp');
// send file

exports.validationSchema = {
  params: Joi.object({
    party_id: Schema.uuid().required(),
  }),
  body: Joi.object({
    file_name: Joi.string().max(100).required(),
    message: Joi.string().max(5000).allow('', null).optional(),
  }),
};

exports.controller = async (req, res, next) => {
  const { party_id } = req.params;
  const { message } = req.body;
  const { file } = req;

  if (!WhatsAppService.isEnabled) throw new ServerError('NOT_FOUND', 'Whatsapp service is not enabled');

  const db = await Database.getConnection();

  try {

    if (!file) throw new ServerError('INVALID_REQUEST', 'File is required');

    const party = await db.queryOne(`
      SELECT
        p.id,
        p.phone_number,
        p.store_id,
        s.whatsapp_id
      FROM parties p
      JOIN stores s ON s.id = p.store_id
      WHERE p.id = $1
      `, [party_id]);

    if (!party) throw new ServerError('NOT_FOUND', 'Party not found');

    const media = MessageMedia.fromFilePath(file.path);

    media.filename = `${req.body.file_name}.${file.filename.split('.').pop()}`;

    const client = WhatsAppService.getClientConnection(party.whatsapp_id);
    if (!client) throw new ServerError('NOT_FOUND', 'Whatsapp client not found');

    await client.sendMessage(`91${party.phone_number}@c.us`, media, { caption: message });

    res.status(204).end();

  } finally {
    db.release();
  }
};
