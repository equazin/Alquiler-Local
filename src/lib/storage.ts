import { supabase } from '@/lib/supabase'

const BUCKET = 'receipts'
const MAX_FILE_SIZE = 10 * 1024 * 1024
const ALLOWED_TYPES = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
  ['application/pdf', 'pdf'],
])

/**
 * Sube un comprobante al bucket. Los archivos viven bajo
 * `{business_id}/{timestamp}-{filename}` para que las policies por
 * carpeta funcionen.
 */
export async function uploadReceipt(businessId: string, file: File): Promise<string> {
  if (file.size > MAX_FILE_SIZE) throw new Error('El archivo supera el límite de 10 MB')
  const ext = ALLOWED_TYPES.get(file.type)
  if (!ext) throw new Error('Solo se permiten JPG, PNG, WebP o PDF')
  const path = `${businessId}/${Date.now()}-${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type || undefined,
  })
  if (error) throw error
  return path
}

export async function deleteReceipt(path: string): Promise<void> {
  const { error } = await supabase.storage.from(BUCKET).remove([path])
  if (error) throw error
}

/**
 * Genera una URL firmada (válida 1h) para mostrar/descargar el comprobante.
 */
export async function getReceiptUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, 3600)
  if (error) return null
  return data.signedUrl
}
