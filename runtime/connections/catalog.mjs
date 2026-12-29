// One read per grant. These descriptors are also the owner-facing setup instructions.
// URLs, verbs, request bodies and selected fields are never supplied by the caller.
const google = (scope) => ({
  setup: 'In Google OAuth Playground, enter https://www.googleapis.com/auth/' + scope +
    ' as the scope. Authorize your account and exchange the code for an access token.',
  guide: 'https://developers.google.com/oauthplayground/',
  manage: 'https://myaccount.google.com/connections',
  revoke: 'google',
})
const named = (key, name = 'name') => (result) => result[key]?.map((item) => item[name])
const meta = 'https://graph.facebook.com/v25.0/'
const business = 'https://business.facebook.com/settings/'
const fixed = (url) => () => url

export const connectors = {
  drive: {
    name: 'Google Drive', read: 'Recent file names',
    ...google('drive.metadata.readonly'),
    url: fixed('https://www.googleapis.com/drive/v3/files?q=trashed%3Dfalse&orderBy=modifiedTime%20desc&pageSize=12&fields=files(name)'),
    preview: named('files'),
  },
  docs: {
    name: 'Google Docs', read: 'Document title and opening paragraphs',
    ...google('documents.readonly'),
    field: 'Document ID', hint: 'Copy the part between /d/ and /edit in the document link.',
    url: (id) => 'https://docs.googleapis.com/v1/documents/' + id + '?fields=title,body(content(paragraph(elements(textRun(content)))))',
    preview: (doc) => doc.body?.content && [doc.title, ...doc.body.content.flatMap((part) =>
      part.paragraph ? [part.paragraph.elements.map((e) => e.textRun?.content ?? '').join('')] : [])],
  },
  sheets: {
    name: 'Google Sheets', read: 'First worksheet, cells A1 through E12',
    ...google('spreadsheets.readonly'),
    field: 'Spreadsheet ID', hint: 'Copy the part between /d/ and /edit in the sheet link.',
    url: (id) => 'https://sheets.googleapis.com/v4/spreadsheets/' + id + '/values/A1:E12',
    preview: (sheet) => sheet.range && (sheet.values ?? []).map((row) => row.join(' · ')),
  },
  gmail: {
    name: 'Gmail', read: 'Mailbox label names',
    ...google('gmail.metadata'),
    url: fixed('https://gmail.googleapis.com/gmail/v1/users/me/labels?fields=labels(name)'),
    preview: named('labels'),
  },
  slack: {
    name: 'Slack', read: 'Public channel names',
    setup: 'In your Slack app, add the channels:read bot scope. Install in the intended workspace and use the bot OAuth access token.',
    guide: 'https://api.slack.com/apps', revoke: 'slack',
    url: fixed('https://slack.com/api/conversations.list?types=public_channel&exclude_archived=true&limit=12'),
    preview: (x) => x.ok === true && named('channels')(x),
  },
  notion: {
    name: 'Notion', read: 'Shared page titles',
    setup: 'Create an internal connection with Read content, add it to the pages you want to share and use its secret.',
    guide: 'https://www.notion.so/my-integrations',
    url: fixed('https://api.notion.com/v1/search'),
    headers: { 'Notion-Version': '2025-09-03' },
    body: { page_size: 12, filter: { property: 'object', value: 'page' } },
    preview: (x) => x.results?.map((page) =>
      Object.values(page.properties).find((p) => p.type === 'title')?.title.map((t) => t.plain_text).join('') || 'Untitled'),
  },
  linear: {
    name: 'Linear', read: 'Issue numbers and titles',
    setup: 'In Settings → Security & access, create a personal API key with Read permissions for the intended teams.',
    guide: 'https://linear.app/settings/account/security', auth: 'raw',
    url: fixed('https://api.linear.app/graphql'),
    body: { query: 'query { issues(first: 12) { nodes { identifier title } } }' },
    preview: (x) => !x.errors?.length && x.data?.issues?.nodes.map((i) => i.identifier + ' · ' + i.title),
  },
  airtable: {
    name: 'Airtable', read: 'Accessible base names',
    setup: 'Create a personal access token scoped to schema.bases:read and select the intended bases.',
    guide: 'https://airtable.com/create/tokens',
    url: fixed('https://api.airtable.com/v0/meta/bases'),
    preview: named('bases'),
  },
  webflow: {
    name: 'Webflow', read: 'Site names',
    setup: 'In Site settings → Apps & integrations, create an API token with sites:read access.',
    guide: 'https://webflow.com/dashboard',
    url: fixed('https://api.webflow.com/v2/sites'),
    preview: named('sites', 'displayName'),
  },
  pinterest: {
    name: 'Pinterest', read: 'Board names',
    setup: 'In your Pinterest developer app, generate a production access token with boards:read for your own account.',
    guide: 'https://developers.pinterest.com/apps/',
    url: fixed('https://api.pinterest.com/v5/boards?page_size=12'),
    preview: named('items'),
  },
  'meta-ads': {
    name: 'Meta Ads', read: 'Ad account names',
    setup: 'Choose your Marketing API app in Graph API Explorer and generate a user access token with ads_read for your ad accounts.',
    guide: 'https://developers.facebook.com/tools/explorer/', manage: 'https://www.facebook.com/settings?tab=business_tools',
    url: fixed(meta + 'me/adaccounts?fields=name&limit=12'),
    preview: named('data'),
  },
  dropbox: {
    name: 'Dropbox', read: 'Top-level file and folder names',
    setup: 'In your scoped Dropbox app, enable files.metadata.read. Under Settings → OAuth 2, generate a short-lived access token.',
    guide: 'https://www.dropbox.com/developers/apps', manage: 'https://www.dropbox.com/account/connected_apps', revoke: 'dropbox',
    url: fixed('https://api.dropboxapi.com/2/files/list_folder'),
    body: { path: '', limit: 12 },
    preview: named('entries'),
  },
  onedrive: {
    name: 'OneDrive', read: 'Top-level file and folder names',
    setup: 'Sign in to Microsoft Graph Explorer with delegated Files.Read permission and open the Access token tab.',
    guide: 'https://developer.microsoft.com/en-us/graph/graph-explorer', manage: 'https://myapplications.microsoft.com/',
    url: fixed('https://graph.microsoft.com/v1.0/me/drive/root/children?$select=name&$top=12'),
    preview: named('value'),
  },
  github: {
    name: 'GitHub', read: 'Repository names',
    setup: 'Generate a fine-grained personal access token with Metadata read access. Select only the repositories you want.',
    guide: 'https://github.com/settings/personal-access-tokens',
    url: fixed('https://api.github.com/user/repos?sort=updated&per_page=12'),
    headers: { Accept: 'application/vnd.github+json' },
    preview: (repos) => repos.map((repo) => repo.full_name),
  },
  'whatsapp-business': {
    name: 'WhatsApp Business', read: 'Message template names',
    setup: 'In Meta Business settings, assign the WhatsApp account to a system user. Generate a token with whatsapp_business_management.',
    guide: business, field: 'WhatsApp Business account ID', numeric: true,
    hint: 'Use the numeric business account ID from WhatsApp Manager.',
    url: (id) => meta + id + '/message_templates?fields=name&limit=12',
    preview: named('data'),
  },
  youtube: {
    name: 'YouTube', read: 'Your channel titles and descriptions',
    ...google('youtube.readonly'),
    url: fixed('https://www.googleapis.com/youtube/v3/channels?mine=true&part=snippet&maxResults=12'),
    preview: (x) => x.items?.map(({snippet}) => snippet.title + ' · ' + snippet.description),
  },
  supabase: {
    name: 'Supabase', read: 'Project names',
    setup: 'In Account preferences → Access tokens, generate a management token with projects:read. Do not use a project service key.',
    guide: 'https://supabase.com/dashboard/account/tokens',
    url: fixed('https://api.supabase.com/v1/projects'),
    preview: (projects) => projects.map((p) => p.name),
  },
  'tiktok-ads': {
    name: 'TikTok Ads', read: 'Campaign names',
    setup: 'Use your TikTok for Business developer app to authorize the selected advertiser for Marketing API campaign reads. Use its access token.',
    guide: 'https://business-api.tiktok.com/portal/', field: 'Advertiser ID', numeric: true,
    hint: 'Use the numeric account ID from TikTok Ads Manager.', auth: 'access-token',
    url: (id) => 'https://business-api.tiktok.com/open_api/v1.3/campaign/get/?advertiser_id=' + id + '&page_size=12',
    preview: (x) => x.code === 0 && named('list', 'campaign_name')(x.data),
  },
  manychat: {
    name: 'ManyChat', read: 'Page tag names',
    setup: 'In your ManyChat page, open Settings → API and use the API key for this page. A plan with API access is required.',
    guide: 'https://app.manychat.com/',
    url: fixed('https://api.manychat.com/fb/page/getTags'),
    preview: (x) => x.status === 'success' && named('data')(x),
  },
  'frame-io': {
    name: 'Frame.io', read: 'Account names',
    setup: 'In an Adobe Developer Console project with the Frame.io V4 API, use an Adobe OAuth user access token for your Frame.io account.',
    guide: 'https://developer.adobe.com/console/',
    url: fixed('https://api.frame.io/v4/accounts?page_size=12'),
    preview: named('data', 'display_name'),
  },
  figma: {
    name: 'Figma', read: 'File and page names',
    setup: 'In Figma Settings → Security, create a personal access token with file_content:read.',
    guide: 'https://www.figma.com/settings', field: 'File key', auth: 'x-figma-token',
    hint: 'Copy the part after /design/ and before the next slash in the file link.',
    url: (id) => 'https://api.figma.com/v1/files/' + id + '?depth=1',
    preview: (x) => [x.name, ...named('children')(x.document)],
  },
}
