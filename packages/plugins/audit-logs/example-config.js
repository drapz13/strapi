module.exports = {
  'audit-logs': {
    enabled: true,
    config: {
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
        retentionDays: 365, // Keep audit logs for 1 year
        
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
    }
  }
};
