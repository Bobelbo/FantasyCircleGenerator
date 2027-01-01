// Follow display callbacks and drop excess frames without accumulating drift.
// Time is always elapsed wall time, independent of presentation frequency.
export function frameGate(rate:number) {
  const step=1000/rate
  // Browser timestamps are rounded and can arrive slightly early. Keep
  // the deadline anchored to the original cadence, not the early callback.
  const slack=Math.min(1,step*.12)
  let next:number|undefined
  return (now:number)=>{
    if (next!==undefined && now+slack<next) return false
    next=next===undefined || now-next>step+slack ? now+step : next+step
    return true
  }
}
export function scheduleFrames(rate:number,draw:(now:number)=>void) {
  const due=frameGate(rate)
  let id=requestAnimationFrame(frame)
  function frame(now:number) {
    if (due(now)) draw(now)
    id=requestAnimationFrame(frame)
  }
  return ()=>cancelAnimationFrame(id)
}

// Prefer continuous compositor interpolation. On faster displays, choose
// a regular whole number of refreshes per update to avoid short/long pairs.
export function refreshStride(interval:number, limit:number) {
  return Math.max(1,Math.ceil(1000/(interval*limit)-.01))
}

export function followRotations(elements:HTMLElement[], limit:number, start:number) {
  const tracks=elements.map(el=>{
    const speed=Number(el.dataset.speed)
    const duration=360000/Math.abs(speed)
    const animation=el.animate([
      { transform:'rotate(0deg)' },
      { transform:'rotate('+Math.sign(speed)*360+'deg)' }
    ],{duration,iterations:Infinity,easing:'linear'})
    animation.startTime=start
    return {animation,el,speed}
  })
  // Use the median to ignore occasional dropped frames when detecting
  // a faster screen. Only change timing when the display cadence changes.
  const intervals:number[]=[]
  let previous=0, stride=1, counter=0, id=0
  function frame(now:number) {
    if (previous && now>previous) intervals.push(now-previous)
    previous=now
    if (intervals.length===15) {
      const next=refreshStride(intervals.sort((a,b)=>a-b)[7],limit)
      intervals.length=0
      if (next!==stride) {
        stride=next
        counter=0
        for (const {animation} of tracks) {
          if (stride===1) animation.startTime=start
          else animation.pause()
        }
      }
    }
    if (stride>1 && counter++%stride===0)
      for (const {animation} of tracks) animation.currentTime=now-start
    id=requestAnimationFrame(frame)
  }
  if (tracks.length) id=requestAnimationFrame(frame)
  return (seconds:number)=>{
    cancelAnimationFrame(id)
    for (const {animation,el,speed} of tracks) {
      el.style.transform='rotate('+seconds*speed+'deg)'
      animation.cancel()
    }
  }
}
