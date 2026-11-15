export const APP_STORAGE_KEYS = {
  theme: 'metis-theme',
  zoom: 'metis:zoom-level',
  viewMode: 'metis-view-mode',
  tagColors: 'metis:tag-color-overrides',
  statusColors: 'metis:status-color-overrides',
  propertyModes: 'metis:display-mode-overrides',
  configMigrationFlag: 'metis:config-migrated-to-vault',
  sortPreferences: 'metis-sort-preferences',
  sidebarCollapsed: 'metis:sidebar-collapsed',
  rightPanelCollapsed: 'metis:right-panel-collapsed',
  lastActiveNotePath: 'metis:last-active-note-path',
  layoutPanels: 'metis:layout-panels',
  welcomeDismissed: 'metis_welcome_dismissed',
} as const

export function getAppStorageItem(key: keyof typeof APP_STORAGE_KEYS): string | null {
  try {
    return localStorage.getItem(APP_STORAGE_KEYS[key])
  } catch {
    return null
  }
}
