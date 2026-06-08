type ResultCardProps = {
  title: string;
  children: React.ReactNode;
};

export function ResultCard({ title, children }: ResultCardProps) {
  return (
    <section className="rounded-lg border border-ink/10 bg-white p-5 shadow-soft">
      <h2 className="text-lg font-semibold text-ink">{title}</h2>
      <div className="mt-4 space-y-3 text-sm leading-6 text-ink/78">{children}</div>
    </section>
  );
}

function normalizeItems(items: unknown) {
  if (Array.isArray(items)) {
    return items.map((item) => (typeof item === "string" ? item : JSON.stringify(item))).filter(Boolean);
  }

  if (typeof items === "string") {
    return items.trim() ? [items] : [];
  }

  if (items && typeof items === "object") {
    return Object.values(items).map((item) => (typeof item === "string" ? item : JSON.stringify(item))).filter(Boolean);
  }

  return [];
}

export function BulletList({ items }: { items: unknown }) {
  const normalizedItems = normalizeItems(items);

  if (!normalizedItems.length) {
    return <p className="text-ink/50">暂无明显内容。</p>;
  }

  return (
    <ul className="space-y-2">
      {normalizedItems.map((item) => (
        <li key={item} className="flex gap-2">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ink/45" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}
