export const name = 'example-data-source'

const API = 'https://www.googleapis.com/youtube/v3/channels'

const count = (value) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

/** Checks every value before a widget sees it. A Zod schema does the same job. */
export const channelSchema = {
  parse(value) {
    const { channel, views, videos, subscribers } = value ?? {}
    if (typeof channel !== 'string' || !count(views) || !count(videos) || !(subscribers === null || count(subscribers))) {
      throw new Error('unexpected channel statistics')
    }
    return { channel, views, videos, subscribers }
  },
}

/** The service answers its counts as text, and no subscriber count when the channel hides it. */
export async function readChannel({ fetch, channel, apiKey, signal }) {
  const url = new URL(API)
  url.search = new URLSearchParams({ part: 'snippet,statistics', id: channel }).toString()
  // The key goes in a header: an address ends up in logs.
  const response = await fetch(url, { signal, headers: { 'x-goog-api-key': apiKey } })
  if (!response.ok) throw new Error(`YouTube answered ${response.status}`)
  const item = (await response.json()).items?.[0]
  if (!item) throw new Error('no channel has this ID')
  const { viewCount, videoCount, subscriberCount, hiddenSubscriberCount } = item.statistics
  return {
    channel: item.snippet.title,
    views: Number(viewCount),
    videos: Number(videoCount),
    subscribers: hiddenSubscriberCount ? null : Number(subscriberCount),
  }
}

/** @param {import('@timon-ai/sdk').PluginContext} ctx */
export function apply(ctx) {
  ctx.dataSources.register({
    id: 'channel',
    title: 'YouTube channel',
    description: 'Public totals of one YouTube channel since it was created: `channel` (its name), `views`, `videos`, `subscribers` (null when the channel hides them).',
    sample: { channel: 'Acme Workshop', views: 128400, videos: 57, subscribers: 3120 },
    schema: channelSchema,
    // The service allows a limited number of calls a day, and its totals move slowly.
    refreshSeconds: 600,
    // `ownerUserId` says whose widget it is. These totals are public, so every account gets the
    // same ones: use it as soon as a figure belongs to a person.
    async read({ signal }) {
      const channel = String(ctx.settings.get('channel') ?? '').trim()
      const apiKey = String(ctx.settings.get('apiKey') ?? '')
      if (!channel || !apiKey) throw new Error('set the channel ID and the API key in the settings of this plugin')
      // `ctx.fetch` exists only with `http:outbound`, and reaches only the hosts the operator opened.
      return readChannel({ fetch: ctx.fetch, channel, apiKey, signal })
    },
  })
}
