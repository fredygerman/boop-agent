"use client";

export type SelectFilter = {
  key: string;
  label: string;
  value: string;
  options: Array<{ label: string; value: string }>;
  onChange: (value: string) => void;
};

export function TableFilters({
  search,
  onSearchChange,
  selects,
}: {
  search: string;
  onSearchChange: (value: string) => void;
  selects: SelectFilter[];
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end gap-3">
      <label className="text-xs">
        Search
        <input
          className="block border rounded px-2 py-1 bg-transparent min-w-[220px]"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search"
        />
      </label>
      {selects.map((select) => (
        <label key={select.key} className="text-xs">
          {select.label}
          <select
            className="block border rounded px-2 py-1 bg-transparent min-w-[140px]"
            value={select.value}
            onChange={(e) => select.onChange(e.target.value)}
          >
            {select.options.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
}
