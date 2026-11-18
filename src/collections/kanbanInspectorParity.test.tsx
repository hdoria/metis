import { render } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import fixtures from '../../tests/fixtures/kanban/inspector-parity.json'
import { SmartPropertyValueCell } from '../components/PropertyValueCells'
import { detectFrontmatterWarnings, parseFrontmatter } from '../utils/frontmatter'
import { getEffectiveDisplayMode } from '../utils/propertyTypes'

it.each(fixtures.scalars)('$name matches the inspector scalar and display cell', row => {
  const value = parseFrontmatter(`---\n${row.yaml}\n---\n`)[row.key]
  expect(value).toEqual(row.parsed)
  const mode = getEffectiveDisplayMode(row.key, value, row.override === 'text' ? { [row.key]: 'text' } : {})
  expect(mode).toBe(row.display)

  const { container } = render(<SmartPropertyValueCell propKey={row.key} value={value} displayMode={mode}
    isEditing={false} vaultTags={[]} vaultStatuses={[]} onStartEdit={vi.fn()} onSave={vi.fn()} onSaveList={vi.fn()} />)
  expect(Boolean(container.querySelector('input[type="color"]'))).toBe(row.swatch)
  if (row.source.kind !== 'incompatible' && typeof value === 'string') {
    expect(value.trim() === '' ? 'blank' : 'text').toBe(row.source.kind)
  }
})

it.each(fixtures.collisions)('$name matches the inspector collision identity', row => {
  const collisions = (yaml: string) => detectFrontmatterWarnings(`---\n${yaml}\n---\n`).collidingProperties.map(group => group.key)
  if (row.projectedKeys) {
    expect(Object.keys(parseFrontmatter(`---\n${row.yaml}\n---\n`))).toEqual(row.projectedKeys)
  }
  expect(collisions(row.yaml)).toEqual(row.warnings)
  expect(collisions(`${row.yaml}\n"${row.key}": "Closed"`)).toEqual(row.afterInsert)
})
