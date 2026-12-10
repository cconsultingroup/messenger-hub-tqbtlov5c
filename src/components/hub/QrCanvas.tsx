import { useEffect, useRef } from 'react'
import QRCode from 'qrcode'

/** QR Code real (escaneável) desenhado em canvas a partir do payload do servidor. */
export function QrCanvas({ payload }: { payload: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || !payload) return
    let cancelled = false

    QRCode.toCanvas(canvas, payload, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#ffffff' },
    }).catch(() => {
      // payload inválido ou muito longo para um QR — limpa o canvas
      if (!cancelled) {
        const ctx = canvas.getContext('2d')
        ctx?.clearRect(0, 0, canvas.width, canvas.height)
      }
    })

    return () => {
      cancelled = true
    }
  }, [payload])

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={`QR Code de pareamento do WhatsApp — payload: ${payload}`}
      className="mx-auto rounded-lg bg-white"
    />
  )
}
