const server = {
  ERROR: {
    httpStatusCode: 400,
    body: {
      code: 'error',
      message: 'Something went wrong, please try again later.',
    },
  },

  ALREADY_EXISTS: {
    httpStatusCode: 400,
    body: {
      code: 'already_exists',
      message: 'Value already existed',
    },
  },

  INTERNAL_SERVER_ERROR: {
    httpStatusCode: 500,
    body: {
      code: 'internal_server_error',
      message: 'Something went wrong, please try again later.',
    },
  },

  NOT_FOUND: {
    httpStatusCode: 404,
    body: {
      code: 'not_found',
      message: 'You lost somewhere. Please check url again.',
    },
  },

  FORBIDDEN: {
    httpStatusCode: 403,
    body: {
      code: 'forbidden',
      message: 'Permission denied.',
    },
  },

  UNAUTHORIZED: {
    httpStatusCode: 401,
    body: {
      code: 'unauthorized',
      message: 'You are not authorized.',
    },
  },

  INVALID_DATA: {
    httpStatusCode: 400,
    body: {
      code: 'invalid_data',
      message: 'Provided arguments are invalid or does not exists',
    },
  },

  PERMISSION_DENIED: {
    httpStatusCode: 403,
    body: {
      code: 'permission_denied',
      message: 'Permission denied.',
    },
  },

};

const postgres = {
  23505: {
    httpStatusCode: 400,
    code: 'duplicate_key_value',
    message: 'Value already exists',

    constraint: {
      uk_product_categories_name: 'Product category with same name already exists',
      uk_stores_name: 'Store with same name already exists',
      uk_stores_phone_number: 'Store with same phone number already exists',
      uk_users_name: 'User with same name already exists',
      uk_users_phone_number: 'User with same phone number already exists',
      uk_products_name: 'Product with same name already exists',
      uk_products_code: 'Product with same code already exists',
      uk_inventories_store_id_product_id: 'Inventory with product already exists',
      uk_parties_phone_number_store_id: 'Party with same phone number already exists',
      uk_store_accounts_store_id_account_id: 'Store account with same account already exists',
      uk_store_accounts_store_id_name: 'Store account with same name already exists',
    },
  },

  23503: {
    httpStatusCode: 400,
    code: 'foreign_key_violation',
    message: 'Foreign key violation',

    constraint: {
      fk_products_category_id: 'Category does not exists',
      fk_inventories_store_id: 'Store does not exists',
      fk_inventories_product_id: 'Product does not exists',
      fk_inventories_created_by: 'User does not exists',
      fk_inventories_updated_by: 'User does not exists',
      fk_inventory_transactions_created_by: 'User does not exists',
      fk_inventory_transactions_inventory_id: 'Inventory does not exists',
      fk_account_transactions_created_by: 'User does not exists',
      fk_account_transactions_account_id: 'Account does not exists',
      fk_parties_store_id: 'Store does not exists',
      fk_parties_account_id: 'Account does not exists',
      fk_transactions_store_id: 'Store does not exists',
      fk_transactions_party_id: 'Party does not exists',
      fk_transaction_items_transaction_id: 'Transaction does not exists',
      fk_transaction_items_product_id: 'Product does not exists',
      fk_store_accounts_store_id: 'Store does not exists',
      fk_store_accounts_created_by: 'User does not exists',
      fk_store_accounts_updated_by: 'User does not exists',
      fk_store_accounts_account_id: 'Account does not exists',
    },
  },
  23514: {
    httpStatusCode: 400,
    code: 'invalid_data',
    message: 'Provided arguments are invalid or does not exists',
    constraint: {
      cc_inventories_stock: 'not enough stock',
    },
  },
};

module.exports = {
  server,
  postgres,
};
