// @vitest-environment jsdom
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IconPanel } from './IconPanel';

const outside = vi.fn();

function view(withPanels = true) {
  return (
    <StrictMode>
      {withPanels ? (
        <>
          <IconPanel icon={<svg />} label="Filtr" title="Filtr statusu" badge={5}>
            {(close) => (
              <button type="button" onClick={close}>
                Wybierz
              </button>
            )}
          </IconPanel>
          <IconPanel icon={<svg />} label="Ustawienia" title="Dane">
            {() => <button type="button">Eksport</button>}
          </IconPanel>
        </>
      ) : null}
      <main tabIndex={-1}>
        <button type="button" onClick={outside}>
          Obok
        </button>
      </main>
    </StrictMode>
  );
}

const button = (name: string) => screen.getByRole('button', { name });
const panel = () => screen.queryByRole('dialog');
let rerender: ReturnType<typeof render>['rerender'];
let user: ReturnType<typeof userEvent.setup>;

beforeEach(async () => {
  outside.mockReset();
  user = userEvent.setup();
  ({ rerender } = render(view()));
  await user.click(button('Filtr'));
});

afterEach(cleanup);

describe('IconPanel', () => {
  it('opens a named panel and moves focus into it', async () => {
    expect(screen.getByRole('dialog', { name: 'Filtr statusu' })).toBe(document.activeElement);
    expect(button('Filtr').getAttribute('aria-expanded')).toBe('true');
    expect(button('Filtr').textContent).toBe('5');
    expect(button('Ustawienia').textContent).toBe('');
    expect(screen.queryByRole('heading')).toBeNull();
    await user.tab();
    expect(document.activeElement).toBe(button('Zamknij: Filtr statusu'));
  });

  it.each<[string, () => Promise<void>]>([
    ['the icon', () => user.click(button('Filtr'))],
    ['the close button', () => user.click(button('Zamknij: Filtr statusu'))],
    ['Escape', () => user.keyboard('{Escape}')],
    ['its content', () => user.click(button('Wybierz'))],
  ])('closes with %s and returns focus to the icon', async (_, close) => {
    await close();
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(button('Filtr'));
    expect(button('Filtr').getAttribute('aria-expanded')).toBe('false');
  });

  it('closes on a click outside, which still works', async () => {
    await user.click(button('Obok'));
    expect(panel()).toBeNull();
    expect(outside).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(button('Obok'));
  });

  it('closes on a press on something that takes no focus', () => {
    fireEvent.pointerDown(document.body);
    expect(panel()).toBeNull();
  });

  it('closes when focus leaves it with Tab', async () => {
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(button('Wybierz'));
    expect(panel()).not.toBeNull();
    await user.tab();
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(button('Ustawienia'));
  });

  it('keeps one panel open', async () => {
    await user.click(button('Ustawienia'));
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('dialog', { name: 'Dane' })).toBe(document.activeElement);
  });

  it('leaves Escape to its content when the content used it', () => {
    const event = createEvent.keyDown(button('Wybierz'), { key: 'Escape' });
    event.preventDefault();
    fireEvent(button('Wybierz'), event);
    expect(panel()).not.toBeNull();
  });

  it('stays open when the window loses focus', () => {
    fireEvent.blur(window);
    expect(panel()).not.toBeNull();
  });

  it('moves focus to main when it disappears', () => {
    rerender(view(false));
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it('keeps its content inert while it fades out and starts fresh when reopened', async () => {
    const field = () => document.querySelector<HTMLInputElement>('input')!;
    rerender(
      <IconPanel icon={<svg />} label="Pole" title="Pole">
        {() => <input defaultValue="" />}
      </IconPanel>,
    );
    expect(field()).toBeNull();
    await user.click(button('Pole'));
    await user.type(field(), 'abc');
    await user.click(button('Pole'));
    expect(panel()).toBeNull();
    expect(field().value).toBe('abc');
    expect(field().closest('[inert]')).not.toBeNull();
    await user.click(button('Pole'));
    expect(field().value).toBe('');
    expect(field().closest('[inert]')).toBeNull();
  });

  it('leaves focus alone when it disappears without it', async () => {
    await user.click(button('Obok'));
    rerender(view(false));
    expect(document.activeElement).toBe(button('Obok'));
  });
});
