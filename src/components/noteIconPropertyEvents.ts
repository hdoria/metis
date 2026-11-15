export const FOCUS_NOTE_ICON_PROPERTY_EVENT = 'metis:focus-note-icon-property'

export function focusNoteIconPropertyEditor(): void {
  window.dispatchEvent(new CustomEvent(FOCUS_NOTE_ICON_PROPERTY_EVENT))
}
