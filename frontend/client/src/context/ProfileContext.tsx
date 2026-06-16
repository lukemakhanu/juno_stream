import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { profilesApi, type Profile } from '../api/profiles'
import { useAuth } from './AuthContext'

const LS_KEY = 'juno_active_profile'

function getSavedProfileId(): string | null {
  try { return localStorage.getItem(LS_KEY) } catch { return null }
}

function saveProfileId(id: string): void {
  try { localStorage.setItem(LS_KEY, id) } catch {}
}

function clearProfileId(): void {
  try { localStorage.removeItem(LS_KEY) } catch {}
}

interface ProfileContextValue {
  profiles: Profile[]
  activeProfile: Profile | null
  setActiveProfile: (p: Profile) => void
  reload: () => void
}

const ProfileContext = createContext<ProfileContextValue>({
  profiles: [],
  activeProfile: null,
  setActiveProfile: () => {},
  reload: () => {},
})

export function ProfileProvider({ children }: { children: ReactNode }) {
  const { user, getToken } = useAuth()
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [activeProfile, setActiveProfileState] = useState<Profile | null>(null)

  const reload = async () => {
    const token = await getToken()
    if (!token) { setProfiles([]); setActiveProfileState(null); clearProfileId(); return }
    try {
      const res = await profilesApi.list(token)
      const list = res.profiles ?? []
      setProfiles(list)
      setActiveProfileState(prev => {
        // Try to restore from localStorage on first load (prev === null)
        if (!prev) {
          const savedId = getSavedProfileId()
          if (savedId) {
            const saved = list.find(p => p.id === savedId)
            if (saved) return saved
          }
        }
        // Keep current if still valid
        if (prev && list.find(p => p.id === prev.id)) return prev
        return list[0] ?? null
      })
    } catch {
      setProfiles([])
    }
  }

  useEffect(() => {
    if (user) reload()
    else { setProfiles([]); setActiveProfileState(null); clearProfileId() }
  }, [user])

  const setActiveProfile = (p: Profile) => {
    setActiveProfileState(p)
    saveProfileId(p.id)
  }

  return (
    <ProfileContext.Provider value={{ profiles, activeProfile, setActiveProfile, reload }}>
      {children}
    </ProfileContext.Provider>
  )
}

export function useProfile() { return useContext(ProfileContext) }
