migrate(
  (app) => {
    app.save(
      new Collection({
        name: 'hub_audit_events',
        type: 'base',
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: 'organization_id', type: 'text', max: 15, pattern: '^[a-z0-9]*$' },
          {
            name: 'actor_id',
            type: 'text',
            required: true,
            min: 15,
            max: 15,
            pattern: '^[a-z0-9]+$',
          },
          { name: 'target_user_id', type: 'text', max: 15, pattern: '^[a-z0-9]*$' },
          { name: 'action', type: 'text', required: true, max: 80 },
          {
            name: 'outcome',
            type: 'select',
            values: ['success', 'denied'],
            maxSelect: 1,
            required: true,
          },
          { name: 'reason', type: 'text', max: 80 },
          { name: 'old_role', type: 'text', max: 20 },
          { name: 'new_role', type: 'text', max: 20 },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_hub_audit_org_created ON hub_audit_events (organization_id, created)',
        ],
      }),
    )
  },
  (app) => {},
)
