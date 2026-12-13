import { NextResponse } from 'next/server'

export const revalidate = 900

type EspnArticle = {
  headline?: unknown
  description?: unknown
  published?: unknown
  images?: { url?: unknown }[]
  links?: { web?: { href?: unknown } }
}

function safeHttpsUrl(value: unknown) {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

export async function GET() {
  try {
    const response = await fetch('https://site.api.espn.com/apis/site/v2/sports/football/nfl/news?limit=8', {
      headers: { Accept: 'application/json' },
      next: { revalidate },
    })
    if (!response.ok) throw new Error(`ESPN returned ${response.status}`)

    const payload: unknown = await response.json()
    const rawArticles = payload && typeof payload === 'object' && 'articles' in payload && Array.isArray(payload.articles)
      ? payload.articles as EspnArticle[]
      : []
    const articles = rawArticles.flatMap((article, index) => {
      const headline = typeof article.headline === 'string' ? article.headline.trim() : ''
      const url = safeHttpsUrl(article.links?.web?.href)
      if (!headline || !url) return []
      const articleUrl = new URL(url)
      if (!['espn.com', 'www.espn.com'].includes(articleUrl.hostname)) return []
      const articlePath = articleUrl.pathname
      if (!articlePath.startsWith('/nfl/') && !articlePath.startsWith('/fantasy/football/')) return []
      const image = article.images?.map(({ url: imageUrl }) => safeHttpsUrl(imageUrl)).find(Boolean) ?? null
      return [{
        id: `${url}-${index}`,
        headline,
        description: typeof article.description === 'string' ? article.description.trim().slice(0, 280) : '',
        published: typeof article.published === 'string' ? article.published : null,
        image,
        url,
      }]
    })

    return NextResponse.json({ articles }, { headers: { 'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=3600' } })
  } catch (error) {
    console.error('Failed to load NFL news:', error)
    return NextResponse.json({ error: 'NFL news is temporarily unavailable.' }, { status: 502 })
  }
}