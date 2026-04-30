/**
 * Get the meta data for the analytics
 * @param {AppRequest} req
 * @param {DatabaseClient} db
 */

exports.controller = async (req, res, next, db) => {

  const meta = await db.queryOne(`--sql
    with total_users as (
      select count(*) as total_users from users
    ),
    total_stores as (
      select count(*) as total_stores from stores
    ),
    total_products as (
      select count(*) as total_products from products
    ),
    total_active_sessions as (
      select count(*) as total_active_sessions from sessions where expires_at > now() and is_deleted = false
    ),
    currently_logged_in_users as (
      select count(distinct user_id) as currently_logged_in_users
      from sessions
      where expires_at > now() and is_deleted = false
    )

    select *
    from total_users, total_stores, total_products,
    total_active_sessions, currently_logged_in_users
  `);

  res.status(200).json(meta);
};
