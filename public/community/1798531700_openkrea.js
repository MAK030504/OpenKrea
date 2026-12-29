// PocketBase migration. Copy into pb_migrations before starting a new server.
// The SDK uses the ordinary member API. Only an administrator can feature a post.
migrate((app) => {
  const members = new Collection({
    type: 'auth',
    name: 'studio_members',
    listRule: '',
    viewRule: '',
    createRule: '@request.body.emailVisibility:isset = false',
    updateRule: '@request.auth.collectionName = "studio_members" && id = @request.auth.id && @request.body.emailVisibility:changed = false && @request.body.handle:changed = false',
    deleteRule: null,
    fields: [
      { name: 'handle', type: 'text', required: true, pattern: '^[a-z0-9_]{3,32}$' },
      { name: 'bio', type: 'text', max: 240 },
    ],
    indexes: ['CREATE UNIQUE INDEX idx_studio_handle ON studio_members (handle)'],
  })
  app.save(members)
  const member = '@request.auth.collectionName = "studio_members" && @request.auth.id != ""'
  const owns = member + ' && owner = @request.auth.id'
  const direct = member + ' && (owner = @request.auth.id || viewer = @request.auth.id)'
  const relation = (name) => ({
    name, type: 'relation', required: true, maxSelect: 1,
    collectionId: members.id, cascadeDelete: true,
  })
  const fields = () => [
    relation('owner'),
    { name: 'title', type: 'text', max: 120, required: true },
    { name: 'created', type: 'autodate', onCreate: true },
  ]
  app.save(new Collection({
    type: 'base',
    name: 'studio_posts',
    listRule: '',
    viewRule: '',
    createRule: owns + ' && featured = false',
    updateRule: null,
    deleteRule: owns,
    fields: fields().concat([
      { name: 'featured', type: 'bool' },
      { name: 'category', type: 'select', required: true, maxSelect: 1, values: ['image', 'board'] },
      {
        name: 'pictures', type: 'file', maxSelect: 16, required: true, maxSize: 8000000,
        mimeTypes: ['image/png', 'image/jpeg', 'image/webp'], thumbs: ['400x400'],
      },
    ]),
  }))
  // Never infer a public post from an empty viewer relation. Private files
  // have their own collection, no public view rule and no public thumbnails.
  app.save(new Collection({
    type: 'base',
    name: 'studio_grants',
    listRule: direct,
    viewRule: direct,
    createRule: owns + ' && viewer != @request.auth.id',
    updateRule: null,
    deleteRule: owns,
    fields: fields().concat([
      relation('viewer'),
      { name: 'attachment', type: 'file', maxSelect: 1, required: true, protected: true, maxSize: 75000000 },
    ]),
  }))
}, (app) => {
  for (const name of ['studio_grants', 'studio_posts', 'studio_members'])
    app.delete(app.findCollectionByNameOrId(name))
})
