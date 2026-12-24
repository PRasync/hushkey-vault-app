import { create } from 'zustand'
import BackupService, { BackupOptions, BackupProgress, BackupHealth, BackupResult } from '../services/backupService'

interface BackupState {
  isBackingUp: boolean
  progress: BackupProgress | null
  lastBackupDate: Date | null
  backupHealth: BackupHealth | null
  isLoading: boolean
}

interface BackupActions {
  createBackup: (options: BackupOptions) => Promise<BackupResult>
  loadBackupHealth: () => Promise<void>
  loadLastBackupDate: () => Promise<void>
  updateProgress: (progress: BackupProgress) => void
  reset: () => void
}

const initialState: BackupState = {
  isBackingUp: false,
  progress: null,
  lastBackupDate: null,
  backupHealth: null,
  isLoading: false
}

export const useBackupStore = create<BackupState & BackupActions>((set, get) => ({
  ...initialState,

  createBackup: async (options: BackupOptions) => {
    set({ isBackingUp: true, progress: null })

    try {
      const result = await BackupService.createBackup(options, (progress) => {
        set({ progress })
      })

      await get().loadLastBackupDate()
      await get().loadBackupHealth()

      set({ isBackingUp: false, progress: null })
      return result
    } catch (error) {
      set({ isBackingUp: false, progress: null })
      throw error
    }
  },

  loadBackupHealth: async () => {
    set({ isLoading: true })
    try {
      const health = await BackupService.getBackupHealth()
      set({ backupHealth: health, isLoading: false })
    } catch (error) {
      console.error('Failed to load backup health:', error)
      set({ isLoading: false })
    }
  },

  loadLastBackupDate: async () => {
    try {
      const date = await BackupService.getLastBackupDate()
      set({ lastBackupDate: date })
    } catch (error) {
      console.error('Failed to load last backup date:', error)
    }
  },

  updateProgress: (progress: BackupProgress) => {
    set({ progress })
  },

  reset: () => {
    set(initialState)
  }
}))
