'use strict';

module.exports = {
  default: {
    auditLog: {
      // Enable or disable audit logging globally
      enabled: true,
      
      // Content types to exclude from audit logging
      excludeContentTypes: [
        'admin::user',
        'admin::role',
        'admin::permission',
        'admin::api-token',
        'admin::api-token-permission',
        'admin::transfer-token',
        'admin::transfer-token-permission',
        'plugin::upload.file',
        'plugin::upload.folder',
        'plugin::audit-logs.audit-log', // Prevent recursive logging
      ],
      
      // Data retention settings
      retentionDays: 365, // Keep audit logs for 1 year by default
      
      // Performance settings
      batchSize: 100, // Number of logs to batch before writing to database
      batchTimeout: 5000, // Timeout in milliseconds for batch processing
      
      // Payload capture settings
      capturePayload: true, // Whether to capture request/response payloads
      captureMetadata: true, // Whether to capture request metadata (IP, user agent, etc.)
      
      // Security settings
      sanitizePayload: true, // Remove sensitive fields from payloads
      excludeFields: [
        'password',
        'resetPasswordToken',
        'confirmationToken',
        'accessToken',
        'refreshToken',
        'jwt',
        'secret',
        'key',
        'token'
      ],
      
      // Database optimization
      enableIndexing: true, // Create database indexes for performance
      
      // Cleanup settings
      enableAutoCleanup: false, // Automatically clean up old logs
      cleanupInterval: '0 2 * * *', // Cron expression for cleanup (daily at 2 AM)
    }
  },
  
  validator(config) {
    // Validate configuration options
    if (typeof config.auditLog !== 'object') {
      throw new Error('auditLog configuration must be an object');
    }
    
    if (typeof config.auditLog.enabled !== 'boolean') {
      throw new Error('auditLog.enabled must be a boolean');
    }
    
    if (!Array.isArray(config.auditLog.excludeContentTypes)) {
      throw new Error('auditLog.excludeContentTypes must be an array');
    }
    
    if (typeof config.auditLog.retentionDays !== 'number' || config.auditLog.retentionDays < 1) {
      throw new Error('auditLog.retentionDays must be a positive number');
    }
    
    if (typeof config.auditLog.batchSize !== 'number' || config.auditLog.batchSize < 1) {
      throw new Error('auditLog.batchSize must be a positive number');
    }
    
    if (typeof config.auditLog.batchTimeout !== 'number' || config.auditLog.batchTimeout < 1000) {
      throw new Error('auditLog.batchTimeout must be at least 1000 milliseconds');
    }
  }
};
