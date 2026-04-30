const Database = require('@/service/database');

// List Product Categories

exports.controller = async (req, res, next) => {
  const db = await Database.getConnection();

  try {
    const categories = await db.queryAll(`
        SELECT * FROM product_categories
        ORDER BY name ASC
      `);

    res.status(200).json(categories);
  } catch (error) {
    next(error);
  } finally {
    db.release();
  }
};
