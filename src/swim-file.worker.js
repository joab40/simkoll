import { readPoolFile } from '../shared/swim-file.js'

self.onmessage = async ({data}) => {
  try {
    self.postMessage({workout:await readPoolFile(data)})
  } catch (error) {
    self.postMessage({error:error instanceof TypeError ? 'Oväntat FIT-format. Välj ett annat simpass.' : error.message})
  }
}
