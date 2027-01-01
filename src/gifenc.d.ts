declare module 'gifenc' {
  export function GIFEncoder(): {
    writeFrame(data:Uint8Array,width:number,height:number,options:{
      palette?:number[][],colorDepth:number,delay:number,repeat:number,transparent:boolean,transparentIndex:number,dispose:number
    }):void
    finish():void
    bytesView():Uint8Array<ArrayBuffer>
  }
}
