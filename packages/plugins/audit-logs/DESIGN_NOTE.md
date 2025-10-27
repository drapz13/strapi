# Audit Logs Plugin - Design Notes

## Overview

This document outlines the architectural decisions, design patterns, and implementation details for the Strapi Audit Logs plugin. The plugin provides comprehensive audit logging for all content changes performed through Strapi's Content API.

## Architecture Overview

### Plugin Architecture Pattern

The plugin follows Strapi's standard plugin architecture with clear separation of concerns:

```
audit-logs/
├── server/
│   ├── content-types/     # Data models and schemas
│   ├── controllers/       # HTTP request handlers
│   ├── services/          # Business logic layer
│   ├── routes/           # API endpoint definitions
│   ├── middlewares/      # Request interception logic
│   ├── config/           # Plugin configuration
│   ├── bootstrap/        # Initialization logic
│   └── register.js       # Plugin registration
└── README.md
```

This structure ensures:
- **Modularity**: Each component has a specific responsibility
- **Maintainability**: Clear separation makes the code easy to understand and modify
- **Extensibility**: New features can be added without affecting existing functionality
- **Testability**: Components can be tested in isolation

### Core Components

#### 1. Audit Logger Middleware (`middlewares/audit-logger.js`)

**Purpose**: Intercepts all Content API requests to capture CRUD operations.

**Design Decisions**:
- **Middleware Pattern**: Chosen for its non-intrusive nature and ability to intercept all requests
- **Asynchronous Processing**: Audit logging doesn't block the main request flow
- **Error Isolation**: Audit failures don't affect the original API operation
- **Smart Filtering**: Only processes relevant requests (Content API, CRUD operations)

**Key Features**:
- URL pattern matching to identify content types
- Before/after data capture for updates
- Comprehensive metadata collection
- Graceful error handling

#### 2. Audit Log Service (`services/audit-log.js`)

**Purpose**: Handles business logic for audit log creation, querying, and management.

**Design Decisions**:
- **Batch Processing**: Groups multiple audit entries for efficient database writes
- **Optimized Queries**: Uses indexed fields and parallel query execution
- **Configurable Timeouts**: Balances performance with data consistency
- **Fallback Mechanisms**: Individual inserts if batch operations fail

**Performance Optimizations**:
- Batch size: 100 entries (configurable)
- Batch timeout: 5 seconds (configurable)
- Parallel query execution for reads
- Indexed database queries

#### 3. Content Type Schema (`content-types/audit-log/index.js`)

**Purpose**: Defines the database schema for audit log entries.

**Design Decisions**:
- **Explicit Collection Name**: `audit_logs` as required by specifications
- **JSON Fields**: Flexible storage for payload and metadata
- **Indexed Fields**: Strategic indexing for query performance
- **Immutable Design**: No update/delete operations on audit logs

**Schema Design**:
```javascript
{
  contentType: String,     // Indexed for filtering
  recordId: String,        // Indexed for record lookups
  action: Enum,           // Indexed for action filtering
  timestamp: DateTime,     // Indexed for date queries
  userId: Relation,       // Indexed for user filtering
  userInfo: JSON,         // Snapshot of user data
  payload: JSON,          // Action-specific data
  metadata: JSON          // Request metadata
}
```

#### 4. REST API Controller (`controllers/audit-log.js`)

**Purpose**: Provides HTTP endpoints for audit log retrieval.

**Design Decisions**:
- **RESTful Design**: Standard HTTP methods and status codes
- **Comprehensive Filtering**: Multiple filter options for flexible querying
- **Pagination**: Efficient handling of large datasets
- **Permission Validation**: Secure access control
- **Input Validation**: Robust parameter validation and sanitization

**API Endpoints**:
- `GET /api/audit-logs` - List with filtering and pagination
- `GET /api/audit-logs/:id` - Single entry retrieval
- `GET /api/audit-logs/statistics` - Aggregate statistics
- `GET /api/audit-logs/record/:contentType/:recordId` - Record-specific logs

## Database Design

### Indexing Strategy

The plugin implements a comprehensive indexing strategy for optimal query performance:

#### Single-Column Indexes
- `content_type` - Most common filter
- `user_id` - User-specific queries
- `action` - Action-type filtering
- `timestamp` - Date-based queries and sorting
- `record_id` - Record-specific lookups

#### Composite Indexes
- `(content_type, timestamp)` - Content-specific date queries
- `(user_id, timestamp)` - User activity over time
- `(action, timestamp)` - Action-specific date queries
- `(content_type, record_id, timestamp)` - Complete record history

### Data Storage Optimization

#### JSON Field Usage
- **Payload**: Stores action-specific data efficiently
- **Metadata**: Flexible storage for request information
- **UserInfo**: Snapshot to preserve data even if user is deleted

#### Data Sanitization
- Removes sensitive fields (passwords, tokens)
- Configurable field exclusions
- Deep object sanitization

## Performance Considerations

### Batch Processing Architecture

```javascript
class BatchProcessor {
  constructor() {
    this.batchSize = 100;
    this.batchTimeout = 5000;
    this.pendingLogs = [];
    this.batchTimer = null;
  }
  
  async addEntry(entry) {
    this.pendingLogs.push(entry);
    
    if (this.pendingLogs.length >= this.batchSize) {
      await this.flushBatch();
    } else if (!this.batchTimer) {
      this.batchTimer = setTimeout(() => this.flushBatch(), this.batchTimeout);
    }
  }
}
```

**Benefits**:
- Reduces database load by grouping operations
- Maintains data consistency with timeout mechanisms
- Provides fallback for individual operations

### Query Optimization

#### Parallel Execution
```javascript
const [results, total] = await Promise.all([
  query.findMany(params),
  query.count(filters)
]);
```

#### Index-Aware Filtering
- Filters use indexed columns first
- Composite indexes for common query patterns
- Efficient date range queries

### Memory Management

- Streaming for large result sets
- Efficient JSON serialization
- Automatic cleanup of old logs
- Configurable retention policies

## Security Architecture

### Access Control

#### Permission System
- New permission: `plugin::audit-logs.read`
- Integration with Strapi's RBAC system
- JWT authentication required

#### Data Protection
- Sensitive field exclusion
- Configurable sanitization rules
- User context preservation

### Data Integrity

#### Immutable Audit Trail
- No update/delete operations on audit logs
- Append-only data model
- Tamper-evident design

#### Error Handling
- Graceful degradation on failures
- Audit failures don't affect main operations
- Comprehensive error logging

## Configuration Design

### Hierarchical Configuration

```javascript
{
  auditLog: {
    enabled: true,                    // Global toggle
    excludeContentTypes: [],          // Content filtering
    retentionDays: 365,              // Data lifecycle
    batchSize: 100,                  // Performance tuning
    capturePayload: true,            // Data capture control
    sanitizePayload: true,           // Security settings
    enableIndexing: true,            // Database optimization
    enableAutoCleanup: false         // Maintenance automation
  }
}
```

### Validation System
- Type checking for all configuration options
- Range validation for numeric values
- Array validation for exclusion lists
- Error reporting for invalid configurations

## Integration Patterns

### Middleware Integration

The plugin integrates seamlessly with Strapi's middleware stack:

```javascript
// Middleware registration in bootstrap
strapi.server.use(
  strapi.plugin('audit-logs').middleware('audit-logger')(config, { strapi })
);
```

### Service Layer Integration

Services are accessible throughout the Strapi ecosystem:

```javascript
// Usage in other plugins or custom code
const auditService = strapi.plugin('audit-logs').service('audit-log');
await auditService.logAuditEntry(entry);
```

### Database Integration

Leverages Strapi's database abstraction layer:
- Works with all supported databases (MySQL, PostgreSQL, SQLite)
- Uses Strapi's query builder for consistency
- Automatic migration handling

## Scalability Considerations

### Horizontal Scaling

The plugin is designed for horizontal scaling:
- Stateless middleware design
- Database-backed batch processing
- No in-memory state dependencies

### Vertical Scaling

Performance optimizations for high-volume scenarios:
- Configurable batch sizes
- Database connection pooling
- Efficient indexing strategies

### Data Growth Management

- Automatic cleanup mechanisms
- Configurable retention policies
- Archive-friendly data structure

## Monitoring and Observability

### Logging Strategy

- Debug logs for development
- Info logs for operational events
- Error logs for failure scenarios
- Performance metrics logging

### Health Checks

- Database connectivity monitoring
- Batch processing status
- Index performance tracking

## Future Extensibility

### Plugin Architecture

The modular design allows for future enhancements:
- Additional audit sources (Admin API, GraphQL)
- Custom field processors
- External audit destinations
- Real-time audit streaming

### API Versioning

The REST API is designed for backward compatibility:
- Versioned endpoints
- Optional parameters
- Extensible response formats

## Testing Strategy

### Unit Testing
- Service layer logic
- Utility functions
- Configuration validation

### Integration Testing
- Middleware functionality
- Database operations
- API endpoints

### Performance Testing
- Batch processing efficiency
- Query performance
- Memory usage patterns

## Deployment Considerations

### Database Migrations

The plugin handles database schema changes automatically:
- Content type registration
- Index creation
- Migration rollback support

### Configuration Management

- Environment-specific settings
- Runtime configuration updates
- Validation and error reporting

### Monitoring Requirements

- Database performance metrics
- Audit log volume tracking
- Error rate monitoring
- User access patterns

## Conclusion

The Audit Logs plugin implements a robust, scalable, and secure audit logging system for Strapi. The architecture prioritizes performance, security, and maintainability while providing comprehensive audit capabilities. The modular design ensures easy extensibility and integration with existing Strapi installations.

Key architectural strengths:
- **Performance**: Batch processing and optimized database queries
- **Security**: Comprehensive data sanitization and access control
- **Scalability**: Horizontal and vertical scaling capabilities
- **Maintainability**: Clear separation of concerns and modular design
- **Reliability**: Graceful error handling and data integrity measures

This design provides a solid foundation for enterprise-grade audit logging requirements while maintaining the flexibility and ease of use that Strapi users expect.
