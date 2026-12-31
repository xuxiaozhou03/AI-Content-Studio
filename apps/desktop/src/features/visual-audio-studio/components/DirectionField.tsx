import type { ChangeEvent } from "react";

interface DirectionFieldProps {
  id: string;
  label: string;
  value: string;
  rows?: number;
  onChange: (value: string) => void;
}

export function DirectionField({
  id,
  label,
  value,
  rows = 3,
  onChange,
}: DirectionFieldProps) {
  function handleChange(event: ChangeEvent<HTMLTextAreaElement>) {
    onChange(event.target.value);
  }

  return (
    <label className="direction-field" htmlFor={id}>
      <span>{label}</span>
      <textarea id={id} value={value} rows={rows} onChange={handleChange} />
    </label>
  );
}
