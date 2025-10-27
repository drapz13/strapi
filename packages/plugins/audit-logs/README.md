# Strapi Audit Logs Plugin

A comprehensive audit logging plugin for Strapi that automatically tracks all content changes performed through the Content API. This plugin captures detailed metadata for every create, update, and delete operation, providing a complete audit trail for compliance and security purposes.

## Features

- **Automatic Audit Logging**: Captures all CRUD operations on content types
- **Comprehensive Metadata**: Records user information, timestamps, IP addresses, and request details
- **Intelligent Diff Tracking**: For updates, stores only the changed fields with before/after values
- **High Performance**: Batch processing and optimized database queries with proper indexing
- **REST API**: Full-featured API for retrieving, filtering, and paginating audit logs
- **Role-Based Access Control**: Secure access with configurable permissions
- **Flexible Configuration**: Extensive configuration options for customization
- **Data Retention**: Automatic cleanup of old audit logs
- **Security**: Sanitizes sensitive data and provides configurable field exclusions

## Installation

Since this is a built-in plugin, it's automatically available in your Strapi installation. To enable it, add the plugin configuration to your `config/plugins.js` file:

```javascript
module.exports = {
  'audit-logs': {
    enabled: true,
    config: {
      auditLog: {
        enabled: true,
        excludeContentTypes: ['admin::user', 'plugin::upload.file'],
        retentionDays: 365,
        capturePayload: true,
        captureMetadata: true
      }
    }
  }
};
```

## Configuration

### Basic Configuration

```javascript
// config/plugins.js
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
          'plugin::upload.file',
          'plugin::audit-logs.audit-log' // Prevent recursive logging
        ],
        
        // Data retention (days)
        retentionDays: 365,
        
        // Performance settings
        batchSize: 100,
        batchTimeout: 5000,
        
        // Capture settings
        capturePayload: true,
        captureMetadata: true,
        
        // Security settings
        sanitizePayload: true,
        excludeFields: [
          'password',
          'resetPasswordToken',
          'confirmationToken'
        ],
        
        // Database optimization
        enableIndexing: true,
        
        // Cleanup settings
        enableAutoCleanup: false,
        cleanupInterval: '0 2 * * *' // Daily at 2 AM
      }
    }
  }
};
```

### Advanced Configuration Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `enabled` | Boolean | `true` | Enable/disable audit logging globally |
| `excludeContentTypes` | Array | `[]` | Content types to exclude from logging |
| `retentionDays` | Number | `365` | Number of days to retain audit logs |
| `batchSize` | Number | `100` | Number of logs to batch before writing |
| `batchTimeout` | Number | `5000` | Timeout (ms) for batch processing |
| `capturePayload` | Boolean | `true` | Whether to capture request/response data |
| `captureMetadata` | Boolean | `true` | Whether to capture request metadata |
| `sanitizePayload` | Boolean | `true` | Remove sensitive fields from payloads |
| `excludeFields` | Array | `[...]` | Fields to exclude from audit logs |
| `enableIndexing` | Boolean | `true` | Create database indexes for performance |
| `enableAutoCleanup` | Boolean | `false` | Automatically clean up old logs |
| `cleanupInterval` | String | `'0 2 * * *'` | Cron expression for cleanup |

## API Endpoints

### Get Audit Logs

```http
GET /api/audit-logs
```

**Query Parameters:**
- `contentType` - Filter by content type (e.g., `api::article.article`)
- `userId` - Filter by user ID
- `action` - Filter by action type (`create`, `update`, `delete`)
- `startDate` - Filter by start date (ISO 8601)
- `endDate` - Filter by end date (ISO 8601)
- `recordId` - Filter by record ID
- `page` - Page number (default: 1)
- `pageSize` - Items per page (default: 25, max: 100)
- `sort` - Sort field and order (e.g., `timestamp:desc`)

**Example Request:**
```bash
curl -X GET \
  'http://localhost:1337/api/audit-logs?contentType=api::article.article&action=update&page=1&pageSize=10' \
  -H 'Authorization: Bearer YOUR_JWT_TOKEN'
```

**Example Response:**
```json
{
  "data": [
    {
      "id": 1,
      "contentType": "api::article.article",
      "recordId": "123",
      "action": "update",
      "timestamp": "2024-01-01T12:00:00.000Z",
      "userInfo": {
        "id": 1,
        "username": "john_doe",
        "email": "john@example.com"
      },
      "payload": {
        "title": {
          "from": "Old Title",
          "to": "New Title"
        }
      },
      "metadata": {
        "ip": "192.168.1.1",
        "requestId": "req_1234567890_abc123",
        "url": "/api/articles/123",
        "method": "PUT"
      },
      "user": {
        "id": 1,
        "username": "john_doe",
        "email": "john@example.com"
      },
      "createdAt": "2024-01-01T12:00:00.000Z",
      "updatedAt": "2024-01-01T12:00:00.000Z"
    }
  ],
  "meta": {
    "pagination": {
      "page": 1,
      "pageSize": 10,
      "total": 100,
      "pageCount": 10
    }
  }
}
```

### Get Single Audit Log

```http
GET /api/audit-logs/:id
```

### Get Audit Statistics

```http
GET /api/audit-logs/statistics
```

**Query Parameters:**
- `startDate` - Start date for statistics
- `endDate` - End date for statistics
- `contentType` - Filter by content type

### Get Audit Logs for Specific Record

```http
GET /api/audit-logs/record/:contentType/:recordId
```

## Permissions

The plugin introduces a new permission: `plugin::audit-logs.read`

To grant access to audit logs:

1. Go to Settings → Roles → [Role Name]
2. Under Plugins → Audit Logs, check "Read audit logs"
3. Save the role

## Data Structure

### Audit Log Entry

Each audit log entry contains:

```javascript
{
  id: Number,                    // Unique identifier
  contentType: String,           // Content type (e.g., "api::article.article")
  recordId: String,              // ID of the affected record
  action: String,                // Action type: "create", "update", "delete"
  timestamp: Date,               // When the action occurred
  userId: Number,                // ID of the user (null for anonymous)
  userInfo: Object,              // User details snapshot
  payload: Object,               // Action-specific data
  metadata: Object,              // Request metadata
  createdAt: Date,               // When the log entry was created
  updatedAt: Date                // When the log entry was last updated
}
```

### Payload Structure by Action

**Create Action:**
```javascript
{
  payload: {
    // Full record data (sanitized)
    title: "New Article",
    content: "Article content...",
    status: "published"
  }
}
```

**Update Action:**
```javascript
{
  payload: {
    // Only changed fields with before/after values
    title: {
      from: "Old Title",
      to: "New Title"
    },
    status: {
      from: "draft",
      to: "published"
    }
  }
}
```

**Delete Action:**
```javascript
{
  payload: {
    // Full record data before deletion (sanitized)
    title: "Deleted Article",
    content: "Article content...",
    status: "published"
  }
}
```

## Performance Considerations

### Database Indexing

The plugin automatically creates optimized indexes:

- `content_type` - For filtering by content type
- `user_id` - For filtering by user
- `action` - For filtering by action type
- `timestamp` - For date-based queries and sorting
- `record_id` - For record-specific lookups
- Composite indexes for common query patterns

### Batch Processing

Audit logs are processed in batches to minimize database load:
- Default batch size: 100 entries
- Default batch timeout: 5 seconds
- Configurable via plugin settings

### Memory Usage

The plugin uses minimal memory by:
- Streaming large result sets
- Efficient JSON serialization
- Automatic cleanup of old logs

## Security Features

### Data Sanitization

Sensitive fields are automatically excluded from audit logs:
- Passwords and tokens
- System fields (createdAt, updatedAt, etc.)
- Configurable field exclusions

### Access Control

- JWT authentication required
- Role-based permissions
- User context preservation

### Data Integrity

- Immutable audit logs (no update/delete operations)
- Batch processing with fallback mechanisms
- Graceful error handling

## Troubleshooting

### Common Issues

**1. Audit logs not appearing**
- Check if the plugin is enabled in `config/plugins.js`
- Verify the content type is not in the `excludeContentTypes` list
- Check server logs for any errors

**2. Performance issues**
- Increase `batchSize` for high-volume scenarios
- Enable database indexing
- Consider excluding large content types

**3. Permission errors**
- Ensure users have the `plugin::audit-logs.read` permission
- Check JWT token validity
- Verify role configuration

### Debug Mode

Enable debug logging by setting the log level:

```javascript
// config/logger.js
module.exports = {
  level: 'debug',
  // ... other logger config
};
```

## Development

### Running Tests

```bash
npm test
```

### Building the Plugin

```bash
npm run build
```

### Linting

```bash
npm run lint
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests for new functionality
5. Submit a pull request

## License

This plugin is licensed under the MIT License. See the LICENSE file for details.

## Support

For issues and questions:
- GitHub Issues: [Create an issue](https://github.com/strapi/strapi/issues)
- Community Forum: [Strapi Community](https://forum.strapi.io)
- Documentation: [Strapi Documentation](https://docs.strapi.io)

## Changelog

### Version 5.0.0
- Initial release
- Automatic audit logging for all CRUD operations
- REST API for audit log retrieval
- Role-based access control
- High-performance batch processing
- Comprehensive configuration options
- Database optimization with indexing
- Data retention and cleanup features
