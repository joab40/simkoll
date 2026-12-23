// One owner per canvas. Texture loads and resize notifications may arrive
// after a replay closes, or after a new scene has replaced it on this canvas.
export function mountViewport(canvas,create,onFailure){
  let scene,observer,time,view,width,height
  let closed=false
  function dispose(){
    if(closed)return
    closed=true
    observer?.disconnect()
    canvas.removeEventListener('webglcontextlost',fail)
    scene?.dispose()
    scene=null
  }
  function fail(){
    if(closed)return
    try{dispose()}finally{onFailure()}
  }
  function render(nextTime,nextView,elapsed=0){
    if(closed||!scene)return false
    time=nextTime
    view=nextView
    try{
      scene.render(time,view,elapsed)
      return !closed
    }catch{
      fail()
      return false
    }
  }
  function redraw(){
    if(time!==undefined)render(time,view)
  }
  try{
    scene=create(redraw)
    canvas.addEventListener('webglcontextlost',fail)
    width=canvas.clientWidth
    height=canvas.clientHeight
    observer=new ResizeObserver(()=>{
      if(closed||width===canvas.clientWidth&&height===canvas.clientHeight)return
      width=canvas.clientWidth
      height=canvas.clientHeight
      redraw()
    })
    observer.observe(canvas)
  }catch{fail()}
  return {render,dispose}
}
