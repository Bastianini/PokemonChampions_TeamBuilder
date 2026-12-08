import {Icons, Sprites} from '@pkmn/img';
import {useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import {ITEMS, TYPES, TYPE_COLORS, toID} from '../lib/data';

export function TypeBadge({type, small}: {type: string; small?: boolean}) {
  return (
    <span className={`type-badge${small ? ' small' : ''}`} style={{background: TYPE_COLORS[type] ?? '#888'}}>
      {TYPES[type]?.nameEs ?? type}
    </span>
  );
}

export function CategoryBadge({category}: {category: string}) {
  const label = category === 'Physical' ? 'Físico' : category === 'Special' ? 'Especial' : 'Estado';
  return <span className={`cat-badge cat-${category.toLowerCase()}`}>{label}</span>;
}

export function PokemonSprite({name, size = 96}: {name: string; size?: number}) {
  const sprite = Sprites.getPokemon(name, {gen: 'ani'});
  const fallback = Sprites.getPokemon(name, {gen: 'gen5'}).url;
  return (
    <img
      className="sprite"
      src={sprite.url}
      alt={name}
      loading="lazy"
      style={{maxWidth: size, maxHeight: size, imageRendering: sprite.pixelated ? 'pixelated' : undefined}}
      onError={(e) => {
        const img = e.currentTarget;
        if (img.src !== fallback) img.src = fallback;
      }}
    />
  );
}

export function PokemonIcon({name}: {name: string}) {
  return <span className="pkm-icon" style={Icons.getPokemon(name).css} aria-hidden />;
}

export function ItemIcon({item}: {item: string}) {
  const name = ITEMS[item]?.name ?? item;
  return <span className="item-icon" style={Icons.getItem(name).css} aria-hidden />;
}

export interface Option {
  value: string;
  label: string;
  /** Texto extra para la búsqueda (p. ej. nombre en inglés) */
  search?: string;
  left?: ReactNode;
  right?: ReactNode;
  sub?: string;
  /** Texto al pasar el ratón */
  title?: string;
  disabled?: boolean;
}

/** Desplegable con buscador y teclado */
export function SearchSelect({
  value, options, onChange, placeholder, allowClear, renderValue, autoOpen, onAutoOpen,
}: {
  value: string | null;
  options: Option[];
  onChange: (v: string | null) => void;
  placeholder?: string;
  allowClear?: boolean;
  renderValue?: (o: Option) => ReactNode;
  /** Si es true, se abre el buscador con el cursor listo para escribir y se avisa con onAutoOpen */
  autoOpen?: boolean;
  onAutoOpen?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const selected = options.find((o) => o.value === value) ?? null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qid = toID(q);
    if (!q) return options;
    return options.filter((o) =>
      o.label.toLowerCase().includes(q) || toID(o.label).includes(qid) || (o.search && toID(o.search).includes(qid)),
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  useEffect(() => {
    listRef.current?.querySelector('.active')?.scrollIntoView({block: 'nearest'});
  }, [active]);

  const pick = (o: Option) => {
    if (o.disabled) return;
    onChange(o.value);
    setOpen(false);
    setQuery('');
  };

  const openList = (initial = '') => {
    setOpen(true);
    setQuery(initial);
    setActive(initial ? 0 : Math.max(0, options.findIndex((o) => o.value === value)));
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  useEffect(() => {
    if (!autoOpen) return;
    openList();
    onAutoOpen?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpen]);

  return (
    <div className="ss" ref={boxRef}>
      <button type="button" className={`ss-trigger${selected ? '' : ' empty'}`} onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={(e) => {
          // Empezar a escribir sobre el campo abre el buscador con esa letra
          if (!open && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); openList(e.key); }
          else if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) { e.preventDefault(); openList(); }
        }}>
        {selected ? (renderValue ? renderValue(selected) : <>{selected.left}<span className="ss-value">{selected.label}</span></>) : <span className="ss-value">{placeholder ?? 'Elegir...'}</span>}
        <span className="ss-caret">▾</span>
      </button>
      {open && (
        <div className="ss-pop">
          <input
            ref={inputRef}
            autoFocus
            className="ss-input"
            value={query}
            placeholder="Buscar..."
            onChange={(e) => { setQuery(e.target.value); setActive(0); }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(filtered.length - 1, a + 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
              else if (e.key === 'Enter') { e.preventDefault(); const o = filtered[active]; if (o) pick(o); }
              else if (e.key === 'Escape') setOpen(false);
            }}
          />
          <ul className="ss-list" ref={listRef}>
            {allowClear && value && (
              <li className="ss-opt clear" onMouseDown={(e) => { e.preventDefault(); onChange(null); setOpen(false); }}>Quitar</li>
            )}
            {filtered.slice(0, 200).map((o, i) => (
              <li
                key={o.value}
                className={`ss-opt${i === active ? ' active' : ''}${o.disabled ? ' disabled' : ''}${o.value === value ? ' selected' : ''}`}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => { e.preventDefault(); pick(o); }}
                title={o.title ?? o.sub}
              >
                {o.left}
                <span className="ss-label">
                  <span>{o.label}{o.search && toID(o.search) !== toID(o.label) && <em className="alt-name"> · {o.search}</em>}</span>
                  {o.sub && <small>{o.sub}</small>}
                </span>
                {o.right}
              </li>
            ))}
            {filtered.length === 0 && <li className="ss-empty">Sin resultados</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

export function Modal({title, onClose, children}: {title: string; onClose: () => void; children: ReactNode}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-label={title}>
        <header>
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Cerrar">✕</button>
        </header>
        {children}
      </div>
    </div>
  );
}
