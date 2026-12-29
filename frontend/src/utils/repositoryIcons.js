const imageData = /^data:image\/(?:png|jpeg|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/

const storageKey = 'pldmgr.repository-icons.v1'
const catalogStorageKey = 'pldmgr.repository-catalog.v1'
const maxStoredLength = 2 * 1024 * 1024
const brandIconKey = "c23e2451b2ed8dec5f508e986e4cb5696ed594869916b6cf4505d7e11c3aa511"
const brandIcon = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA1MTIgNTEyIj48ZGVmcz48bGluZWFyR3JhZGllbnQgaWQ9ImIiIHgyPSIxIiB5Mj0iMSI+PHN0b3Agc3RvcC1jb2xvcj0iIzA3MTUyZiIvPjxzdG9wIG9mZnNldD0iMSIgc3RvcC1jb2xvcj0iIzBiMmQ1OCIvPjwvbGluZWFyR3JhZGllbnQ+PGxpbmVhckdyYWRpZW50IGlkPSJjIiB4Mj0iMSI+PHN0b3Agc3RvcC1jb2xvcj0iI2Y0ZjhmZiIvPjxzdG9wIG9mZnNldD0iMSIgc3RvcC1jb2xvcj0iI2I3ZDVmZiIvPjwvbGluZWFyR3JhZGllbnQ+PC9kZWZzPjxyZWN0IHdpZHRoPSI1MTIiIGhlaWdodD0iNTEyIiByeD0iOTIiIGZpbGw9InVybCgjYikiLz48cmVjdCB4PSIxNCIgeT0iMTQiIHdpZHRoPSI0ODQiIGhlaWdodD0iNDg0IiByeD0iODIiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzE1OWZmZiIgc3Ryb2tlLXdpZHRoPSI3Ii8+PHJlY3QgeD0iMjUiIHk9IjI1IiB3aWR0aD0iNDYyIiBoZWlnaHQ9IjQ2MiIgcng9IjcyIiBmaWxsPSJub25lIiBzdHJva2U9IiM0Y2NmZmYiIHN0cm9rZS13aWR0aD0iMiIvPjx0ZXh0IHg9IjY4IiB5PSIyNzgiIGZvbnQtZmFtaWx5PSJBcmlhbCxzYW5zLXNlcmlmIiBmb250LXNpemU9IjIyMCIgZm9udC13ZWlnaHQ9IjkwMCIgZm9udC1zdHlsZT0iaXRhbGljIiBmaWxsPSJ1cmwoI2MpIj5SPC90ZXh0Pjx0ZXh0IHg9IjIyNiIgeT0iMjc4IiBmb250LWZhbWlseT0iQXJpYWwsc2Fucy1zZXJpZiIgZm9udC1zaXplPSIyMjAiIGZvbnQtd2VpZ2h0PSI5MDAiIGZvbnQtc3R5bGU9Iml0YWxpYyIgZmlsbD0iIzAwYjBmZiI+QTwvdGV4dD48cGF0aCBkPSJNODAgMzAwIDQzNSAxMjUiIHN0cm9rZT0iIzBmYmZmZiIgc3Ryb2tlLXdpZHRoPSIxMyIvPjxwYXRoIGQ9Ik04MCAzMDAgNDM1IDEyNSIgc3Ryb2tlPSIjYTVlYmZmIiBzdHJva2Utd2lkdGg9IjMiLz48dGV4dCB4PSI0OCIgeT0iMzgwIiBmb250LWZhbWlseT0iQXJpYWwsc2Fucy1zZXJpZiIgZm9udC1zaXplPSI0OCIgZm9udC13ZWlnaHQ9IjkwMCIgZm9udC1zdHlsZT0iaXRhbGljIiBmaWxsPSIjZjBmN2ZmIj5SQVlBTiBBRlpBUjwvdGV4dD48dGV4dCB4PSIxMTgiIHk9IjQzOCIgZm9udC1mYW1pbHk9IkFyaWFsLHNhbnMtc2VyaWYiIGZvbnQtc2l6ZT0iMjMiIGZvbnQtd2VpZ2h0PSI3MDAiIGZpbGw9IiMxY2IyZmYiPlBBWUxPQUQgTUFOQUdFUjwvdGV4dD48cmVjdCB4PSIxNTAiIHk9IjQ1OCIgd2lkdGg9IjIxMiIgaGVpZ2h0PSI4IiByeD0iNCIgZmlsbD0iIzAwYTRmZiIvPjwvc3ZnPg=="

function browserStorage() {
  try { return globalThis.localStorage } catch { return null }
}

function validatedIcons(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid icon catalog')
  const icons = Object.create(null)
  for (const [name, image] of Object.entries(value)) {
    if (typeof image === 'string' && image.length <= 12288 && imageData.test(image)) icons[name] = image
  }
  // Keep the RAYAN AFZAR manager badge local while all standard payload icons come from the upstream official catalog.
  icons[brandIconKey] = brandIcon
  return icons
}

export function createRepositoryIconCache(fetchIcons, storage = browserStorage()) {
  const cache = new Map()
  // Storage is optional (private browsing, quota limits, or older browsers).
  try {
    const saved = storage?.getItem(storageKey)
    if (saved && saved.length <= maxStoredLength) {
      for (const [key, entry] of JSON.parse(saved)) {
        if (typeof key === 'string' && typeof entry?.revision === 'string') {
          cache.set(key, { revision: entry.revision, icons: validatedIcons(entry.icons) })
        }
      }
    }
  } catch { cache.clear() }
  const persist = () => {
    try {
      const entries = [...cache]
      let saved = JSON.stringify(entries)
      while (saved.length > maxStoredLength && entries.length) {
        entries.shift()
        saved = JSON.stringify(entries)
      }
      storage?.setItem(storageKey, saved)
    } catch { /* In-memory caching still works when storage is unavailable. */ }
  }
  const tokens = new Map()
  let generation = 0
  const cachedData = data => ({ ...data, sources: data.sources.map(source => {
    const entry = cache.get(`${source.url}\n${source.id}`)
    return { ...source, payloads: source.payloads.map(payload => ({
      ...payload, icon: source.icons_revision ? entry?.icons[payload.icon_key] || null : null,
    })) }
  }) })
  return {
    restore() {
      try {
        const saved = storage?.getItem(catalogStorageKey)
        if (!saved || saved.length > maxStoredLength) return null
        const data = JSON.parse(saved)
        if (!Array.isArray(data?.sources) || !data.sources.every(source =>
          source && typeof source.url === 'string' && Array.isArray(source.payloads) &&
          source.payloads.every(payload => payload && typeof payload === 'object'))) return null
        return cachedData(data)
      } catch { return null }
    },
    remember(data) {
      try {
        if (!Array.isArray(data?.sources)) return
        // Keep the catalog separate so shared image data is stored only once.
        const saved = JSON.stringify(data, (key, value) => key === 'icon' ? undefined : value)
        if (saved.length <= maxStoredLength) storage?.setItem(catalogStorageKey, saved)
        else storage?.removeItem(catalogStorageKey)
      } catch { /* The current catalog remains usable without persistent storage. */ }
    },
    clear() {
      generation++; cache.clear(); tokens.clear()
      try { storage?.removeItem(storageKey); storage?.removeItem(catalogStorageKey) } catch { /* Storage may be disabled. */ }
    },
    async hydrate(data) {
      if (!Array.isArray(data?.sources)) return data
      const current = generation
      const sources = await Promise.all(data.sources.map(async source => {
        const key = `${source.url}\n${source.id}`
        let entry = cache.get(key)
        const token = {}
        tokens.set(key, token)
        if (source.icons_revision && entry?.revision !== source.icons_revision) {
          try {
            const response = await fetchIcons(`/repository_icons?source=${encodeURIComponent(source.id)}&revision=${encodeURIComponent(source.icons_revision)}`)
            if (!response.ok) throw Error('Icon catalog unavailable')
            const body = await response.json()
            entry = { revision: source.icons_revision, icons: validatedIcons(body?.icons || body) }
            if (generation === current && tokens.get(key) === token) {
              cache.set(key, entry)
              persist()
            }
          } catch { /* Preserve the previous icons when a local fetch fails. */ }
        }
        return { ...source, payloads: (Array.isArray(source.payloads) ? source.payloads : []).map(payload => ({
          ...payload,
          icon: source.icons_revision ? entry?.icons[payload.icon_key] || null : null,
        })) }
      }))
      return { ...data, sources }
    },
  }
}
