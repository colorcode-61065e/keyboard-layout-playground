import { useEffect, useState } from 'react'
import type { ExportSnapshot } from './exportSession'
import { createPrintPdfSession, printPdfKey } from './printPdfSession'
import type { PrintPdfRequest, PrintPdfState } from './printPdfSession'

/** Makes the PDF of `request` while `active`, again whenever it changes. `blob` is never one of another request. */
export function usePrintPdf(active: boolean, request: PrintPdfRequest, getSnapshot: () => ExportSnapshot): {
  readonly state: PrintPdfState; readonly blob: Blob | undefined; readonly retry: () => void } {
  const [state, setState] = useState<PrintPdfState>({ phase: 'preparing' })
  const [session] = useState(() => createPrintPdfSession(setState))
  useEffect(() => active ? () => session.stop() : undefined, [active, session])
  useEffect(() => { if (active) session.update(request, getSnapshot) })
  const blob = active && state.phase === 'ready' && state.result?.key === printPdfKey(request) ? state.result.blob : undefined
  return { state, blob, retry: session.retry }
}
