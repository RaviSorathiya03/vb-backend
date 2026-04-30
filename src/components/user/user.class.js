const ServerError = require('@/utils/serverError');

class User {
  constructor({ id, is_root_user, permissions = [], session_id }) {
    this.id = id;
    this.session_id = session_id;
    this.is_root_user = is_root_user;
    this.permissions = permissions;
  }
}

User.prototype.hasPermission = function hasPermission(store_id, permission) {
  if (this.is_root_user) return true;
  if (store_id === 'root') return true;
  if (store_id && !permission) return this.permissions.some((p) => p.store_id === store_id);
  const store = this.permissions.find((p) => p.store_id === store_id);
  if (!store) return false;
  return store.permissions.includes(permission);
};

User.prototype.permissionCheck = function permissionCheck(store_id, permission) {
  if (!this.hasPermission(store_id, permission)) throw new ServerError('FORBIDDEN', `You don't have permission to perform this action (${permission}).`);
};

User.prototype.hasGeneralPermission = function hasGeneralPermission(permission) {
  if (this.is_root_user) return true;
  if (!permission) return false;
  return this.permissions.some((s) => s.permissions.includes(permission));
};

User.prototype.generalPermissionCheck = function generalPermissionCheck(permission) {
  if (!this.hasGeneralPermission(permission)) throw new ServerError('FORBIDDEN', `You don't have permission to perform this action (${permission}).`);
};

module.exports = User;
