'use strict';

const { sanitize } = require('@strapi/utils');

module.exports = ({ strapi }) => ({
  async find(ctx) {
    try {
      // Check permissions
      await strapi.plugin('audit-logs').service('audit-log').validatePermissions(ctx);

      // Extract and validate query parameters
      const {
        contentType,
        userId,
        action,
        startDate,
        endDate,
        recordId,
        page = 1,
        pageSize = 25,
        sort = 'timestamp:desc'
      } = ctx.query;

      // Validate parameters
      const validatedParams = {
        contentType: contentType ? String(contentType) : undefined,
        userId: userId ? parseInt(userId, 10) : undefined,
        action: action && ['create', 'update', 'delete'].includes(action) ? action : undefined,
        startDate: startDate ? validateDate(startDate) : undefined,
        endDate: endDate ? validateDate(endDate) : undefined,
        recordId: recordId ? String(recordId) : undefined,
        page: Math.max(1, parseInt(page, 10) || 1),
        pageSize: Math.min(Math.max(1, parseInt(pageSize, 10) || 25), 100),
        sort: validateSort(sort)
      };

      // Remove undefined values
      Object.keys(validatedParams).forEach(key => {
        if (validatedParams[key] === undefined) {
          delete validatedParams[key];
        }
      });

      // Fetch audit logs
      const result = await strapi.plugin('audit-logs').service('audit-log').findMany(validatedParams);

      // Sanitize response data
      const sanitizedData = await Promise.all(
        result.data.map(async (entry) => {
          return sanitizeAuditLogEntry(entry, ctx);
        })
      );

      ctx.body = {
        data: sanitizedData,
        meta: result.meta
      };
    } catch (error) {
      strapi.log.error('Error in audit-logs find controller:', error);
      
      if (error.message === 'Forbidden') {
        ctx.status = 403;
        ctx.body = { error: 'Forbidden - insufficient permissions to access audit logs' };
      } else if (error.message.includes('Invalid')) {
        ctx.status = 400;
        ctx.body = { error: error.message };
      } else {
        ctx.status = 500;
        ctx.body = { error: 'Internal server error while fetching audit logs' };
      }
    }
  },

  /**
   * GET /api/audit-logs/:id
   * Retrieve a specific audit log entry
   */
  async findOne(ctx) {
    try {
      // Check permissions
      await strapi.plugin('audit-logs').service('audit-log').validatePermissions(ctx);

      const { id } = ctx.params;
      
      if (!id) {
        ctx.status = 400;
        ctx.body = { error: 'Audit log ID is required' };
        return;
      }

      // Fetch the audit log entry
      const entry = await strapi.db.query('plugin::audit-logs.audit-log').findOne({
        where: { id: parseInt(id, 10) },
        populate: {
          userId: {
            select: ['id', 'username', 'email']
          }
        }
      });

      if (!entry) {
        ctx.status = 404;
        ctx.body = { error: 'Audit log entry not found' };
        return;
      }

      // Sanitize and return the entry
      const sanitizedEntry = await sanitizeAuditLogEntry(entry, ctx);
      
      ctx.body = {
        data: sanitizedEntry
      };
    } catch (error) {
      strapi.log.error('Error in audit-logs findOne controller:', error);
      
      if (error.message === 'Forbidden') {
        ctx.status = 403;
        ctx.body = { error: 'Forbidden - insufficient permissions to access audit logs' };
      } else {
        ctx.status = 500;
        ctx.body = { error: 'Internal server error while fetching audit log entry' };
      }
    }
  },

  /**
   * GET /api/audit-logs/statistics
   * Get audit log statistics
   */
  async getStatistics(ctx) {
    try {
      // Check permissions
      await strapi.plugin('audit-logs').service('audit-log').validatePermissions(ctx);

      const { startDate, endDate, contentType } = ctx.query;

      const validatedParams = {
        startDate: startDate ? validateDate(startDate) : undefined,
        endDate: endDate ? validateDate(endDate) : undefined,
        contentType: contentType ? String(contentType) : undefined
      };

      // Remove undefined values
      Object.keys(validatedParams).forEach(key => {
        if (validatedParams[key] === undefined) {
          delete validatedParams[key];
        }
      });

      const statistics = await strapi.plugin('audit-logs').service('audit-log').getStatistics(validatedParams);

      ctx.body = {
        data: statistics
      };
    } catch (error) {
      strapi.log.error('Error in audit-logs statistics controller:', error);
      
      if (error.message === 'Forbidden') {
        ctx.status = 403;
        ctx.body = { error: 'Forbidden - insufficient permissions to access audit logs' };
      } else {
        ctx.status = 500;
        ctx.body = { error: 'Internal server error while fetching statistics' };
      }
    }
  },

  /**
   * GET /api/audit-logs/record/:contentType/:recordId
   * Get audit logs for a specific record
   */
  async findByRecord(ctx) {
    try {
      // Check permissions
      await strapi.plugin('audit-logs').service('audit-log').validatePermissions(ctx);

      const { contentType, recordId } = ctx.params;
      const { page = 1, pageSize = 25, sort = 'timestamp:desc' } = ctx.query;

      if (!contentType || !recordId) {
        ctx.status = 400;
        ctx.body = { error: 'Content type and record ID are required' };
        return;
      }

      const validatedParams = {
        page: Math.max(1, parseInt(page, 10) || 1),
        pageSize: Math.min(Math.max(1, parseInt(pageSize, 10) || 25), 100),
        sort: validateSort(sort)
      };

      const result = await strapi.plugin('audit-logs').service('audit-log').findByRecord(
        contentType,
        recordId,
        validatedParams
      );

      // Sanitize response data
      const sanitizedData = await Promise.all(
        result.data.map(async (entry) => {
          return sanitizeAuditLogEntry(entry, ctx);
        })
      );

      ctx.body = {
        data: sanitizedData,
        meta: result.meta
      };
    } catch (error) {
      strapi.log.error('Error in audit-logs findByRecord controller:', error);
      
      if (error.message === 'Forbidden') {
        ctx.status = 403;
        ctx.body = { error: 'Forbidden - insufficient permissions to access audit logs' };
      } else {
        ctx.status = 500;
        ctx.body = { error: 'Internal server error while fetching record audit logs' };
      }
    }
  }
});

/**
 * Validate date parameter
 */
function validateDate(dateString) {
  const date = new Date(dateString);
  if (isNaN(date.getTime())) {
    throw new Error(`Invalid date format: ${dateString}`);
  }
  return date.toISOString();
}

/**
 * Validate sort parameter
 */
function validateSort(sort) {
  if (typeof sort !== 'string') return 'timestamp:desc';
  
  const [field, order] = sort.split(':');
  const validFields = ['timestamp', 'contentType', 'action', 'userId'];
  const validOrders = ['asc', 'desc'];
  
  const sortField = validFields.includes(field) ? field : 'timestamp';
  const sortOrder = validOrders.includes(order?.toLowerCase()) ? order.toLowerCase() : 'desc';
  
  return `${sortField}:${sortOrder}`;
}

/**
 * Sanitize audit log entry for response
 */
async function sanitizeAuditLogEntry(entry, ctx) {
  // Basic sanitization - remove sensitive fields if needed
  const sanitized = {
    id: entry.id,
    contentType: entry.contentType,
    recordId: entry.recordId,
    action: entry.action,
    timestamp: entry.timestamp,
    userInfo: entry.userInfo,
    payload: entry.payload,
    metadata: {
      ...entry.metadata,
      // Remove sensitive metadata if needed
      userAgent: entry.metadata?.userAgent ? 'Hidden' : undefined
    },
    user: entry.userId ? {
      id: entry.userId.id,
      username: entry.userId.username,
      email: entry.userId.email
    } : null,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt
  };

  // Remove undefined values
  Object.keys(sanitized).forEach(key => {
    if (sanitized[key] === undefined) {
      delete sanitized[key];
    }
  });

  return sanitized;
}
