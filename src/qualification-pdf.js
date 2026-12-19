import { raceName } from '../shared/qualifications.js'

const invalid = () => { throw new Error('Tabellen kunde inte läsas säkert. Använd en PDF med text, åldersklasser och kolumner för 25 m och 50 m, eller lägg in tiderna manuellt.') }

// A PDF text run may contain several times or invisible spreadsheet cells.
// Match by position, never by order in the PDF stream or by counting non-empty cells.
export function readQualificationPage(items, visible) {
  const cells = items.filter(i=>i.str?.trim()).map(i=>({
    label:i.str.trim().replace(/[–−]/g,'-'), x:i.transform[4]+i.width/2, y:i.transform[5], width:i.width,
  }))
  const title = cells.find(c=>/^Kvaltider\s/i.test(c.label))?.label
  const groups = cells.filter(c=>/^(Flickor|Pojkar|Damer|Herrar|Mix)$/i.test(c.label))
  const ages = cells.filter(c=>/^\d+\s*-\s*\d+ år$/i.test(c.label)).sort((a,b)=>a.x-b.x)
  const columns = cells.filter(c=>/^(25|50)\s*m$/i.test(c.label)).sort((a,b)=>a.x-b.x)
  if (!title || groups.length!==1 || !ages.length || columns.length!==2*ages.length) invalid()
  columns.forEach((column,i)=>{
    const age = ages[Math.floor(i/2)]
    if (parseInt(column.label)!==(i%2 ? 50 : 25) || Math.abs(age.x-column.x)>32 || Math.abs(column.y-columns[0].y)>2) invalid()
    column.category = groups[0].label+' '+age.label
  })
  const events = cells.filter(c=>c.x<columns[0].x && raceName(c.label))
  const standards = []
  for (const cell of cells) {
    if (!/\d[:.,]\d/.test(cell.label)) continue
    const times = cell.label.split(/\s+/)
    const matching = events.filter(row=>Math.abs(row.y-cell.y)<2)
    if (matching.length!==1 || times.some(t=>!/^(\d{1,2}:)?\d{2}[,.]\d{2}$/.test(t))) invalid()
    times.forEach((time,i)=>{
      const x = cell.x + cell.width*((i+.5)/times.length-.5)
      const hits = columns.filter(col=>Math.abs(col.x-x)<10)
      if (hits.length!==1) invalid()
      const column = hits[0]
      if (!visible(column.x,cell.y)) return
      standards.push({category:column.category, event:raceName(matching[0].label),pool:parseInt(column.label),time})
    })
  }
  if (!standards.length) invalid()
  return {title, standards, annual:cells.some(c=>c.label.includes('1 januari året närmast före tävlingsåret') && c.label.includes('dagen före sista ordinarie anmälningsdag'))}
}

export async function readQualificationPdf(file) {
  if (!file || file.size>10*1024*1024) throw new Error('Välj en PDF på högst 10 MB.')
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default
  const task = pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false})
  const pages = []
  try {
    const doc = await task.promise
    if (doc.numPages>16) invalid()
    for (let n=1;n<=doc.numPages;n++) {
      const page = await doc.getPage(n)
      const viewport = page.getViewport({scale:2})
      if (viewport.width*viewport.height>9000000 || viewport.rotation!==0) invalid()
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      const ctx = canvas.getContext('2d',{willReadFrequently:true})
      await page.render({canvasContext:ctx,viewport}).promise
      const {items} = await page.getTextContent()
      pages.push(readQualificationPage(items,(x,y)=>{
        // Sample inside the column, away from grid lines and the neighbouring rows.
        const [cx,cy] = viewport.convertToViewportPoint(x,y)
        const pixels = ctx.getImageData(Math.round(cx)-28,Math.round(cy)-15,56,16).data
        let ink = 0
        for(let i=0;i<pixels.length;i+=4) if (pixels[i]+pixels[i+1]+pixels[i+2]<540) ink++
        if (ink>0 && ink<40) invalid()
        return ink>=40
      }))
      canvas.width = canvas.height = 0
      page.cleanup()
    }
  } finally { await task.destroy() }
  if (pages.some(p=>p.title!==pages[0].title)) invalid()
  const years = pages[0].title.match(/(20\d{2})(?:\s*-\s*(20\d{2}))?$/)
  const season = Number(years?.[1]) || new Date().getFullYear()
  const title = pages[0].title.replace(/^Kvaltider\s+/i,'').replace(years?.[0] || '','').trim()
  return {season,title,through:Number(years?.[2]) || season,annual:pages.every(p=>p.annual),standards:pages.flatMap(p=>p.standards)}
}
