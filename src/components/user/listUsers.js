const Database = require("@/service/database");

// list users

exports.controller = async (req, res, next) => {
  const db = await Database.getConnection();

  try {
    const users = await db.queryAll(`
        SELECT id, name, phone_number,email, created_at, updated_at
        FROM users WHERE is_root_user = false
      `);

    res.status(200).json(users);
  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};
