import { render, screen, fireEvent } from '@testing-library/react';
import Button from '../components/common/Button';
import Modal from '../components/common/Modal';
import MarkdownRenderer from '../components/common/MarkdownRenderer';
import DarkModeToggle from '../components/common/DarkModeToggle';
import PasteAnswersModal from '../components/quiz/creator/PasteAnswersModal';
import { ThemeProvider } from '../context/ThemeContext';
import { knownBug } from './testUtils';

test('letiltott gomb nem kattintható', () => {
  const onClick = jest.fn();
  const { rerender } = render(<Button onClick={onClick}>OK</Button>);
  fireEvent.click(screen.getByText('OK'));
  rerender(<Button onClick={onClick} disabled>OK</Button>);
  fireEvent.click(screen.getByText('OK'));
  expect(onClick).toHaveBeenCalledTimes(1);
});

test('a modális ablak Escape-re záródik, zárva nem látszik', () => {
  const onClose = jest.fn();
  const { rerender } = render(<Modal isOpen onClose={onClose} title="Cím">tartalom</Modal>);
  expect(screen.getByText('tartalom')).toBeInTheDocument();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(onClose).toHaveBeenCalledTimes(1);
  rerender(<Modal isOpen={false} onClose={onClose}>tartalom</Modal>);
  expect(screen.queryByText('tartalom')).toBeNull();
});

test('sötét mód: váltás és megjegyzés', () => {
  render(<ThemeProvider><DarkModeToggle /></ThemeProvider>);
  expect(document.documentElement).not.toHaveClass('dark');
  fireEvent.click(screen.getByLabelText('Toggle dark mode'));
  expect(document.documentElement).toHaveClass('dark');
  expect(localStorage.getItem('darkMode')).toBe('true');
});

describe('Markdown-megjelenítés', () => {
  test('formázás és táblázat', () => {
    render(<MarkdownRenderer content={'**fontos**\n\n| a | b |\n|---|---|\n| 1 | 2 |'} />);
    expect(screen.getByText('fontos').tagName).toBe('STRONG');
    expect(screen.getByRole('table')).toBeInTheDocument();
  });
  test('beágyazott HTML és javascript: hivatkozás nem fut le', () => {
    const { container } = render(<MarkdownRenderer content={'<img src=x onerror=alert(1)> [katt](javascript:alert(1))'} />);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('katt').getAttribute('href') || '').not.toMatch(/javascript/);
  });
  knownBug('a soron belüli kód nem törheti meg a mondatot külön blokkal', () => {
    const { container } = render(<MarkdownRenderer content={'A `let` kulcsszó'} />);
    expect(container.querySelector('pre')).toBeNull();
  });
});

describe('válaszok beillesztése', () => {
  const setup = text => {
    const onApply = jest.fn();
    render(<PasteAnswersModal isOpen onClose={() => {}} onApply={onApply} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: text } });
    return { onApply, apply: screen.getByText('Alkalmaz') };
  };
  test.each([['a\n b \n\nc', ['a', 'b', 'c']], ['a; b;c;', ['a', 'b', 'c']]])('%j', (text, expected) => {
    const { onApply, apply } = setup(text);
    fireEvent.click(apply);
    expect(onApply).toHaveBeenCalledWith(expected);
  });
  test('egy válasz kevés, hat fölött levág', () => {
    const { apply } = setup('egy');
    expect(apply).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '1;2;3;4;5;6;7' } });
    expect(screen.getByText(/Túl sok válasz \(7\)/)).toBeInTheDocument();
    expect(apply).toBeEnabled();
  });
});
