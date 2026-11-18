import { describe, expect, it } from 'vitest'
import type { FilterCondition, FilterGroup } from './viewSchema'
import { buildFilterGroupEdit, createFilterDraft, getGroupChildren, setGroupChildren } from './viewFilterDraft'

describe('view filter draft', () => {
  it('isolates nested mutable values from the originating filter snapshot', () => {
    const value = [{ label: 'Todo' }]
    const source: FilterGroup = { all: [{ field: 'status', op: 'equals', value }] }
    const draft = createFilterDraft(source)
    const condition = getGroupChildren(draft)[0] as FilterCondition
    const draftValue = condition.value as typeof value
    draftValue[0].label = 'Done'

    expect(value).toEqual([{ label: 'Todo' }])
    expect(buildFilterGroupEdit(source, draft)).toEqual({ children: [
      { kind: 'existing', index: 0, edit: { kind: 'condition', patch: { value: [{ label: 'Done' }] } } },
    ] })
  })

  it('refuses a child without a source or an explicit addition', () => {
    const source: FilterGroup = { all: [{ field: 'status', op: 'equals', value: 'Todo' }] }
    const draft = createFilterDraft(source)
    const detached = setGroupChildren(draft, 'all', [{ field: 'status', op: 'equals', value: 'Done' }])
    expect(() => buildFilterGroupEdit(source, detached)).toThrow('ambiguous_filters')
  })
})
