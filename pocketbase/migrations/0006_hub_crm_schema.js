// Fundação do Hub de Comunicação (fase 1): contatos, etiquetas, listas, instâncias e métricas.
// Idempotente: cada coleção só é criada se ainda não existir.
function exists(app, name) {
  try {
    app.findCollectionByNameOrId(name)
    return true
  } catch (_) {
    return false
  }
}

const SIGNED_IN = "@request.auth.id != ''"

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    if (!users.fields.getByName('profile')) {
      users.fields.add(
        new SelectField({
          name: 'profile',
          values: ['Admin', 'Gestor', 'Atendente'],
          maxSelect: 1,
          required: false,
        }),
      )
      app.save(users)
    }

    if (!exists(app, 'contacts')) {
      const users2 = app.findCollectionByNameOrId('users')
      app.save(
        new Collection({
          name: 'contacts',
          type: 'base',
          listRule: SIGNED_IN,
          viewRule: SIGNED_IN,
          createRule: SIGNED_IN,
          updateRule: SIGNED_IN,
          deleteRule: SIGNED_IN,
          fields: [
            { name: 'name', type: 'text', required: true, max: 160 },
            { name: 'phone', type: 'text', required: true, max: 20 },
            { name: 'email', type: 'email' },
            { name: 'company', type: 'text', max: 160 },
            { name: 'document', type: 'text', max: 18 },
            {
              name: 'source',
              type: 'select',
              values: ['manual', 'csv', 'api', 'whatsapp'],
              maxSelect: 1,
            },
            {
              name: 'owner',
              type: 'relation',
              collectionId: users2.id,
              maxSelect: 1,
              cascadeDelete: false,
            },
            { name: 'custom_fields', type: 'json', maxSize: 20000 },
            { name: 'opt_in', type: 'bool' },
            { name: 'last_contact_at', type: 'date' },
            { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
            { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
          ],
          indexes: ['CREATE UNIQUE INDEX idx_contacts_phone ON contacts (phone)'],
        }),
      )
    }

    if (!exists(app, 'tags')) {
      app.save(
        new Collection({
          name: 'tags',
          type: 'base',
          listRule: SIGNED_IN,
          viewRule: SIGNED_IN,
          createRule: SIGNED_IN,
          updateRule: SIGNED_IN,
          deleteRule: SIGNED_IN,
          fields: [
            { name: 'name', type: 'text', required: true, max: 60 },
            { name: 'color', type: 'text', required: true, max: 9 },
            { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
            { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
          ],
          indexes: ['CREATE UNIQUE INDEX idx_tags_name ON tags (name)'],
        }),
      )
    }

    if (!exists(app, 'contact_tags')) {
      const contacts = app.findCollectionByNameOrId('contacts')
      const tags = app.findCollectionByNameOrId('tags')
      app.save(
        new Collection({
          name: 'contact_tags',
          type: 'base',
          listRule: SIGNED_IN,
          viewRule: SIGNED_IN,
          createRule: SIGNED_IN,
          updateRule: SIGNED_IN,
          deleteRule: SIGNED_IN,
          fields: [
            {
              name: 'contact',
              type: 'relation',
              collectionId: contacts.id,
              required: true,
              maxSelect: 1,
              cascadeDelete: true,
            },
            {
              name: 'tag',
              type: 'relation',
              collectionId: tags.id,
              required: true,
              maxSelect: 1,
              cascadeDelete: true,
            },
            { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          ],
          indexes: ['CREATE UNIQUE INDEX idx_contact_tags_pair ON contact_tags (contact, tag)'],
        }),
      )
    }

    if (!exists(app, 'lists')) {
      app.save(
        new Collection({
          name: 'lists',
          type: 'base',
          listRule: SIGNED_IN,
          viewRule: SIGNED_IN,
          createRule: SIGNED_IN,
          updateRule: SIGNED_IN,
          deleteRule: SIGNED_IN,
          fields: [
            { name: 'name', type: 'text', required: true, max: 120 },
            {
              name: 'kind',
              type: 'select',
              values: ['static', 'dynamic'],
              maxSelect: 1,
              required: true,
            },
            { name: 'description', type: 'text', max: 500 },
            { name: 'filter', type: 'json', maxSize: 5000 },
            { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
            { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
          ],
          indexes: [],
        }),
      )
    }

    if (!exists(app, 'list_members')) {
      const lists = app.findCollectionByNameOrId('lists')
      const contacts = app.findCollectionByNameOrId('contacts')
      app.save(
        new Collection({
          name: 'list_members',
          type: 'base',
          listRule: SIGNED_IN,
          viewRule: SIGNED_IN,
          createRule: SIGNED_IN,
          updateRule: SIGNED_IN,
          deleteRule: SIGNED_IN,
          fields: [
            {
              name: 'list',
              type: 'relation',
              collectionId: lists.id,
              required: true,
              maxSelect: 1,
              cascadeDelete: true,
            },
            {
              name: 'contact',
              type: 'relation',
              collectionId: contacts.id,
              required: true,
              maxSelect: 1,
              cascadeDelete: true,
            },
            { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          ],
          indexes: ['CREATE UNIQUE INDEX idx_list_members_pair ON list_members (list, contact)'],
        }),
      )
    }

    if (!exists(app, 'instances')) {
      app.save(
        new Collection({
          name: 'instances',
          type: 'base',
          listRule: SIGNED_IN,
          viewRule: SIGNED_IN,
          createRule: "@request.auth.profile = 'Admin'",
          updateRule: "@request.auth.profile = 'Admin'",
          deleteRule: "@request.auth.profile = 'Admin'",
          fields: [
            { name: 'name', type: 'text', required: true, max: 120 },
            {
              name: 'provider',
              type: 'select',
              values: ['cloud_api', 'evolution_api'],
              maxSelect: 1,
              required: true,
            },
            {
              name: 'status',
              type: 'select',
              values: ['connected', 'disconnected', 'needs_attention'],
              maxSelect: 1,
              required: true,
            },
            { name: 'phone', type: 'text', max: 20 },
            { name: 'phone_number_id', type: 'text', max: 60 },
            { name: 'waba_id', type: 'text', max: 60 },
            { name: 'evolution_url', type: 'text', max: 300 },
            { name: 'evolution_instance', type: 'text', max: 120 },
            { name: 'last_checked_at', type: 'date' },
            { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
            { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
          ],
          indexes: [],
        }),
      )
    }

    if (!exists(app, 'message_daily_stats')) {
      app.save(
        new Collection({
          name: 'message_daily_stats',
          type: 'base',
          listRule: SIGNED_IN,
          viewRule: SIGNED_IN,
          createRule: null,
          updateRule: null,
          deleteRule: null,
          fields: [
            { name: 'day', type: 'date', required: true },
            { name: 'sent', type: 'number', min: 0 },
            { name: 'received', type: 'number', min: 0 },
            { name: 'replied', type: 'number', min: 0 },
            { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          ],
          indexes: ['CREATE UNIQUE INDEX idx_daily_stats_day ON message_daily_stats (day)'],
        }),
      )
    }
  },
  (app) => {
    for (const name of [
      'message_daily_stats',
      'instances',
      'list_members',
      'lists',
      'contact_tags',
      'tags',
      'contacts',
    ]) {
      try {
        app.delete(app.findCollectionByNameOrId(name))
      } catch (_) {}
    }
  },
)
