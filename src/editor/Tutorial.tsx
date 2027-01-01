import { useEffect, useRef } from 'react'
import { driver, type DriveStep, type Driver } from 'driver.js'
import 'driver.js/dist/driver.css'
import type { Shape } from '../contracts'

function steps():DriveStep[] {
  const compact=window.matchMedia('(max-width:700px)').matches
  const items=[
    [compact?'.palette':'[aria-label="Polar grid"]','Find your bearings',compact?'The center dot is your starting point. The toolbar holds your drawing tools.':'Turn on Polar grid to see the rings and spokes. They help you judge distance and angle.'],
    ['.palette [aria-label="Circle"]','Choose Circle','Click Circle to draw the outer boundary. The first shape always starts at the center.'],
    ['.stage','Draw the outer circle','Drag right from the center dot and release about halfway to the edge of the canvas.'],
    ['.palette [aria-label="Polygon"]','Choose Polygon','Click Polygon. Its six corners will form a hexagon inside your circle.'],
    ['.stage','Connect the two shapes','Drag from the center to the rightmost point on the circle. Snap to that point to link the two sizes.'],
    [compact?'.palette':'.right','Make it yours',compact?'Drawing tools stay active for repeated shapes. After the tour, press Esc to return to Select.':'The hexagon is selected. Try changing its name or number of sides in Properties. Your changes save automatically.'],
    ['button[title="Export"]','Save a copy','Choose Finish, then Export. Use SVG to keep editing later via Library, or PNG for a transparent image.']
  ]
  return items.map(([element,title,description],i)=>({
    element,
    disableActiveInteraction:i===6,
    popover:{
      title,description,progressText:`Step ${i+2} of 8`,
      showButtons:i>=1 && i<=4 ? ['close'] : ['next','close'],
      ...(element==='.stage'?{popoverClass:'circle-tour draw-tip'}:{})
    }
  }))
}

export function Tutorial({tool,grid,nodes,finish}:{tool:string,grid:boolean,nodes:Shape[],finish:()=>void}) {
  const tour=useRef<Driver|undefined>(undefined)
  const done=useRef(finish)
  done.current=finish
  useEffect(()=>{
    const guide=driver({
      steps:steps(),animate:false,overlayOpacity:.56,overlayClickBehavior:'none',
      showProgress:true,popoverClass:'circle-tour',stagePadding:5,doneBtnText:'Finish',
      nextBtnText:'Next',closeBtnLabel:'End tutorial',onDestroyed:()=>{if (tour.current) done.current()}
    })
    tour.current=guide
    guide.drive()
    return ()=>{tour.current=undefined;guide.destroy()}
  },[])
  useEffect(()=>{
    const guide=tour.current
    if (!guide) return
    const index=guide.getActiveIndex()
    if ((index===0 && grid) || (index===1 && tool==='Circle') ||
        (index===2 && nodes.length>0) || (index===3 && tool==='Polygon') ||
        (index===4 && nodes.some(n=>n.type==='circle' && n.polygon))) guide.moveNext()
  },[tool,grid,nodes])
  return null
}
