import test from 'node:test'
import assert from 'node:assert/strict'
import { studio, raceFromHeat } from '../src/legends-arena/race.js'
import { trialHeat } from '../src/legends-arena/trial.js'
import { guideX } from '../src/legends-arena/guide-position.js'
import { skeleton } from '../src/legends-arena/skeleton.js'
import { laneTrack, poolX, referenceDistance } from '../src/legends-arena/telemetry.js'

const near=(x,expected)=>assert.ok(Math.abs(x-expected)<1e-6,x+' vs '+expected)
const world=(pose,point)=>point.clone().multiplyScalar(pose.scale).applyQuaternion(pose.trunk).add(pose.center).x

function example(stroke,pool,avatar){
  const event={stroke,distance:2*pool,relay:false}
  const times=[1705,1857].map(t=>t*pool/25)
  const score={times,reactions:[72],total:times[0]+times[1]}
  const race=raceFromHeat(trialHeat(event,pool,avatar,score,score))
  const ghost=race.swimmers.find(p=>p.ghost)
  return {race,ghost,line:{id:'PB',track:laneTrack(ghost)}}
}

test('the 3D PB marker uses the actual head in both directions and the fingertips at the wall',()=>{
  for(const pool of [25,50])for(const stroke of ['breaststroke','butterfly','freestyle','backstroke']){
    for(const avatar of studio.swimmers){
      const {race,line,ghost}=example(stroke,pool,avatar)
      near(guideX(line,race,ghost.reaction),0)
      for(const t of [2,8,ghost.split+1.6,ghost.split+11.01]){
        const pose=skeleton(ghost,t)
        const head=world(pose,pose.head)
        const copy=structuredClone(pose)
        near(guideX(line,race,t,pose),head)
        assert.deepEqual(structuredClone(pose),copy)
        // The same reference is available in a final without a visible ghost.
        near(guideX(line,race,t),head)
      }
      for(const mark of [ghost.split,ghost.finish]){
        const before=mark-.1,pose=skeleton(ghost,before)
        const wall=mark===ghost.split?pool:0
        if(pose.m.touch){
          const hands=pose.limbs.map(({arm})=>world(pose,arm.tip))
          near(guideX(line,race,before,pose),wall?Math.max(...hands):Math.min(...hands))
        }else{
          let last=0
          for(let i=115;i>0;i--){
            const x=guideX(line,race,mark-i/100)
            assert.ok(x>=last && x<pool)
            last=x
          }
        }
        near(guideX(line,race,mark),wall)
        near(guideX(line,race,mark+.1),wall)
      }
      near(guideX(line,race,ghost.finish+1),0)
    }
  }
})

test('synced replays use the offset once and other record lines keep their recorded pace',()=>{
  const {race,line,ghost}=example('breaststroke',25,studio.swimmers[0])
  const shifted={...line,offset:.55}
  const pose=skeleton(ghost,28.06)
  near(guideX(shifted,race,27.51,pose),world(pose,pose.head))
  near(guideX(shifted,race,ghost.split-.55),25)
  near(guideX(shifted,race,27.51),world(pose,pose.head))
  for(const record of [{id:'PB',total:3540},{id:'VR',total:2690},{...line,id:'KR'}]){
    near(guideX(record,race,28.06,pose),poolX(referenceDistance(record,28.06,50),25))
  }
})
