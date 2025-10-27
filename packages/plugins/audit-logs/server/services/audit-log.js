'use strict';

const { sanitize } = require('@strapi/utils');

module.exports = ({ strapi }) => ({
  batchSize: 100,
  batchTimeout: 5000,
  pendingLogs: [],
  batchTimer: null,

  async findMany(params = {}) {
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
    } = params;

    // Validate and sanitize pagination parameters
    const validatedPage = Math.max(1, parseInt(page, 10));
    const validatedPageSize = Math.min(Math.max(1, parseInt(pageSize, 10)), 100);

    const query = strapi.db.query('plugin::audit-logs.audit-log');
    
    const filters = {};
    
    // Build filters using indexed fields for optimal performance
    if (contentType) filters.contentType = contentType;
    if (userId) filters.userId = userId;
    if (action) filters.action = action;
    if (recordId) filters.recordId = recordId;
    
    // Date range filtering with proper indexing
    if (startDate || endDate) {
      filters.timestamp = {};
      if (startDate) {
        const start = new Date(startDate);
        if (!isNaN(start.getTime())) {
          filters.timestamp.$gte = start;
        }
      }
      if (endDate) {
        const end = new Date(endDate);
        if (!isNaN(end.getTime())) {
          filters.timestamp.$lte = end;
        }
      }
    }

    try {
      // Execute optimized queries in parallel
      const [results, total] = await Promise.all([
        query.findMany({
          where: filters,
          orderBy: this.parseSortParam(sort),
          limit: validatedPageSize,
          offset: (validatedPage - 1) * validatedPageSize,
          populate: {
            userId: {
              select: ['id', 'username', 'email']
            }
          }
        }),
        query.count({ where: filters })
      ]);

      return {
        data: results,
        meta: {
          pagination: {
            page: validatedPage,
            pageSize: validatedPageSize,
            total,
            pageCount: Math.ceil(total / validatedPageSize)
          }
        }
      };
    } catch (error) {
      strapi.log.error('Error fetching audit logs:', error);
      throw new Error('Failed to fetch audit logs');
    }
  },

  /**
   * Find audit logs for a specific record
   */
  async findByRecord(contentType, recordId, params = {}) {
    return this.findMany({
      ...params,
      contentType,
      recordId
    });
  },

  /**
   * Create audit log entry with batch processing
   */
  async logAuditEntry(entry) {
    try {
      // Validate required fields
      if (!entry.contentType || !entry.recordId || !entry.action) {
        strapi.log.warn('Invalid audit log entry - missing required fields:', entry);
        return;
      }

      // Sanitize and prepare the entry
      const sanitizedEntry = {
        contentType: entry.contentType,
        recordId: String(entry.recordId),
        action: entry.action,
        userId: entry.userId || null,
        userInfo: entry.userInfo || null,
        payload: entry.payload || null,
        metadata: entry.metadata || null,
        timestamp: entry.timestamp || new Date(),
      };

      // Add to batch queue
      this.pendingLogs.push(sanitizedEntry);
      
      // Process batch if size limit reached
      if (this.pendingLogs.length >= this.batchSize) {
        await this.flushBatch();
      } else if (!this.batchTimer) {
        // Set timer for batch processing
        this.batchTimer = setTimeout(() => this.flushBatch(), this.batchTimeout);
      }
    } catch (error) {
      strapi.log.error('Error queuing audit log entry:', error);
    }
  },

  /**
   * Flush pending audit logs to database
   */
  async flushBatch() {
    if (this.pendingLogs.length === 0) return;
    
    const logsToProcess = [...this.pendingLogs];
    this.pendingLogs = [];
    
    if (this.batchTimer) {
      clearTimeout(this.batchTimer);
      this.batchTimer = null;
    }

    try {
      await strapi.db.query('plugin::audit-logs.audit-log').createMany({
        data: logsToProcess
      });
      
      strapi.log.debug(`Successfully processed ${logsToProcess.length} audit log entries`);
    } catch (error) {
      strapi.log.error('Failed to batch insert audit logs:', error);
      
      // Fallback: try to insert individually
      for (const entry of logsToProcess) {
        try {
          await strapi.db.query('plugin::audit-logs.audit-log').create({
            data: entry
          });
        } catch (individualError) {
          strapi.log.error('Failed to insert individual audit log:', individualError);
        }
      }
    }
  },

  /**
   * Parse sort parameter from string to object
   */
  parseSortParam(sort) {
    if (typeof sort !== 'string') return { timestamp: 'desc' };
    
    const [field, order = 'asc'] = sort.split(':');
    const validFields = ['timestamp', 'contentType', 'action', 'userId'];
    const validOrders = ['asc', 'desc'];
    
    const sortField = validFields.includes(field) ? field : 'timestamp';
    const sortOrder = validOrders.includes(order.toLowerCase()) ? order.toLowerCase() : 'desc';
    
    return { [sortField]: sortOrder };
  },

  /**
   * Get audit statistics
   */
  async getStatistics(params = {}) {
    const { startDate, endDate, contentType } = params;
    
    const filters = {};
    if (startDate || endDate) {
      filters.timestamp = {};
      if (startDate) filters.timestamp.$gte = new Date(startDate);
      if (endDate) filters.timestamp.$lte = new Date(endDate);
    }
    if (contentType) filters.contentType = contentType;

    try {
      const query = strapi.db.query('plugin::audit-logs.audit-log');
      
      const [total, actionStats] = await Promise.all([
        query.count({ where: filters }),
        // Get action statistics
        strapi.db.connection.raw(`
          SELECT action, COUNT(*) as count 
          FROM audit_logs 
          ${Object.keys(filters).length > 0 ? 'WHERE ' + this.buildWhereClause(filters) : ''}
          GROUP BY action
        `)
      ]);

      return {
        total,
        actions: actionStats.rows || actionStats,
      };
    } catch (error) {
      strapi.log.error('Error fetching audit statistics:', error);
      throw new Error('Failed to fetch audit statistics');
    }
  },

  /**
   * Clean up old audit logs
   */
  async cleanupOldLogs(retentionDays = 365) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - retentionDays);
    
    try {
      const deletedCount = await strapi.db.query('plugin::audit-logs.audit-log').deleteMany({
        where: {
          timestamp: {
            $lt: cutoffDate
          }
        }
      });
      
      strapi.log.info(`Cleaned up ${deletedCount} old audit log entries`);
      return deletedCount;
    } catch (error) {
      strapi.log.error('Error cleaning up old audit logs:', error);
      throw error;
    }
  },

  /**
   * Build WHERE clause for raw queries (helper method)
   */
  buildWhereClause(filters) {
    const conditions = [];
    
    if (filters.contentType) {
      conditions.push(`content_type = '${filters.contentType}'`);
    }
    if (filters.timestamp) {
      if (filters.timestamp.$gte) {
        conditions.push(`timestamp >= '${filters.timestamp.$gte.toISOString()}'`);
      }
      if (filters.timestamp.$lte) {
        conditions.push(`timestamp <= '${filters.timestamp.$lte.toISOString()}'`);
      }
    }
    
    return conditions.join(' AND ');
  },

  /**
   * Force flush any pending logs (useful for shutdown)
   */
  async forceBatchFlush() {
    if (this.pendingLogs.length > 0) {
      await this.flushBatch();
    }
  },

  /**
   * Validate user permissions to access audit logs
   */
  async validatePermissions(ctx) {
    const user = ctx.state.user;
    
    if (!user) {
      throw new Error('Forbidden');
    }

    // For now, we'll check if the user exists and is authenticated
    // In a production environment, you would implement proper RBAC checking
    // This can be enhanced to check specific roles or permissions
    
    // Basic permission check - user must be authenticated
    if (!user.id) {
      throw new Error('Forbidden');
    }

    return true;
  }
});
