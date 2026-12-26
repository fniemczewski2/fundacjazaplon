type SwitchProps = {
  checked: boolean;
  onChange: (value: boolean) => void;
  title: string;
  hint?: string;
};

/** Przełącznik: natywny checkbox (role=switch), więc działa z klawiatury i czytnikiem; klik w cały wiersz. */
export default function Switch({ checked, onChange, title, hint }: Readonly<SwitchProps>) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
      <input
        type="checkbox"
        role="switch"
        aria-checked={checked}
        className="peer sr-only"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span
        aria-hidden="true"
        className="border-field-border bg-surface after:bg-ink-muted peer-checked:border-brand-ink peer-checked:bg-brand-ink peer-checked:after:bg-ink-inverse peer-focus-visible:outline-brand-ink relative mt-0.5 inline-block h-6 w-11 shrink-0 rounded-full border transition-colors peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 motion-reduce:transition-none after:absolute after:top-0.5 after:left-0.5 after:size-4.5 after:rounded-full after:transition-transform after:content-[''] motion-reduce:after:transition-none"
      />
      <span className="min-w-0">
        <span className="block font-semibold">{title}</span>
        {hint && <span className="muted block text-sm">{hint}</span>}
      </span>
    </label>
  );
}
