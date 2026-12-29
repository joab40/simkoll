import { createVisibleRefresh } from './visible-refresh.js'

// One snapshot per mounted profile. A swipe can join a pending idle read.
// Polling is owned by the selected slide, so this never polls in the background.
export function cardReader(read,{target=window,page=document,connection=navigator.connection,now=Date.now}={}){
  let controller,request,disposed=false
  function reset(change){
    controller?.abort()
    request?.dispose()
    controller=new AbortController()
    const {signal}=controller
    // A confirmed change must bypass both a fresh snapshot and any older
    // in-flight read. Subsequent swipes and polls share the new snapshot.
    request=createVisibleRefresh(()=>{
      const saved=change
      change=null
      return read(signal,saved)
    },{visible:()=>!!change||!page.hidden,now,freshFor:30000,minInterval:0})
  }
  reset()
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
    refresh:()=>request.refresh(),
    afterAction(card){
      if(disposed)return Promise.resolve()
      reset({card})
      return request.refresh()
    },
    afterSession(addedSessionId){
      if(disposed)return Promise.resolve()
      reset({addedSessionId})
      return request.refresh()
    },
    dispose(){
      disposed=true
      controller.abort()
      page.removeEventListener('visibilitychange',schedule)
      cancel?.()
      request.dispose()
    },
  }
}
