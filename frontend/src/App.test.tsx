import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import App from './App'

describe('Evently application shell', () => {
  it('shows the Evently brand and event discovery heading', () => {
    render(<App />)
    expect(screen.getByText('evently')).toBeInTheDocument()
    expect(screen.getByText(/find your next/i)).toBeInTheDocument()
  })
})
