import { describe, expect, it } from 'vitest'
import { mobileMarkdownBodyToTentapHtml } from './mobileDocumentContent'

describe('mobile document mixed nested lists', () => {
  it('hydrates bullet lists with nested task-list children', () => {
    const html = mobileMarkdownBodyToTentapHtml('- Litigation\n  - [ ] Training sessions\n- Intake\n')

    expect(html).toBe(
      '<ul><li><p>Litigation</p><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>Training sessions</p></div></li></ul></li><li><p>Intake</p></li></ul>',
    )
  })

  it('hydrates ordered lists with nested bullet-list children', () => {
    const html = mobileMarkdownBodyToTentapHtml('1. Fee model\n  - Retainers\n  - Hourly billing\n2. Reviews\n')

    expect(html).toBe(
      '<ol><li><p>Fee model</p><ul><li><p>Retainers</p></li><li><p>Hourly billing</p></li></ul></li><li><p>Reviews</p></li></ol>',
    )
  })

  it('hydrates bullet lists with nested ordered-list children', () => {
    const html = mobileMarkdownBodyToTentapHtml('- Process:\n  1. Contextualize\n  2. Summarize\n')

    expect(html).toBe(
      '<ul><li><p>Process:</p><ol><li><p>Contextualize</p></li><li><p>Summarize</p></li></ol></li></ul>',
    )
  })
})
