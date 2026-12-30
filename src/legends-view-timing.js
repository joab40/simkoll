import { createContext, useContext, useEffect } from 'react'

export const ViewTiming = createContext(null)
export function useViewReady(key, ready) {
  const timing = useContext(ViewTiming)
  useEffect(()=>{
    if (timing && ready) timing.ready(key)
  },[timing,key,ready])
  return timing
}
