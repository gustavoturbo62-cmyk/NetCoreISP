import { Layers } from 'lucide-react';

export function ModulePlaceholderPage({
  title,
  description,
  phase,
}: {
  title: string;
  description: string;
  phase: string;
}) {
  return (
    <div
      className="rounded-2xl border p-10 text-center space-y-3 max-w-xl mx-auto mt-8"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div
        className="mx-auto h-10 w-10 rounded-xl flex items-center justify-center"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--brand-primary) 12%, transparent)',
          color: 'var(--brand-primary)',
        }}
      >
        <Layers className="h-5 w-5" />
      </div>
      <h1 className="text-base font-semibold">{title}</h1>
      <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
        {description}
      </p>
      <span
        className="inline-block text-[11px] font-mono-tech px-2.5 py-1 rounded-full border"
        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
      >
        Programado en {phase}
      </span>
    </div>
  );
}
