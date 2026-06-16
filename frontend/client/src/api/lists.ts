const BASE = '/v1'

export interface UserList {
  id: string
  name: string
  created_at: string
}

export interface ListItem {
  show_id: string
  title: string
  poster_url: string
  added_at: string
}

async function req<T>(method: string, path: string, token: string, body?: unknown): Promise<T> {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  if (res.status === 204) return undefined as T
  const data = await res.json()
  if (!res.ok) throw new Error(data.error ?? 'Request failed')
  return data
}

export const listsApi = {
  getLists(token: string): Promise<{ lists: UserList[] }> {
    return req('GET', '/lists', token)
  },
  createList(token: string, name: string): Promise<{ id: string }> {
    return req('POST', '/lists', token, { name })
  },
  deleteList(token: string, listID: string): Promise<void> {
    return req('DELETE', `/lists/${listID}`, token)
  },
  getItems(token: string, listID: string): Promise<{ items: ListItem[] }> {
    return req('GET', `/lists/${listID}/items`, token)
  },
  addItem(token: string, listID: string, showID: string): Promise<void> {
    return req('POST', `/lists/${listID}/items/${showID}`, token)
  },
  removeItem(token: string, listID: string, showID: string): Promise<void> {
    return req('DELETE', `/lists/${listID}/items/${showID}`, token)
  },
  showInLists(token: string, showID: string): Promise<{ list_ids: string[] }> {
    return req('GET', `/shows/${showID}/in-lists`, token)
  },
}
