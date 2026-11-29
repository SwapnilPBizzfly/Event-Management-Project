'use strict';

const { z } = require('zod');

function uuidParam(name) {
  return (req, _res, next) => {
    const result = z.string().uuid().safeParse(req.params[name]);
    if (!result.success) return next(Object.assign(new Error('Invalid identifier.'), { status: 400 }));
    req.params[name] = result.data;
    return next();
  };
}

module.exports = { uuidParam };
