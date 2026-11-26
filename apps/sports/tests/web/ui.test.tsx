import { Badge, Button, Field, HeroBand, Tile } from '@hub/ui';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

describe('Tile', () => {
  it('is a neutral tile by default', () => {
    const { container } = render(<Tile title="Atividades">x</Tile>);
    expect(container.firstChild).toHaveClass('tile');
    expect(container.firstChild).not.toHaveClass('tile-tone');
    expect(container.firstChild).not.toHaveClass('tile-hero');
  });

  it('marks a colored tile with its tone', () => {
    const { container } = render(
      <Tile title="Passos" tone="blue">
        x
      </Tile>,
    );
    expect(container.firstChild).toHaveClass('tile', 'tile-tone', 'tone-blue');
  });

  it('lets the hero win over a tone', () => {
    const { container } = render(
      <Tile title="Prova" hero tone="blue">
        x
      </Tile>,
    );
    expect(container.firstChild).toHaveClass('tile-hero');
    expect(container.firstChild).not.toHaveClass('tile-tone');
  });

  it('a hero never carries a text color class of its own', () => {
    const { container } = render(
      <Tile title="Prova" aside="6 de jan." hero>
        x
      </Tile>,
    );
    expect(container.innerHTML).not.toMatch(/text-(ink|accent|good|warn|bad|calm)/);
  });

  it('keeps the title and the aside readable on a neutral tile', () => {
    render(
      <Tile title="Sono" aside="score 81">
        x
      </Tile>,
    );
    expect(screen.getByRole('heading', { name: 'Sono' })).toHaveClass('text-ink');
    expect(screen.getByText('score 81')).toHaveClass('text-ink-2');
  });
});

describe('HeroBand', () => {
  it('is a gradient band that bleeds to the edges of the tile around it', () => {
    render(<HeroBand>42 dias</HeroBand>);
    expect(screen.getByText('42 dias')).toHaveClass('hero-band', '-mx-5', '-mt-5');
  });
});

describe('Button', () => {
  it('has three heights and an icon form', () => {
    render(
      <>
        <Button size="sm">a</Button>
        <Button>b</Button>
        <Button size="lg">c</Button>
        <Button icon aria-label="Tema">
          i
        </Button>
      </>,
    );
    expect(screen.getByText('a')).toHaveClass('min-h-10');
    expect(screen.getByText('b')).toHaveClass('min-h-11');
    expect(screen.getByText('c')).toHaveClass('min-h-12');
    expect(screen.getByRole('button', { name: 'Tema' })).toHaveClass('size-10');
  });

  it('the primary button hovers with the theme token, not white', () => {
    render(<Button variant="primary">ok</Button>);
    expect(screen.getByText('ok').className).toContain('hover:bg-ink-hover');
    expect(screen.getByText('ok').className).not.toContain('hover:bg-white');
    expect(screen.getByText('ok')).toHaveClass('bg-ink', 'text-on-ink');
  });

  it('writes the danger label with the ink token', () => {
    render(<Button variant="danger">Remover prova</Button>);
    expect(screen.getByText('Remover prova')).toHaveClass('text-bad-ink');
  });
});

describe('Field', () => {
  it('shows the hint when there is no error', () => {
    render(<Field label="Tempo alvo" hint="h:mm:ss" />);
    expect(screen.getByText('h:mm:ss')).toBeInTheDocument();
    expect(screen.getByLabelText('Tempo alvo')).not.toHaveAttribute('aria-invalid');
  });

  it('shows an error in place of the hint and flags the input', () => {
    render(<Field label="Tempo alvo" hint="h:mm:ss" error="Os minutos vão de 00 a 59." />);
    const input = screen.getByLabelText('Tempo alvo');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Os minutos vão de 00 a 59.');
    expect(input.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id);
    expect(screen.queryByText('h:mm:ss')).toBeNull();
  });
});

describe('Badge', () => {
  it('writes status with the ink token on the tint', () => {
    render(<Badge tone="warn">Bom para treinar</Badge>);
    expect(screen.getByText('Bom para treinar')).toHaveClass('bg-warn-tint', 'text-warn-ink');
  });

  it('is neutral without a tone', () => {
    render(<Badge>Manutenção</Badge>);
    expect(screen.getByText('Manutenção')).toHaveClass('bg-raised', 'text-ink-2');
  });
});
