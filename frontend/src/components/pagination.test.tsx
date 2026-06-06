import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { Pagination } from './pagination';

describe('Pagination', () => {
  it('renders nothing when everything fits on one page', () => {
    const { container } = render(
      <Pagination page={1} limit={20} total={15} onPage={() => {}} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('disables Prev on the first page', () => {
    render(<Pagination page={1} limit={20} total={60} onPage={() => {}} />);
    expect(screen.getByRole('button', { name: /prev/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /next/i })).toBeEnabled();
  });

  it('advances to the next page on click', () => {
    const onPage = vi.fn();
    render(<Pagination page={2} limit={20} total={60} onPage={onPage} />);
    fireEvent.click(screen.getByRole('button', { name: /next/i }));
    expect(onPage).toHaveBeenCalledWith(3);
  });
});
