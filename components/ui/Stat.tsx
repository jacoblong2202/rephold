/** One small number in a tile, with what it is under it. Three sit in a row. */
export function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="min-w-0 space-y-0.5 rounded-[18px] bg-white/[0.05] px-3 py-3">
      <p className="flex items-baseline gap-1">
        <span className="num text-[1.625rem] leading-7">{value}</span>
        {unit ? <span className="num truncate text-caption text-ink-2">{unit}</span> : null}
      </p>
      <p className="truncate text-caption text-ink-2">{label}</p>
    </div>
  );
}
