'use strict';

module.exports = async ({ strapi }) => {
  try {
    strapi.log.info('Initializing Audit Logs plugin...');

    // Create database indexes for optimal query performance
    await createDatabaseIndexes(strapi);

    // Register audit log permissions
    await registerPermissions(strapi);

    // Register the audit logger middleware
    await registerMiddleware(strapi);

    // Setup cleanup tasks if enabled
    await setupCleanupTasks(strapi);

    // Setup graceful shutdown handler
    setupGracefulShutdown(strapi);

    strapi.log.info('Audit Logs plugin initialized successfully');
  } catch (error) {
    strapi.log.error('Failed to initialize Audit Logs plugin:', error);
    throw error;
  }
};

/**
 * Create optimized database indexes for audit logs
 */
async function createDatabaseIndexes(strapi) {
  const config = strapi.plugin('audit-logs').config('auditLog', {});
  
  if (!config.enableIndexing) {
    strapi.log.debug('Database indexing disabled for audit logs');
    return;
  }

  try {
    const db = strapi.db;
    const tableName = 'audit_logs';

    // Check if table exists
    const tableExists = await db.connection.schema.hasTable(tableName);
    if (!tableExists) {
      strapi.log.debug('Audit logs table does not exist yet, skipping index creation');
      return;
    }

    // Define indexes for optimal query performance
    const indexes = [
      {
        name: 'audit_logs_content_type_idx',
        columns: ['content_type'],
        type: 'btree'
      },
      {
        name: 'audit_logs_user_id_idx',
        columns: ['user_id'],
        type: 'btree'
      },
      {
        name: 'audit_logs_action_idx',
        columns: ['action'],
        type: 'btree'
      },
      {
        name: 'audit_logs_timestamp_idx',
        columns: ['timestamp'],
        type: 'btree'
      },
      {
        name: 'audit_logs_record_id_idx',
        columns: ['record_id'],
        type: 'btree'
      },
      // Composite indexes for common query patterns
      {
        name: 'audit_logs_content_type_timestamp_idx',
        columns: ['content_type', 'timestamp'],
        type: 'btree'
      },
      {
        name: 'audit_logs_user_timestamp_idx',
        columns: ['user_id', 'timestamp'],
        type: 'btree'
      },
      {
        name: 'audit_logs_action_timestamp_idx',
        columns: ['action', 'timestamp'],
        type: 'btree'
      },
      {
        name: 'audit_logs_record_lookup_idx',
        columns: ['content_type', 'record_id', 'timestamp'],
        type: 'btree'
      }
    ];

    // Create indexes if they don't exist
    for (const index of indexes) {
      try {
        const indexExists = await checkIndexExists(db, tableName, index.name);
        
        if (!indexExists) {
          await db.connection.schema.table(tableName, (table) => {
            if (index.columns.length === 1) {
              table.index(index.columns[0], index.name);
            } else {
              table.index(index.columns, index.name);
            }
          });
          strapi.log.debug(`Created index: ${index.name}`);
        } else {
          strapi.log.debug(`Index already exists: ${index.name}`);
        }
      } catch (error) {
        strapi.log.warn(`Failed to create index ${index.name}:`, error.message);
      }
    }

    strapi.log.info('Database indexes for audit logs created successfully');
  } catch (error) {
    strapi.log.error('Failed to create database indexes:', error);
  }
}

/**
 * Check if an index exists
 */
async function checkIndexExists(db, tableName, indexName) {
  try {
    const client = db.connection.client.config.client;
    
    if (client === 'mysql' || client === 'mysql2') {
      const result = await db.connection.raw(`
        SELECT COUNT(*) as count 
        FROM information_schema.statistics 
        WHERE table_schema = DATABASE() 
        AND table_name = ? 
        AND index_name = ?
      `, [tableName, indexName]);
      return result[0][0].count > 0;
    } else if (client === 'pg') {
      const result = await db.connection.raw(`
        SELECT COUNT(*) as count 
        FROM pg_indexes 
        WHERE tablename = ? 
        AND indexname = ?
      `, [tableName, indexName]);
      return result.rows[0].count > 0;
    } else if (client === 'sqlite3') {
      const result = await db.connection.raw(`
        SELECT COUNT(*) as count 
        FROM sqlite_master 
        WHERE type = 'index' 
        AND name = ?
      `, [indexName]);
      return result[0].count > 0;
    }
    
    return false;
  } catch (error) {
    strapi.log.debug(`Could not check if index exists: ${error.message}`);
    return false;
  }
}

/**
 * Register audit log permissions
 */
async function registerPermissions(strapi) {
  try {
    const actions = [
      {
        section: 'plugins',
        displayName: 'Read audit logs',
        uid: 'plugin::audit-logs.read',
        pluginName: 'audit-logs',
      }
    ];

    await strapi.admin.services.permission.actionProvider.registerMany(actions);
    strapi.log.debug('Audit log permissions registered');
  } catch (error) {
    strapi.log.error('Failed to register audit log permissions:', error);
  }
}

/**
 * Register the audit logger middleware
 */
async function registerMiddleware(strapi) {
  try {
    const config = strapi.plugin('audit-logs').config('auditLog', {});
    
    if (!config.enabled) {
      strapi.log.info('Audit logging is disabled');
      return;
    }

    // Register the middleware globally
    strapi.server.use(
      strapi.plugin('audit-logs').middleware('audit-logger')(config, { strapi })
    );

    strapi.log.debug('Audit logger middleware registered');
  } catch (error) {
    strapi.log.error('Failed to register audit logger middleware:', error);
  }
}

/**
 * Setup cleanup tasks for old audit logs
 */
async function setupCleanupTasks(strapi) {
  const config = strapi.plugin('audit-logs').config('auditLog', {});
  
  if (!config.enableAutoCleanup) {
    strapi.log.debug('Auto cleanup is disabled for audit logs');
    return;
  }

  try {
    // Setup periodic cleanup using cron-like scheduling
    const cleanupInterval = config.cleanupInterval || '0 2 * * *'; // Daily at 2 AM
    const retentionDays = config.retentionDays || 365;

    // For simplicity, we'll use a basic interval instead of a full cron implementation
    const cleanupIntervalMs = 24 * 60 * 60 * 1000; // 24 hours

    const cleanupTask = async () => {
      try {
        strapi.log.info('Starting audit logs cleanup task...');
        const deletedCount = await strapi.plugin('audit-logs').service('audit-log').cleanupOldLogs(retentionDays);
        strapi.log.info(`Cleanup completed: ${deletedCount} old audit log entries removed`);
      } catch (error) {
        strapi.log.error('Audit logs cleanup task failed:', error);
      }
    };

    // Run cleanup task periodically
    setInterval(cleanupTask, cleanupIntervalMs);
    
    strapi.log.debug('Audit logs cleanup task scheduled');
  } catch (error) {
    strapi.log.error('Failed to setup cleanup tasks:', error);
  }
}

/**
 * Setup graceful shutdown handler to flush pending logs
 */
function setupGracefulShutdown(strapi) {
  const gracefulShutdown = async () => {
    try {
      strapi.log.info('Flushing pending audit logs before shutdown...');
      await strapi.plugin('audit-logs').service('audit-log').forceBatchFlush();
      strapi.log.info('Audit logs flushed successfully');
    } catch (error) {
      strapi.log.error('Failed to flush audit logs during shutdown:', error);
    }
  };

  // Register shutdown handlers
  process.on('SIGTERM', gracefulShutdown);
  process.on('SIGINT', gracefulShutdown);
  process.on('SIGUSR2', gracefulShutdown); // For nodemon restarts
}
