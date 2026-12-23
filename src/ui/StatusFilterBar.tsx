import { FILTER_LABELS, FILTER_ORDER, type StatusFilter } from '../domain/statusFilter';

export function StatusFilterBar({
  counts,
  value,
  onChange,
}: {
  counts: Record<StatusFilter, number>;
  value: StatusFilter;
  onChange: (filter: StatusFilter) => void;
}) {
  return (
    <div role="group" aria-label="Filtr statusu" className="filter-bar">
      {FILTER_ORDER.map((filter) => {
        const selected = filter === value;
        return (
          <button
            key={filter}
            type="button"
            className={`filter-bar__button${selected ? ' filter-bar__button--active' : ''}`}
            aria-pressed={selected}
            onClick={() => onChange(filter)}
          >
            <span className="filter-bar__label">{FILTER_LABELS[filter]}</span>{' '}
            <span className="filter-bar__count">{counts[filter]}</span>
          </button>
        );
      })}
    </div>
  );
}
