'use strict';

const { setupStrapi, cleanupStrapi } = require('@strapi/utils/testing');

describe('Audit Logs Plugin', () => {
  let strapi;

  beforeAll(async () => {
    strapi = await setupStrapi({
      plugins: {
        'audit-logs': {
          enabled: true,
          config: {
            auditLog: {
              enabled: true,
              excludeContentTypes: [],
              batchSize: 10, // Smaller batch for testing
              batchTimeout: 1000
            }
          }
        }
      }
    });
  });

  afterAll(async () => {
    await cleanupStrapi(strapi);
  });

  describe('Plugin Registration', () => {
    it('should register the audit-logs plugin', () => {
      expect(strapi.plugin('audit-logs')).toBeDefined();
    });

    it('should have all required services', () => {
      const plugin = strapi.plugin('audit-logs');
      expect(plugin.service('audit-log')).toBeDefined();
    });

    it('should have all required controllers', () => {
      const plugin = strapi.plugin('audit-logs');
      expect(plugin.controller('audit-log')).toBeDefined();
    });

    it('should have all required middlewares', () => {
      const plugin = strapi.plugin('audit-logs');
      expect(plugin.middleware('audit-logger')).toBeDefined();
    });
  });

  describe('Audit Log Service', () => {
    let auditService;

    beforeAll(() => {
      auditService = strapi.plugin('audit-logs').service('audit-log');
    });

    it('should create audit log entry', async () => {
      const entry = {
        contentType: 'api::test.test',
        recordId: '123',
        action: 'create',
        userId: 1,
        userInfo: { username: 'testuser', email: 'test@example.com' },
        payload: { title: 'Test Article' },
        metadata: { ip: '127.0.0.1', method: 'POST' }
      };

      await auditService.logAuditEntry(entry);
      
      // Force flush to ensure entry is written
      await auditService.forceBatchFlush();

      // Verify entry was created
      const logs = await auditService.findMany({
        contentType: 'api::test.test',
        recordId: '123'
      });

      expect(logs.data).toHaveLength(1);
      expect(logs.data[0].action).toBe('create');
      expect(logs.data[0].contentType).toBe('api::test.test');
    });

    it('should find audit logs with filters', async () => {
      // Create test entries
      const entries = [
        {
          contentType: 'api::article.article',
          recordId: '1',
          action: 'create',
          userId: 1,
          payload: { title: 'Article 1' }
        },
        {
          contentType: 'api::article.article',
          recordId: '2',
          action: 'update',
          userId: 1,
          payload: { title: { from: 'Old', to: 'New' } }
        }
      ];

      for (const entry of entries) {
        await auditService.logAuditEntry(entry);
      }
      await auditService.forceBatchFlush();

      // Test filtering by content type
      const articleLogs = await auditService.findMany({
        contentType: 'api::article.article'
      });
      expect(articleLogs.data.length).toBeGreaterThanOrEqual(2);

      // Test filtering by action
      const createLogs = await auditService.findMany({
        action: 'create'
      });
      expect(createLogs.data.length).toBeGreaterThanOrEqual(1);
    });

    it('should handle pagination correctly', async () => {
      const logs = await auditService.findMany({
        page: 1,
        pageSize: 5
      });

      expect(logs.meta.pagination.page).toBe(1);
      expect(logs.meta.pagination.pageSize).toBe(5);
      expect(logs.data.length).toBeLessThanOrEqual(5);
    });

    it('should validate sort parameters', () => {
      expect(auditService.parseSortParam('timestamp:desc')).toEqual({
        timestamp: 'desc'
      });
      
      expect(auditService.parseSortParam('invalid:asc')).toEqual({
        timestamp: 'desc'
      });
    });
  });

  describe('Configuration', () => {
    it('should have default configuration', () => {
      const config = strapi.plugin('audit-logs').config('auditLog');
      expect(config.enabled).toBe(true);
      expect(Array.isArray(config.excludeContentTypes)).toBe(true);
      expect(typeof config.retentionDays).toBe('number');
    });

    it('should validate configuration', () => {
      const configModule = require('../config');
      
      expect(() => {
        configModule.validator({
          auditLog: {
            enabled: 'invalid' // Should be boolean
          }
        });
      }).toThrow();
    });
  });

  describe('Middleware', () => {
    it('should create middleware function', () => {
      const middleware = strapi.plugin('audit-logs').middleware('audit-logger');
      expect(typeof middleware).toBe('function');
      
      const middlewareInstance = middleware({}, { strapi });
      expect(typeof middlewareInstance).toBe('function');
    });
  });

  describe('Content Type', () => {
    it('should have audit-log content type registered', () => {
      const contentType = strapi.contentType('plugin::audit-logs.audit-log');
      expect(contentType).toBeDefined();
      expect(contentType.collectionName).toBe('audit_logs');
    });

    it('should have correct schema attributes', () => {
      const contentType = strapi.contentType('plugin::audit-logs.audit-log');
      const attributes = contentType.attributes;
      
      expect(attributes.contentType).toBeDefined();
      expect(attributes.recordId).toBeDefined();
      expect(attributes.action).toBeDefined();
      expect(attributes.timestamp).toBeDefined();
      expect(attributes.payload).toBeDefined();
      expect(attributes.metadata).toBeDefined();
    });
  });
});

/**
 * Integration tests for API endpoints
 * These would require a full Strapi instance with authentication
 */
describe('Audit Logs API Integration', () => {
  // These tests would be implemented with supertest or similar
  // for full HTTP endpoint testing
  
  it.todo('should require authentication for audit log endpoints');
  it.todo('should return paginated audit logs');
  it.todo('should filter audit logs by query parameters');
  it.todo('should return 404 for non-existent audit log entries');
  it.todo('should validate query parameters');
});
