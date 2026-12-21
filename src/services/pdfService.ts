import * as pdfjsLib from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl

export interface PdfExtractResult {
  totalPages: number
  extractedPages: number[]
  text: string
  isLikelyScanned: boolean
}

/**
 * 解析类似 "1-3, 5" 的页码范围表达式；留空时默认提取前 6 页避免超长上下文爆炸
 */
export function parsePageRange(rangeStr: string, totalPages: number): number[] {
  const trimmed = rangeStr.trim()
  if (!trimmed) {
    return Array.from({ length: Math.min(6, totalPages) }, (_, i) => i + 1)
  }
  const set = new Set<number>()
  for (const seg of trimmed.split(/[,，\s]+/)) {
    if (!seg) continue
    const m = seg.match(/^(\d+)\s*[-~–]\s*(\d+)$/)
    if (m) {
      const a = Math.max(1, Math.min(totalPages, Number(m[1])))
      const b = Math.max(1, Math.min(totalPages, Number(m[2])))
      const [start, end] = a <= b ? [a, b] : [b, a]
      for (let p = start; p <= end; p += 1) set.add(p)
    } else if (/^\d+$/.test(seg)) {
      const p = Number(seg)
      if (p >= 1 && p <= totalPages) set.add(p)
    }
  }
  const sorted = Array.from(set).sort((a, b) => a - b)
  return sorted.length > 0 ? sorted.slice(0, 12) : [1]
}

/** 纯浏览器本地提取 PDF 指定页文本，零上传隐私泄露 */
export async function extractPdfText(
  file: File,
  pageRangeInput = '',
): Promise<PdfExtractResult> {
  const data = await file.arrayBuffer()
  const loadingTask = pdfjsLib.getDocument({ data })
  try {
    const pdf = await loadingTask.promise
    try {
      const totalPages = pdf.numPages
      const pages = parsePageRange(pageRangeInput, totalPages)

      const blocks: string[] = []
      let totalCharCount = 0

      for (const pageNum of pages) {
        const page = await pdf.getPage(pageNum)
        const content = await page.getTextContent()
        const strings: string[] = []
        for (const item of content.items) {
          if ('str' in item && typeof item.str === 'string') {
            const cleaned = item.str.trim()
            if (cleaned) strings.push(cleaned)
          }
        }
        const pageText = strings.join(' ')
        totalCharCount += pageText.length
        blocks.push(`【第 ${pageNum} 页】\n${pageText}`)
      }

      return {
        totalPages,
        extractedPages: pages,
        text: blocks.join('\n\n'),
        isLikelyScanned: totalCharCount < pages.length * 30,
      }
    } finally {
      try {
        await pdf.cleanup()
      } catch {
        // ignore cleanup error
      }
    }
  } finally {
    try {
      await loadingTask.destroy()
    } catch {
      // ignore destroy error
    }
  }
}
