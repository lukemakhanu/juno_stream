import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { profilesApi, type Profile } from '../api/profiles'
import { useAuth } from './AuthContext'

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
    if (!token) { setProfiles([]); setActiveProfileState(null); return }
    try {
      const res = await profilesApi.list(token)
      const list = res.profiles ?? []
      setProfiles(list)
      setActiveProfileState(prev => {
        if (prev && list.find(p => p.id === prev.id)) return prev
        return list[0] ?? null
      })
    } catch {
      setProfiles([])
    }
  }

  useEffect(() => {
    if (user) reload()
    else { setProfiles([]); setActiveProfileState(null) }
  }, [user])

  const setActiveProfile = (p: Profile) => setActiveProfileState(p)

  return (
    <ProfileContext.Provider value={{ profiles, activeProfile, setActiveProfile, reload }}>
      {children}
    </ProfileContext.Provider>
  )
}

export function useProfile() { return useContext(ProfileContext) }
