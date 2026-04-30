const Database = require('@/service/database');
const Whatsapp = require('@/service/whatsapp');

// list stores

exports.controller = async (req, res, next) => {
  const db = await Database.getConnection();

  try {
    let stores;

    stores = await db.queryAll('SELECT * FROM stores');

    stores = stores.map((store) => ({
      ...store,
      has_permission: req.user.is_root_user || req.user.permissions.some((permission) => permission.store_id === store.id),
      whatsapp: store.whatsapp_id ? Whatsapp.getClient(store.whatsapp_id) : null,
    }));

    res.status(200).json(stores);
  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};
