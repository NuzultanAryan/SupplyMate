// Renderer markdown-ringan (hanya **tebal**, bullet, dan nomor). Tanpa dangerouslySetInnerHTML.
export function RichText({ text }: { text: string }) {
  return (
    <div className="space-y-1 text-sm leading-relaxed">
      {text.split("\n").map((line, i) => {
        if (!line.trim()) return <div key={i} className="h-1" />;
        const indent = line.match(/^\s*/)?.[0].length ?? 0;
        const parts = line.trim().split(/(\*\*[^*]+\*\*)/g).map((p, k) => (p.startsWith("**") && p.endsWith("**") ? <strong key={k}>{p.slice(2, -2)}</strong> : <span key={k}>{p}</span>));
        return <div key={i} style={{ paddingLeft: indent * 6 }}>{parts}</div>;
      })}
    </div>
  );
}
