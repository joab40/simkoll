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
    reader.onload = ()=>resolve({clip:reader.result,sourceIndices})
    reader.onerror = ()=>reject(reader.error)
    reader.readAsDataURL(new Blob([bytes],{type:'video/mp4'}))
  })
}
