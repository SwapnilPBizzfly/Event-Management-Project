'use strict';

const path = require('node:path');

const envPath = path.resolve(__dirname, '..', '.env');
require('dotenv').config({ path: envPath });

module.exports = { envPath };
