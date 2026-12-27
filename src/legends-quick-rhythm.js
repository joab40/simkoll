import { rhythmScore,rhythmDuration } from '../shared/legends-rhythm.js'

export function finishTip({stroke,both},{offsets:[pull,reach],hits}){
  if(hits===2)return both?'Fint! Båda händerna träffade plattan samtidigt med farten kvar.':
    stroke==='backstroke'?'Fint! Du höll ryggläget och kickade hela vägen in.':'Bra tryck hela vägen! Du nådde plattan utan att stanna upp.'
  if(Math.abs(pull)>Math.abs(reach))return pull<0?'Sista taget kom tidigt. Håll rytmen lite längre så slipper du glida in.':
    'Sista taget blev för kort. Börja tidigare så du hinner dra klart.'
  if(reach<0)return 'Du sträckte ut för tidigt. Behåll trycket lite längre innan du når fram.'
  return both?'Händerna kom fram sent. Sträck fram båda samtidigt lite tidigare.':
    'Handen kom fram sent. Sträck ut lite tidigare och fortsätt kicka.'
}

export function breakoutTip({breast},{offsets,hits}){
  if(hits===4)return breast?'Fin övergång! Bensparken leder rakt in i första armtaget.':
    'Fin rytm! Du tog med dig farten från sista kicken in i simningen.'
  const worst=offsets.reduce((best,n,i)=>Math.abs(n)>Math.abs(offsets[best])?i:best,0)
  const early=offsets[worst]<0
  if(worst===3)return early?'Du gick upp tidigt. Låt benen driva dig lite längre.':
    'Du gled för länge. Börja första armtaget tidigare.'
  if(!breast&&worst>0)return 'Kick '+(worst+1)+' kom lite '+(early?'tidigt':'sent')+'. Håll samma takt genom alla tre.'
  const action=['första kicken','svaldraget','bröstbensparken'][worst]
  return early?'Vänta lite med '+action+'.':'Börja '+action+' lite tidigare.'
}

// The replay reveals only the taps already made at this point on the clock.
// A missed beat ends the exercise without submitting an incomplete round.
export function quickRhythm({rules,change,draw,finish}){
  const moves=[]
  let duration=rules.duration
  let stage,start,shown,result
  function enter(next){
    stage=next
    change(stage,result)
  }
  function frame(now){
    const replay=stage==='replay'
    if(!replay&&stage!=='play'&&stage!=='surface')return false
    const elapsed=Math.max(0,now-start)
    shown=Math.min(duration,Math.floor(elapsed/(replay?1.65:1)))
    if(stage==='play'&&shown>rules.targets[moves.length]+rules.window){
      enter('miss')
      return false
    }
    draw(shown,replay?moves.filter(ms=>ms<=shown):moves,replay,duration)
    if(shown<duration)return true
    enter('done')
    if(!replay)finish(moves)
    return false
  }
  return {
    begin(now){start=now;enter('play');frame(now)},
    press(now){
      if(stage!=='play')return
      const target=rules.targets[moves.length]
      if(now-start>target+rules.window){enter('miss');return}
      // Use the last displayed marker. Non-overlapping windows also reject double taps.
      if(shown<target-rules.window)return
      moves.push(shown)
      if(moves.length===rules.targets.length){
        result=rhythmScore(rules,moves)
        duration=rhythmDuration(rules,result.score)
        enter('surface')
      }
    },
    frame,
    pause(){
      if(stage==='replay')frame(start+duration*2)
      else if(stage==='play'||stage==='surface')enter('pause')
    },
    replay(now){if(stage==='done'){start=now;enter('replay');frame(now)}},
  }
}
