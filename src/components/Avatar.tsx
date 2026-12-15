// WhatsApp-style avatar: a real photo when one exists, otherwise a
// colored circle with the name's first initial. The color is picked
// deterministically from the name so the same person always gets the
// same color across the app without storing one anywhere.
const PALETTE = ['#0f9d8f', '#e07a5f', '#3d5a80', '#9b5de5', '#f4a259', '#577590', '#e76f51', '#2a9d8f']

function colorFor(name: string) {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0
  return PALETTE[Math.abs(hash) % PALETTE.length]
}

export function Avatar({ url, name, size = 36 }: { url?: string | null; name?: string | null; size?: number }) {
  const label = (name ?? '?').trim()
  const initial = label ? label[0].toUpperCase() : '?'

  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={label}
        width={size}
        height={size}
        className="rounded-full object-cover shrink-0"
        style={{ width: size, height: size }}
      />
    )
  }

  return (
    <div
      className="rounded-full flex items-center justify-center shrink-0 text-white font-semibold font-sans"
      style={{ width: size, height: size, backgroundColor: colorFor(label), fontSize: size * 0.42 }}
    >
      {initial}
    </div>
  )
}
