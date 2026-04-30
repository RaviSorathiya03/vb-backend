const Database = require('@/service/database');

// logout user

exports.controller = async (req, res, next) => {
  const { session_id } = req.user;

  const db = await Database.getConnection();

  try {
    await db.queryOne(`
      UPDATE sessions
      SET is_deleted = TRUE, deleted_at = NOW()
      WHERE id = $1
    `, [session_id]);

    res.status(204).end();
  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};
