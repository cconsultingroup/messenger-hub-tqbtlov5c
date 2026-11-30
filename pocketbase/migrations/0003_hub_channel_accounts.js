migrate(
  (app) => {
    const org = app.findCollectionByNameOrId('hub_organizations')
    app.save(
      new Collection({
        name: 'hub_channel_accounts',
        type: 'base',
        listRule: null,
        viewRule: null,
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          {
            name: 'organization',
            type: 'relation',
            collectionId: org.id,
            required: true,
            maxSelect: 1,
            cascadeDelete: false,
          },
          { name: 'channel', type: 'select', values: ['whatsapp'], maxSelect: 1, required: true },
          { name: 'label', type: 'text', required: true, max: 120 },
          {
            name: 'status',
            type: 'select',
            values: ['disconnected', 'needs_attention'],
            maxSelect: 1,
            required: true,
          },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE INDEX idx_hub_accounts_org ON hub_channel_accounts (organization, id)'],
      }),
    )
  },
  (app) => {},
)
