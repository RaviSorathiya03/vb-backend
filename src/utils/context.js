const StoreService = require('@/service/store');
const ServerError = require('@/utils/serverError');

class Context {
  constructor(Store) {
    this.Store = Store;
  }

  get is_black() { return this.Store.get('is_black'); }

  set is_black(value) {
    this.Store.set('is_black', value);
  }

  get is_white() { return !this.Store.get('is_black'); }

  set is_white(value) {
    this.Store.set('is_black', !value);
  }

  checkIsBlackAllowed(is_black) {
    if (this.is_white && is_black) throw new ServerError('INVALID_DATA', 'Field is_black is not allowed');
  }
}

module.exports = new Context(StoreService);
