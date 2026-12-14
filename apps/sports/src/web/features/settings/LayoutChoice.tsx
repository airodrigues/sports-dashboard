import { layouts, sections, useLayouts, saveLayouts, type Layout } from '../../lib/layout';
import { Newspaper, Orbit, Flag, LayoutGrid, Gauge, Grid2x2 } from 'lucide-react';
const icons = { gazeta: Newspaper, orbita: Orbit, pista: Flag, zonas: LayoutGrid, chronograph: Gauge, monolith: Grid2x2 };
const names = Object.keys(layouts) as Layout[];
export function LayoutChoice() {
  const prefs = useLayouts();
  return (
    <div className="layout-choice">
      <fieldset>
        <legend>Layout padrão</legend>
        <div>
          {names.map((name) => {
            const Icon = icons[name];
            return (
              <label key={name}>
                <input
                  type="radio"
                  name="sports-layout"
                  checked={prefs.default === name}
                  onChange={() => saveLayouts({ ...prefs, default: name })}
                />
                <Icon size={17} aria-hidden />
                {layouts[name]}
              </label>
            );
          })}
        </div>
      </fieldset>
      <p className="text-sm text-ink-2">Escolha um visual para este navegador. O tema claro ou escuro vale para todos os layouts.</p>
      <details open={Object.keys(prefs.areas).length > 0 || undefined}>
        <summary>Layout por área</summary>
        {Object.entries(sections).map(([path, label]) => {
          const area = path as keyof typeof sections;
          return (
            <label key={path}>
              {label}
              <select
                value={prefs.areas[area] ?? ''}
                onChange={(event) => {
                  const areas = { ...prefs.areas };
                  if (event.target.value) areas[area] = event.target.value as Layout;
                  else delete areas[area];
                  saveLayouts({ ...prefs, areas });
                }}
              >
                <option value="">Padrão · {layouts[prefs.default]}</option>
                {names.map((n) => (
                  <option key={n} value={n}>
                    {layouts[n]}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
        <button type="button" className="text-sm underline min-h-11" onClick={() => saveLayouts({ ...prefs, areas: {} })}>
          Usar o padrão em todas as áreas
        </button>
      </details>
    </div>
  );
}
