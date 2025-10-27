'use strict';

module.exports = {
  type: 'content-api',
  routes: [
    {
      method: 'GET',
      path: '/audit-logs',
      handler: 'audit-log.find',
      config: {
        policies: [],
        middlewares: [],
        auth: {
          scope: ['plugin::audit-logs.read']
        }
      }
    },
    {
      method: 'GET',
      path: '/audit-logs/statistics',
      handler: 'audit-log.getStatistics',
      config: {
        policies: [],
        middlewares: [],
        auth: {
          scope: ['plugin::audit-logs.read']
        }
      }
    },
    {
      method: 'GET',
      path: '/audit-logs/record/:contentType/:recordId',
      handler: 'audit-log.findByRecord',
      config: {
        policies: [],
        middlewares: [],
        auth: {
          scope: ['plugin::audit-logs.read']
        }
      }
    },
    {
      method: 'GET',
      path: '/audit-logs/:id',
      handler: 'audit-log.findOne',
      config: {
        policies: [],
        middlewares: [],
        auth: {
          scope: ['plugin::audit-logs.read']
        }
      }
    }
  ]
};
