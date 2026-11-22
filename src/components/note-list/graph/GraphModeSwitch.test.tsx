import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { GraphMode } from '../../../collections/collectionTypes'
import { GraphModeSwitch } from './GraphModeSwitch'

function setup(mode: GraphMode) {
  const onChange = vi.fn()
  render(<GraphModeSwitch mode={mode} locale="en" onChange={onChange} />)
  return { onChange, map: screen.getByTestId('graph-mode-map'), links: screen.getByTestId('graph-mode-links'), timeline: screen.getByTestId('graph-mode-timeline') }
}

describe('GraphModeSwitch', () => {
  it('is a radio group where only the selected option is in the tab order', () => {
    const { map, links } = setup('map')
    expect(screen.getByRole('radiogroup')).toBeInTheDocument()
    expect(map).toHaveAttribute('aria-checked', 'true')
    expect(map).toHaveAttribute('tabindex', '0')
    expect(links).toHaveAttribute('aria-checked', 'false')
    expect(links).toHaveAttribute('tabindex', '-1')
  })

  it('moves the selection and the focus with the arrow keys, wrapping around', () => {
    const { map, links, timeline, onChange } = setup('map')
    map.focus()
    fireEvent.keyDown(map, { key: 'ArrowRight' })
    expect(onChange).toHaveBeenLastCalledWith('links')
    expect(links).toHaveFocus()
    fireEvent.keyDown(links, { key: 'ArrowRight' })
    expect(onChange).toHaveBeenLastCalledWith('timeline')
    expect(timeline).toHaveFocus()
    fireEvent.keyDown(timeline, { key: 'ArrowRight' })
    expect(onChange).toHaveBeenLastCalledWith('map')
    expect(map).toHaveFocus()
    fireEvent.keyDown(map, { key: 'ArrowLeft' })
    expect(onChange).toHaveBeenLastCalledWith('timeline')
  })

  it('ignores other keys, and a click on the selected option', () => {
    const { map, links, onChange } = setup('map')
    fireEvent.keyDown(map, { key: 'a' })
    fireEvent.click(map)
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.click(links)
    expect(onChange).toHaveBeenCalledWith('links')
  })
})
