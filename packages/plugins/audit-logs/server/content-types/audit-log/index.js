'use strict';

module.exports = {
  collectionName: 'audit_logs',
  info: {
    name: 'audit-log',
    description: 'Automated audit logging for content changes',
    singularName: 'audit-log',
    pluralName: 'audit-logs',
    displayName: 'Audit Log',
  },
  options: {
    timestamps: true,
    draftAndPublish: false,
    comment: 'Stores audit trail for all content changes in Strapi',
  },
  pluginOptions: {
    'content-manager': {
      visible: false,
    },
    'content-type-builder': {
      visible: false,
    },
  },
  attributes: {
    contentType: {
      type: 'string',
      required: true,
      maxLength: 255,
      configurable: false,
      searchable: true,
    },
    recordId: {
      type: 'string',
      required: true,
      maxLength: 255,
      configurable: false,
      searchable: true,
    },
    action: {
      type: 'enumeration',
      enum: ['create', 'update', 'delete'],
      required: true,
      configurable: false,
      searchable: true,
    },
    userId: {
      type: 'relation',
      relation: 'manyToOne',
      target: 'plugin::users-permissions.user',
      inversedBy: null,
      configurable: false,
    },
    userInfo: {
      type: 'json',
      configurable: false,
      searchable: false,
    },
    payload: {
      type: 'json',
      configurable: false,
      searchable: false,
    },
    metadata: {
      type: 'json',
      configurable: false,
      searchable: false,
    },
    timestamp: {
      type: 'datetime',
      required: true,
      configurable: false,
      searchable: true,
      default: () => new Date(),
    },
  },
};
