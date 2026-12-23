/** A strip of the palette's colours. */
export function SwatchStrip({ hexes, className = 'h-12' }: { hexes: string[]; className?: string }) {
  return (
    <div aria-hidden="true" className={`flex overflow-hidden rounded-xl ring-1 ring-black/10 dark:ring-white/10 ${className}`}>
      {hexes.map((hex, i) => (
        <span key={i} className="flex-1" style={{ backgroundColor: hex }} />
      ))}
    </div>
  )
}
