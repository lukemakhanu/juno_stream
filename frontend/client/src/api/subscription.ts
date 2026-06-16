const BASE = '/svc/subscription/v1'

export interface Plan {
  id: string
  name: string
  description: string
  price_kes: number
  billing_interval: string
  interval_months: number
  max_seats: number
}

export interface SeatView {
  UserID: string
  Role: string
  AddedAt: string
}

export interface SubscriptionView {
  SubscriptionID: string
  PlanID: string
  Status: string
  CurrentPeriodEnd: string
  CancelAtPeriodEnd: boolean
}

export interface AccountView {
  AccountID: string
  OwnerUserID: string
  Status: string
  Seats: SeatView[] | null
  AvailableSeats: number
  Subscription: SubscriptionView | null
}

async function req<T>(method: string, path: string, token: string | null, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) headers['Authorization'] = `Bearer ${token}`
  const res = await fetch(BASE + path, {
    method,
    headers,
    credentials: 'include',
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  if (res.status === 204) return undefined as T
  const data = await res.json()
  if (!res.ok) throw new Error(data.error ?? 'Request failed')
  return data
}

export const subApi = {
  listPlans(): Promise<{ plans: Plan[] }> {
    return req('GET', '/plans', null)
  },
  getMyAccount(token: string): Promise<AccountView> {
    return req('GET', '/accounts/me', token)
  },
  createAccount(token: string): Promise<{ account_id: string }> {
    return req('POST', '/accounts', token, {})
  },
  checkout(token: string, accountID: string, planID: string): Promise<{ checkout_url: string }> {
    return req('POST', `/accounts/${accountID}/checkout`, token, {
      plan_id: planID,
      success_url: `${window.location.origin}/subscribe/success`,
      cancel_url: `${window.location.origin}/subscribe`,
    })
  },
  cancelSubscription(token: string, accountID: string): Promise<void> {
    return req('DELETE', `/accounts/${accountID}/subscription`, token)
  },
  addMember(token: string, accountID: string, memberUserID: string): Promise<void> {
    return req('POST', `/accounts/${accountID}/members`, token, { member_user_id: memberUserID })
  },
  removeMember(token: string, accountID: string, memberUserID: string): Promise<void> {
    return req('DELETE', `/accounts/${accountID}/members/${memberUserID}`, token)
  },
}
