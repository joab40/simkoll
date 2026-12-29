import { Unzip,UnzipInflate } from 'fflate'
import { swimReader } from './apple-swim.js'

const maxXml=2*1024**3
const maxZip=512*1024**2
const chunkSize=32*1024
const isExport=name=>!name.startsWith('__MACOSX/')&&/\.xml$/i.test(name)&&!/_cda\.xml$/i.test(name)

// Start skipped entries too, otherwise fflate queues compressed bytes for
// later extraction. Discard unrelated attachments without inflating them.
class ExportInflate extends UnzipInflate {
  constructor(name){
    super()
    this.skip=!isExport(name)
  }
  push(chunk,last){
    if(!this.skip)super.push(chunk,last)
  }
}

export async function readAppleFile(file,progress=()=>{}){
  if(!file?.size||!(/\.(zip|xml)$/i.test(file.name)))throw new Error('Välj en zip- eller XML-fil från Hälsa.')
  const zipped=/\.zip$/i.test(file.name)
  if(file.size>(zipped?maxZip:maxXml))throw new Error('Filen är för stor. Max 512 MB zip eller 2 GB XML.')
  const reader=swimReader(),decoder=new TextDecoder()
  let bytes=0,found=false,done=false,percent=0
  function read(chunk,last){
    bytes+=chunk.length
    if(bytes>maxXml)throw new Error('XML-filen är större än 2 GB. Prova Genvägar i stället.')
    reader.push(decoder.decode(chunk,{stream:!last}))
    done=last
  }
  const zip=zipped&&new Unzip(entry=>{
    if(found||!isExport(entry.name)){
      // For stored (uncompressed) files a no-op handler is sufficient.
      entry.ondata=()=>{}
      if(!found)entry.start()
      return
    }
    found=true
    entry.ondata=(error,data,last)=>{
      if(error)throw new Error('Kunde inte packa upp hälsoexporten.')
      read(data,last)
    }
    entry.start()
  })
  if(zip)zip.register(ExportInflate)
  for(let offset=0;offset<file.size&&!done;offset+=chunkSize){
    const end=Math.min(offset+chunkSize,file.size)
    const chunk=new Uint8Array(await file.slice(offset,end).arrayBuffer())
    if(zip)zip.push(chunk,end===file.size)
    else read(chunk,end===file.size)
    const next=Math.floor(100*end/file.size)
    if(percent!==next)progress(percent=next)
  }
  if(!done)throw new Error('Kunde inte läsa hela exporten. Prova XML-filen i zip-arkivet.')
  return reader.finish()
}
