'use strict';

const { isEmpty, isNil, pick, omit } = require('lodash');

module.exports = (config, { strapi }) => {
  return async (ctx, next) => {
    // Skip if audit logging is disabled
    if (!strapi.plugin('audit-logs').config('auditLog.enabled', true)) {
      return next();
    }

    // Only process Content API requests
    if (!ctx.request.url.startsWith('/api/')) {
      return next();
    }

    // Skip non-CRUD operations
    const method = ctx.request.method.toLowerCase();
    if (!['post', 'put', 'delete'].includes(method)) {
      return next();
    }

    // Extract content type from URL
    const contentType = extractContentTypeFromUrl(ctx.request.url);
    if (!contentType) {
      return next();
    }

    // Check if content type is excluded from logging
    const excludedTypes = strapi.plugin('audit-logs').config('auditLog.excludeContentTypes', []);
    if (excludedTypes.includes(contentType)) {
      return next();
    }

    // Capture request metadata
    const metadata = {
      ip: ctx.request.ip || ctx.request.socket?.remoteAddress,
      userAgent: ctx.request.headers['user-agent'],
      requestId: ctx.request.headers['x-request-id'] || generateRequestId(),
      url: ctx.request.url,
      method: ctx.request.method,
    };

    // Extract user information
    const user = ctx.state.user;
    const userInfo = user ? {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role?.name || user.role?.type,
    } : null;

    let beforeData = null;
    let recordId = null;
    let action = null;

    try {
      // Determine action and record ID
      if (method === 'post') {
        action = 'create';
      } else if (method === 'put') {
        action = 'update';
        recordId = extractRecordIdFromUrl(ctx.request.url);
        
        // Fetch existing data for comparison
        if (recordId) {
          try {
            beforeData = await strapi.entityService.findOne(contentType, recordId);
          } catch (error) {
            strapi.log.debug('Could not fetch existing record for audit:', error.message);
          }
        }
      } else if (method === 'delete') {
        action = 'delete';
        recordId = extractRecordIdFromUrl(ctx.request.url);
        
        // Fetch data before deletion
        if (recordId) {
          try {
            beforeData = await strapi.entityService.findOne(contentType, recordId);
          } catch (error) {
            strapi.log.debug('Could not fetch record for deletion audit:', error.message);
          }
        }
      }

      // Execute the original request
      await next();

      // Only log if the request was successful
      if (ctx.response.status >= 200 && ctx.response.status < 300) {
        await logAuditEntry({
          contentType,
          recordId,
          action,
          user,
          userInfo,
          beforeData,
          afterData: ctx.response.body?.data || ctx.response.body,
          requestData: ctx.request.body,
          metadata,
          strapi
        });
      }
    } catch (error) {
      // Log the error but don't prevent the original request from failing
      strapi.log.error('Audit logging middleware error:', error);
      throw error; // Re-throw to maintain original error handling
    }
  };
};

/**
 * Log audit entry with appropriate payload based on action
 */
async function logAuditEntry({
  contentType,
  recordId,
  action,
  user,
  userInfo,
  beforeData,
  afterData,
  requestData,
  metadata,
  strapi
}) {
  try {
    let payload = null;
    let finalRecordId = recordId;

    // Prepare payload based on action type
    switch (action) {
      case 'create':
        payload = sanitizePayload(afterData);
        finalRecordId = afterData?.id || afterData?.documentId || recordId;
        break;
        
      case 'update':
        if (beforeData && afterData) {
          // Calculate diff for updates
          payload = calculateDiff(beforeData, afterData);
        } else {
          // Fallback to request data if we couldn't fetch before state
          payload = sanitizePayload(requestData?.data || requestData);
        }
        finalRecordId = afterData?.id || afterData?.documentId || beforeData?.id || recordId;
        break;
        
      case 'delete':
        payload = sanitizePayload(beforeData);
        finalRecordId = beforeData?.id || beforeData?.documentId || recordId;
        break;
    }

    // Skip logging if we couldn't determine the record ID
    if (!finalRecordId) {
      strapi.log.debug('Skipping audit log - could not determine record ID');
      return;
    }

    // Create audit log entry
    const auditEntry = {
      contentType,
      recordId: String(finalRecordId),
      action,
      userId: user?.id || null,
      userInfo,
      payload,
      metadata,
      timestamp: new Date(),
    };

    // Use the audit log service to handle batching
    await strapi.plugin('audit-logs').service('audit-log').logAuditEntry(auditEntry);
    
  } catch (error) {
    strapi.log.error('Failed to create audit log entry:', error);
  }
}

/**
 * Extract content type from API URL
 */
function extractContentTypeFromUrl(url) {
  // Handle both /api/content-type and /api/content-type/id patterns
  const match = url.match(/^\/api\/([^\/\?]+)/);
  if (match) {
    const apiName = match[1];
    // Convert kebab-case to content type format
    return `api::${apiName}.${apiName}`;
  }
  return null;
}

/**
 * Extract record ID from URL
 */
function extractRecordIdFromUrl(url) {
  // Handle /api/content-type/id pattern
  const match = url.match(/^\/api\/[^\/]+\/([^\/\?]+)/);
  return match ? match[1] : null;
}

/**
 * Generate a unique request ID
 */
function generateRequestId() {
  return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Calculate differences between before and after data
 */
function calculateDiff(before, after) {
  const diff = {};
  const beforeClean = sanitizePayload(before);
  const afterClean = sanitizePayload(after);
  
  // Find changed fields
  for (const key in afterClean) {
    if (beforeClean[key] !== afterClean[key]) {
      diff[key] = {
        from: beforeClean[key],
        to: afterClean[key]
      };
    }
  }
  
  // Find removed fields
  for (const key in beforeClean) {
    if (!(key in afterClean)) {
      diff[key] = {
        from: beforeClean[key],
        to: null
      };
    }
  }
  
  return diff;
}

/**
 * Sanitize payload by removing sensitive data and system fields
 */
function sanitizePayload(data) {
  if (!data || typeof data !== 'object') {
    return data;
  }

  // Fields to exclude from audit logs
  const excludeFields = [
    'password',
    'resetPasswordToken',
    'confirmationToken',
    'createdAt',
    'updatedAt',
    'publishedAt',
    'createdBy',
    'updatedBy'
  ];

  // Deep clone and sanitize
  const sanitized = JSON.parse(JSON.stringify(data));
  
  function removeFields(obj) {
    if (Array.isArray(obj)) {
      return obj.map(removeFields);
    } else if (obj && typeof obj === 'object') {
      const cleaned = {};
      for (const [key, value] of Object.entries(obj)) {
        if (!excludeFields.includes(key)) {
          cleaned[key] = removeFields(value);
        }
      }
      return cleaned;
    }
    return obj;
  }
  
  return removeFields(sanitized);
}
