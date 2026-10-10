import React, { useEffect, useState } from 'react';

// Fecha de nacimiento con 3 selectores (día · mes · año) en español. El
// <input type="date"> nativo se muestra en el idioma del navegador
// ("mm/dd/yyyy" en celulares en inglés) y confunde. Devuelve siempre
// "YYYY-MM-DD" (el mismo formato de antes) o '' mientras falte una parte.

const MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const pad = (n: number) => String(n).padStart(2, '0');

const daysInMonth = (year: number, month: number) =>
  new Date(year || 2000, month, 0).getDate();

interface BirthdateSelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

export const BirthdateSelect: React.FC<BirthdateSelectProps> = ({ id, value, onChange, className = '' }) => {
  const [parts, setParts] = useState(() => {
    const [y, m, d] = value ? value.split('-').map(Number) : [0, 0, 0];
    return { d: d || 0, m: m || 0, y: y || 0 };
  });

  // Si el valor se limpia desde afuera (reset del formulario), vaciar.
  useEffect(() => {
    if (!value) setParts(p => (p.d && p.m && p.y ? { d: 0, m: 0, y: 0 } : p));
  }, [value]);

  const update = (next: { d: number; m: number; y: number }) => {
    // Ajusta el día si el mes elegido tiene menos días (ej. 31 → febrero).
    if (next.d && next.m && next.d > daysInMonth(next.y, next.m)) next.d = daysInMonth(next.y, next.m);
    setParts(next);
    onChange(next.d && next.m && next.y ? `${next.y}-${pad(next.m)}-${pad(next.d)}` : '');
  };

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 90 }, (_, i) => currentYear - i);
  const maxDay = parts.m ? daysInMonth(parts.y, parts.m) : 31;

  const base = `min-w-0 px-3 py-3 bg-black/70 border border-slate-800 focus:border-slate-400 rounded-xl text-xs sm:text-sm outline-none transition-all cursor-pointer ${className}`;
  const tone = (v: number) => (v ? 'text-slate-100' : 'text-slate-500');

  return (
    <div id={id} className="grid grid-cols-[1fr_1.6fr_1.2fr] gap-2" role="group" aria-label="Fecha de nacimiento">
      <select
        aria-label="Día"
        required
        value={parts.d || ''}
        onChange={e => update({ ...parts, d: Number(e.target.value) })}
        className={`${base} ${tone(parts.d)}`}
      >
        <option value="" disabled>Día</option>
        {Array.from({ length: maxDay }, (_, i) => i + 1).map(d => (
          <option key={d} value={d}>{d}</option>
        ))}
      </select>
      <select
        aria-label="Mes"
        required
        value={parts.m || ''}
        onChange={e => update({ ...parts, m: Number(e.target.value) })}
        className={`${base} ${tone(parts.m)}`}
      >
        <option value="" disabled>Mes</option>
        {MONTHS.map((name, i) => (
          <option key={name} value={i + 1}>{name}</option>
        ))}
      </select>
      <select
        aria-label="Año"
        required
        value={parts.y || ''}
        onChange={e => update({ ...parts, y: Number(e.target.value) })}
        className={`${base} ${tone(parts.y)}`}
      >
        <option value="" disabled>Año</option>
        {years.map(y => (
          <option key={y} value={y}>{y}</option>
        ))}
      </select>
    </div>
  );
};
