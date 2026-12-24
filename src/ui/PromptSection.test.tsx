// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildPrompt } from '../domain/prompts';
import { seedProjects } from '../domain/seedProjects';
import { copyText } from './copyText';
import { PromptSection } from './PromptSection';

vi.mock('./copyText', () => ({ copyText: vi.fn() }));

const copy = vi.mocked(copyText);
const project = seedProjects.find((p) => p.id === 'menu')!;
const repo = { owner: 'KokkerStar', name: 'Menu' };
const expected = (role: 'architect' | 'builder' | 'review') =>
  buildPrompt(role, { project, repo, pull: null });

const button = (name: string) => screen.getByRole('button', { name });
const prompt = (label: string) => button(`${label}: kopiuj prompt, Menu`);
const field = () => screen.queryByLabelText<HTMLTextAreaElement>('Treść promptu');
const message = () => screen.queryByText(/^Skopiowano/)?.textContent ?? null;
/** Klik z prawdziwym fokusem i odczekaniem na wynik kopiowania. */
async function click(element: HTMLElement) {
  element.focus();
  await act(async () => fireEvent.click(element));
}

beforeEach(() => {
  vi.useFakeTimers();
  copy.mockReset().mockResolvedValue(true);
  render(
    <StrictMode>
      <PromptSection project={project} repo={repo} snapshot={null} />
    </StrictMode>,
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('PromptSection — success', () => {
  it.each([
    ['Architekt', 'architect'],
    ['Budowniczy', 'builder'],
    ['Review', 'review'],
  ] as const)('copies the prompt: %s', async (label, role) => {
    await click(prompt(label));
    expect(copy.mock.calls).toEqual([[expected(role)]]);
    expect(message()).toBe(`Skopiowano prompt: ${label}.`);
    expect(document.activeElement).toBe(prompt(label));
  });

  it('clears the message 4 s after the last copy', async () => {
    await click(prompt('Architekt'));
    act(() => vi.advanceTimersByTime(3000));
    await click(prompt('Budowniczy'));
    act(() => vi.advanceTimersByTime(3999));
    expect(message()).toBe('Skopiowano prompt: Budowniczy.');
    act(() => vi.advanceTimersByTime(1));
    expect(message()).toBeNull();
  });

  it('leaves no timer after unmount', async () => {
    await click(prompt('Architekt'));
    cleanup();
    vi.advanceTimersByTime(0); // praca Reacta po odmontowaniu
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('PromptSection — failure', () => {
  it.each([
    ['Zamknij', () => fireEvent.click(button('Zamknij'))],
    ['Escape', () => fireEvent.keyDown(field()!, { key: 'Escape' })],
  ])('selects the text and returns focus on %s', async (_, close) => {
    copy.mockResolvedValue(false);
    await click(prompt('Budowniczy'));
    const text = field()!;
    expect(screen.getByRole('alert').textContent).toBe(
      'Nie udało się skopiować. Zaznacz i skopiuj tekst poniżej.',
    );
    expect(text.value).toBe(expected('builder'));
    expect(text.readOnly).toBe(true);
    expect(document.activeElement).toBe(text);
    expect([text.selectionStart, text.selectionEnd]).toEqual([0, text.value.length]);
    expect(message()).toBeNull();

    act(() => void close());
    expect(field()).toBeNull();
    expect(document.activeElement).toBe(prompt('Budowniczy'));
  });

  it('replaces the old result with the new one', async () => {
    await click(prompt('Architekt'));
    copy.mockResolvedValue(false);
    await click(prompt('Budowniczy'));
    expect(message()).toBeNull();
    expect(field()).not.toBeNull();
    copy.mockResolvedValue(true);
    await click(prompt('Architekt'));
    expect(field()).toBeNull();
    expect(message()).toBe('Skopiowano prompt: Architekt.');
  });

  it('ignores a late result of an earlier click', async () => {
    let finishFirst: (copied: boolean) => void = () => {};
    copy.mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)));
    await click(prompt('Architekt'));
    await click(prompt('Budowniczy'));
    await act(async () => finishFirst(false));
    expect(field()).toBeNull();
    expect(message()).toBe('Skopiowano prompt: Budowniczy.');
  });
});
