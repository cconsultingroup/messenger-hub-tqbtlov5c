migrate(
  (app) => {
    const org = app.findCollectionByNameOrId('hub_organizations')
    app.save(
      new Collection({
        name: 'hub_memberships',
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
          {
            name: 'user',
            type: 'relation',
            collectionId: '_pb_users_auth_',
            required: true,
            maxSelect: 1,
            cascadeDelete: false,
          },
          {
            name: 'role',
            type: 'select',
            values: ['owner', 'admin', 'operator', 'viewer'],
            maxSelect: 1,
            required: true,
          },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_hub_membership_org_user ON hub_memberships (organization, user)',
          'CREATE INDEX idx_hub_membership_user_org ON hub_memberships (user, organization)',
        ],
      }),
    )
  },
  (app) => {},
)
