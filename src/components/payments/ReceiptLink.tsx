import { useState } from 'react'
import { Paperclip } from 'lucide-react'
import { toast } from 'sonner'
import { getReceiptUrl } from '@/lib/storage'
import { Button } from '@/components/ui/button'

export function ReceiptLink({ path }: { path: string | null }) {
  const [loading, setLoading] = useState(false)
  if (!path) return null

  async function open() {
    setLoading(true)
    const url = await getReceiptUrl(path!)
    setLoading(false)
    if (!url) { toast.error('No pude generar el link'); return }
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  return (
    <Button type="button" size="icon" variant="ghost" onClick={open} disabled={loading} title="Ver comprobante">
      <Paperclip className="h-4 w-4 text-primary" />
    </Button>
  )
}
