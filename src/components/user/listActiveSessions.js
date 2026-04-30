exports.controller = async (req, res, next, db) => {

  const activeSessions = await db.queryAll(`
    SELECT
      s.id,
      s.user_id,
      s.ip_address,
      s.user_agent,
      s.is_deleted,
      s.created_at,
      s.expires_at,
      s.deleted_at,
      json_build_object(
        'id', u.id,
        'name', u.name,
        'is_root_user', u.is_root_user,
        'phone_number', u.phone_number,
      ) as user
    FROM sessions s
    LEFT JOIN users u ON u.id = s.user_id
    WHERE s.is_deleted = false AND s.expires_at > NOW()
  `);

  res.status(200).json(activeSessions);
};
