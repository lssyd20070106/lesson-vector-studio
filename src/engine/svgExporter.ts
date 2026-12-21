import { ACADEMIC_THEMES } from './themes'
import type { VectorPrimitive, VectorScene } from '../types/lesson'

const PX_PER_INCH = 100
const FONT_SANS = "'PingFang SC', 'Microsoft YaHei', 'Noto Sans SC', sans-serif"
const FONT_MONO = "'JetBrains Mono', 'Cascadia Code', Consolas, 'Microsoft YaHei', monospace"

function escXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function f(n: number): string {
  return Number(n.toFixed(2)).toString()
}

function renderPrimitiveSvg(prim: VectorPrimitive, themeId: VectorScene['themeId']): string {
  const theme = ACADEMIC_THEMES[themeId]
  const px = (inch: number) => inch * PX_PER_INCH

  if (prim.kind === 'rect') {
    const rx = prim.radius ? Math.min(prim.radius, Math.min(prim.w, prim.h) / 2) * PX_PER_INCH : 0
    const sw = prim.stroke && prim.strokeWidth ? (prim.strokeWidth * PX_PER_INCH) / 72 : 0
    const dash = prim.dash === 'dash' ? ' stroke-dasharray="6 4"' : ''
    const opacity = prim.opacity !== undefined ? ` opacity="${prim.opacity}"` : ''
    return `<rect x="${f(px(prim.x))}" y="${f(px(prim.y))}" width="${f(px(prim.w))}" height="${f(px(prim.h))}"${rx > 0 ? ` rx="${f(rx)}" ry="${f(rx)}"` : ''} fill="${prim.fill}"${sw > 0 ? ` stroke="${prim.stroke}" stroke-width="${f(sw)}"` : ' stroke="none"'}${dash}${opacity} />`
  }

  if (prim.kind === 'circle') {
    const sw = prim.stroke && prim.strokeWidth ? (prim.strokeWidth * PX_PER_INCH) / 72 : 0
    return `<circle cx="${f(px(prim.cx))}" cy="${f(px(prim.cy))}" r="${f(px(prim.r))}" fill="${prim.fill}"${sw > 0 ? ` stroke="${prim.stroke}" stroke-width="${f(sw)}"` : ' stroke="none"'} />`
  }

  if (prim.kind === 'line') {
    const sw = (prim.strokeWidth * PX_PER_INCH) / 72
    const dash = prim.dash === 'dash' ? ' stroke-dasharray="6 4"' : ''
    const x1 = px(prim.x1)
    const y1 = px(prim.y1)
    const x2 = px(prim.x2)
    const y2 = px(prim.y2)

    let out = `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${prim.stroke}" stroke-width="${f(sw)}" stroke-linecap="round"${dash} />`
    if (prim.arrowEnd) {
      const dx = x2 - x1
      const dy = y2 - y1
      const len = Math.hypot(dx, dy) || 1
      const ux = dx / len
      const uy = dy / len
      const headLen = Math.max(7.5, sw * 4.2)
      const halfW = headLen * 0.45
      const bx = x2 - ux * headLen
      const by = y2 - uy * headLen
      const p1x = bx - uy * halfW
      const p1y = by + ux * halfW
      const p2x = bx + uy * halfW
      const p2y = by - ux * halfW
      out += `<polygon points="${f(x2)},${f(y2)} ${f(p1x)},${f(p1y)} ${f(p2x)},${f(p2y)}" fill="${prim.stroke}" />`
    }
    return out
  }

  if (prim.kind === 'mask') {
    const x = px(prim.x)
    const y = px(prim.y)
    const w = px(prim.w)
    const h = px(prim.h)
    const rx = (prim.radius ?? 0.06) * PX_PER_INCH
    const fs = (10 * PX_PER_INCH) / 72
    const labelText = prim.order !== undefined ? `${prim.order}. ${prim.label}` : prim.label
    return [
      `<g data-mask-node="${escXml(prim.nodeId)}"${prim.order !== undefined ? ` data-mask-order="${prim.order}"` : ''}>`,
      `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(rx)}" ry="${f(rx)}" fill="${theme.maskBg}" stroke="${theme.maskBorder}" stroke-width="1.5" stroke-dasharray="6 4" />`,
      `<text x="${f(x + w / 2)}" y="${f(y + h / 2)}" font-family="${FONT_SANS}" font-size="${f(fs)}" font-weight="600" fill="${theme.maskText}" text-anchor="middle" dominant-baseline="central">${escXml(labelText)}</text>`,
      `</g>`,
    ].join('')
  }

  // Text primitive (纯标准 <text>/<tspan>，零 foreignObject，AI/Inkscape/Figma 均原生可编辑)
  const fsPx = (prim.fontSize * PX_PER_INCH) / 72
  const ls = prim.lineSpacing ?? 1.35
  const lhPx = fsPx * ls
  const lines = prim.lines.length > 0 ? prim.lines : ['']
  const totalTextH = lines.length * lhPx
  const boxX = px(prim.x)
  const boxY = px(prim.y)
  const boxW = px(prim.w)
  const boxH = px(prim.h)

  let startY = boxY + fsPx * 0.92
  if (prim.valign === 'middle') {
    startY = boxY + Math.max(0, (boxH - totalTextH) / 2) + fsPx * 0.88
  } else if (prim.valign === 'bottom') {
    startY = boxY + Math.max(0, boxH - totalTextH) + fsPx * 0.88
  }

  const anchor = prim.align === 'center' ? 'middle' : prim.align === 'right' ? 'end' : 'start'
  const textX =
    prim.align === 'center' ? boxX + boxW / 2 : prim.align === 'right' ? boxX + boxW : boxX
  const fontFamily = prim.mono ? FONT_MONO : FONT_SANS
  const fontWeight = prim.bold ? '700' : '400'
  const fontStyle = prim.italic ? 'italic' : 'normal'

  const tspans = lines
    .map(
      (line, idx) =>
        `<tspan x="${f(textX)}" y="${f(startY + idx * lhPx)}">${escXml(line || ' ')}</tspan>`,
    )
    .join('')

  return `<text font-family="${fontFamily}" font-size="${f(fsPx)}" font-weight="${fontWeight}" font-style="${fontStyle}" fill="${prim.color}" text-anchor="${anchor}">${tspans}</text>`
}

/** 导出零 foreignObject、无滤镜、按节点干净分组的标准纯净 SVG */
export function buildCleanSvg(scene: VectorScene): string {
  const vw = scene.width * PX_PER_INCH
  const vh = scene.height * PX_PER_INCH

  const backgroundGroup: string[] = []
  const nodeGroups = new Map<string, string[]>()
  const topMaskGroup: string[] = []

  for (const prim of scene.primitives) {
    const svgEl = renderPrimitiveSvg(prim, scene.themeId)
    if (prim.kind === 'mask') {
      topMaskGroup.push(svgEl)
    } else if ('nodeId' in prim && prim.nodeId) {
      const list = nodeGroups.get(prim.nodeId) ?? []
      list.push(svgEl)
      nodeGroups.set(prim.nodeId, list)
    } else {
      backgroundGroup.push(svgEl)
    }
  }

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(vw)} ${f(vh)}" width="${f(vw)}" height="${f(vh)}">`,
    `<rect x="0" y="0" width="${f(vw)}" height="${f(vh)}" fill="${scene.background}" />`,
    `<g id="layer-chrome-and-connectors">${backgroundGroup.join('')}</g>`,
  ]

  for (const [nodeId, els] of nodeGroups.entries()) {
    parts.push(`<g id="node-${escXml(nodeId)}">${els.join('')}</g>`)
  }

  if (topMaskGroup.length > 0) {
    parts.push(`<g id="layer-classroom-masks">${topMaskGroup.join('')}</g>`)
  }

  parts.push('</svg>')
  return parts.join('\n')
}

export async function svgToPngBlob(svgMarkup: string, scale = 2): Promise<Blob> {
  const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(svgBlob)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error('SVG 转位图渲染失败'))
      image.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(1333.3 * scale)
    canvas.height = Math.round(750 * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('无法获取 Canvas 2D 上下文')
    ctx.scale(scale, scale)
    ctx.drawImage(img, 0, 0, 1333.3, 750)
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob)
        else reject(new Error('PNG 导出失败'))
      }, 'image/png')
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}
