import { readAppleFile } from './apple-health-file.js'

self.onmessage=async({data})=>{
  try{
    const sessions=await readAppleFile(data,percent=>self.postMessage({percent}))
    self.postMessage({sessions})
  }catch(error){
    // Never echo a file name or an unexpected parser message.
    self.postMessage({error:error.constructor===Error&&!error.code?error.message:'Kunde inte läsa filen. Välj en ny export från Hälsa.'})
  }
}
