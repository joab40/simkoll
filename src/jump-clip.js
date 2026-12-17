// One page per second, with continuous 1-based labels. Copy the very same
// canvas as the encoder so a sparse video read cannot omit a transition.
function numberedFrames(source,count) {
  const page = document.createElement('canvas')
  const ctx = page.getContext('2d')
  const w = source.width, h = Math.min(source.height,Math.round(w*.95))
  const scale = Math.min(1,144/w)
  const width = Math.round(w*scale), height = Math.round(h*scale)
  const sheets = []
  return {sheets, add(i) {
    const tile = i%30
    if (!tile) {
      page.width = 5*(width+4)
      page.height = Math.ceil(Math.min(count-i,30)/5)*(height+22)
      ctx.fillStyle = '#091f2a'
      ctx.fillRect(0,0,page.width,page.height)
      ctx.fillStyle = 'white'
      ctx.font = 'bold 16px sans-serif'
    }
    const x = tile%5*(width+4)+2, y = Math.floor(tile/5)*(height+22)
    ctx.fillText(String(i+1),x+2,y+16)
    ctx.drawImage(source,0,source.height-h,w,h,x,y+20,width,height)
    if (tile===29 || i===count-1) sheets.push(page.toDataURL('image/jpeg',.84))
  }}
}

// Rebuild the clip from the analyzed pixels. Never pass through camera audio,
// the original filename, location tags or the original media container.
export async function makeJumpClip(frames,signal) {
  const {Output,Mp4OutputFormat,BufferTarget,CanvasSource} = await import('mediabunny')
  const canvas = document.createElement('canvas')
  const {width,height} = frames[0].image
  canvas.width = width - width%2
  canvas.height = height - height%2
  const ctx = canvas.getContext('2d')
  const output = new Output({format:new Mp4OutputFormat(),target:new BufferTarget()})
  const video = new CanvasSource(canvas,{codec:'avc',bitrate:550000})
  const duration = Math.min(8,frames.at(-1).time-frames[0].time+1/30)
  const count = Math.round(duration*30)
  const pages = numberedFrames(canvas,count)
  // The 30 fps copy can skip or repeat source frames. Save the actual mapping
  // on the device so flight time still uses the original timestamps.
  const sourceIndices = []
  output.addVideoTrack(video,{frameRate:30})
  try {
    await output.start()
    let index = 0
    for (let i=0;i<count;i++) {
      if (signal.aborted) throw new Error('cancel')
      const at = frames[0].time+i/30
      while (index+1<frames.length && frames[index+1].time<=at+1e-6) index++
      sourceIndices.push(index)
      const {image} = frames[index]
      if (image.width!==width || image.height!==height) throw new Error('resize')
      ctx.putImageData(image,0,0)
      pages.add(i)
      await video.add(i/30,1/30)
    }
    await output.finalize()
  } catch (e) {
    await output.cancel().catch(()=>{})
    throw e
  }
  const bytes = output.target.buffer
  if (!bytes || bytes.byteLength>2100000) throw new Error('size')
  return new Promise((resolve,reject)=>{
    const reader = new FileReader()
    reader.onload = ()=>{
      const frameSheets = pages.sheets
      // Retain the video-only path for very large or unsupported JPEG exports.
      const fits = frameSheets.every(s=>s.startsWith('data:image/jpeg;base64,') && s.length<=300000)
        && frameSheets.reduce((size,s)=>size+s.length,reader.result.length)<4000000
      resolve({clip:reader.result,sourceIndices,frameSheets:fits ? frameSheets : undefined})
    }
    reader.onerror = ()=>reject(reader.error)
    reader.readAsDataURL(new Blob([bytes],{type:'video/mp4'}))
  })
}
