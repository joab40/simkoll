import { createVisibleRefresh } from './visible-refresh.js'

// One snapshot per mounted profile. A swipe can join a pending idle read.
// Polling is owned by the selected slide, so this never polls in the background.
export function cardReader(read,{target=window,page=document,connection=navigator.connection,now=Date.now}={}){
  const request=createVisibleRefresh(read,{visible:()=>!page.hidden,now,freshFor:30000,minInterval:0})
  const constrained=connection?.saveData||['2g','slow-2g'].includes(connection?.effectiveType)
  let cancel
  function schedule(){
    if(page.hidden||constrained||cancel)return
    const prepare=()=>void request.refresh().catch(()=>{})
    if(target.requestIdleCallback){
      const id=target.requestIdleCallback(prepare,{timeout:500})
      cancel=()=>target.cancelIdleCallback(id)
    }else{
      const id=target.setTimeout(prepare,120)
      cancel=()=>target.clearTimeout(id)
    }
  }
  if(page.hidden)page.addEventListener('visibilitychange',schedule)
  else schedule()
  return {
    refresh:request.refresh,
    dispose(){
      page.removeEventListener('visibilitychange',schedule)
      cancel?.()
      request.dispose()
    },
  }
}
