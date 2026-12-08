import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Chili } from './Chili.tsx';

describe('Chili (Midnight)', () => {
  it('draws n silent icons: hidden from assistive technology, unfocusable, with no text', () => {
    const { container } = render(<Chili n={2} />);
    const svgs = container.querySelectorAll('svg');
    expect(svgs).toHaveLength(2);
    for (const svg of svgs) {
      expect(svg).toHaveAttribute('aria-hidden', 'true');
      expect(svg).toHaveAttribute('focusable', 'false');
      expect(svg.querySelector('title')).toBeNull();
    }
    expect(container.querySelector('.chili')).toHaveTextContent('');
  });
});
