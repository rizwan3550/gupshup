export function LoadingDots({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`} role="status" aria-label="Loading">
      <span className="w-2 h-2 rounded-full bg-gs-primary animate-bounce motion-reduce:animate-pulse [animation-delay:-0.3s]" />
      <span className="w-2 h-2 rounded-full bg-gs-primary animate-bounce motion-reduce:animate-pulse [animation-delay:-0.15s]" />
      <span className="w-2 h-2 rounded-full bg-gs-primary animate-bounce motion-reduce:animate-pulse" />
    </span>
  )
}
