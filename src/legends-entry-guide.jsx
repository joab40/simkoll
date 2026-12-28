import React from 'react'
import { degrees } from '../shared/legends-entry.js'
import './legends-entry-guide.css'

export function EntryGuide({guide,angle,target,arm,clean=true,hidden}){
  return <div ref={guide} hidden={hidden} className="sl-entry-guide" data-clean={clean}
    style={{'--angle':angle+'deg','--goal':target+'deg','--arm':arm+'deg'}} aria-hidden="true">
    <i/><i/><i/>{arm!=null&&<i className="sl-forearm"/>}
    <b>{degrees(angle)}</b>
  </div>
}
