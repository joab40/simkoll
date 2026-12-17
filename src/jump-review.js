import { jumpMeasurement } from './jump-measure.js'

// Keep the two 1-based AI image numbers tied to the exact local samples.
export function reviewWindows(frames,marks) {
  if (frames.length < 8 || !jumpMeasurement(frames,...marks)) return null
  return marks.map(mark=>Math.max(0,Math.min(frames.length-8,mark-4)))
}

export function reviewProposal(frames,starts,reply) {
  const positions = [reply.takeoff,reply.landing]
  if (reply.issue !== 'clear' || !positions.every(i=>Number.isInteger(i) && i>=2 && i<=8)) return null
  const marks = positions.map((i,n)=>starts[n]+i-1)
  const result = jumpMeasurement(frames,...marks)
  return result ? {marks,...result} : null
}

export function videoProposal(frames,sourceIndices,clipFrames) {
  if (!Array.isArray(clipFrames) || clipFrames.length!==2) return null
  const marks = []
  for (const i of clipFrames) {
    if (!Number.isInteger(i) || i<1 || i>=sourceIndices.length) return null
    const before = frames[sourceIndices[i-1]], after = frames[sourceIndices[i]]
    if (!before || !after || !(after.time>before.time) || after.time-before.time>.067) return null
    marks.push(sourceIndices[i])
  }
  const result = jumpMeasurement(frames,...marks)
  return result ? {marks,...result} : null
}

// Only the floor region is drawn onto the outgoing JPEG. No video metadata.
export function reviewSheet(frames,start,floor) {
  const {width,height} = frames[start].image
  const top = Math.floor(height*Math.max(.32,floor-.22))
  const bottom = Math.min(height,Math.ceil(height*(floor+.13)))
  const inset = Math.round(width*.1)
  const w = width-2*inset, h = bottom-top
  if (h < 12 || w < 12 || floor*height < top+8) throw new Error('crop')
  const columns = w > h*1.6 ? 2 : 4
  const canvas = document.createElement('canvas')
  canvas.width = (w+4)*columns
  canvas.height = (h+22)*(8/columns)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#091f2a'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.fillStyle = 'white'
  ctx.font = 'bold 15px sans-serif'
  for (let i=0;i<8;i++) {
    const image = frames[start+i].image
    if (image.width!==width || image.height!==height) throw new Error('resize')
    const x = (w+4)*(i%columns)+2, y = (h+22)*Math.floor(i/columns)
    ctx.fillText(String(i+1),x+2,y+16)
    ctx.putImageData(image,x-inset,y+20-top,inset,top,w,h)
  }
  return canvas.toDataURL('image/jpeg',.92)
}
