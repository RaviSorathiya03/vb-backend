const fs = require('fs');
const Constant = require('@/config/constant');

class Store {
  constructor() {
    this.data = JSON.parse(fs.readFileSync(Constant.metaStorageFilePath, 'utf8'));
  }

  get(key) { return this.data[key]; }

  set(key, value) {
    this.data[key] = value;
    fs.writeFileSync(Constant.metaStorageFilePath, JSON.stringify(this.data));
    return value;
  }

  delete(key) {
    delete this.data[key];
    fs.writeFileSync(Constant.metaStorageFilePath, JSON.stringify(this.data));
  }
}

module.exports = new Store();
