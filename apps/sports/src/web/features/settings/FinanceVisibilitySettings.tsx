import { useFinanceVisibility } from '../finance/visibility';

const checkbox = 'size-5 shrink-0 cursor-pointer accent-accent';

export function FinanceVisibilitySettings() {
  const [visibility, save] = useFinanceVisibility();

  return (
    <div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-ink">
        <input type="checkbox" className={checkbox} checked={visibility.hideIncome} onChange={(event) => save({ ...visibility, hideIncome: event.target.checked })} />
        Esconder receitas
      </label>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-ink">
        <input type="checkbox" className={checkbox} checked={visibility.hideInvestments} onChange={(event) => save({ ...visibility, hideInvestments: event.target.checked })} />
        Esconder investimentos
      </label>
      <p className="text-xs text-ink-3">A escolha vale neste navegador.</p>
    </div>
  );
}
