export type PlayerAnchor = { side: 'left' | 'right'; vertical: number };
export type PlayerViewport = { width: number; height: number };
export type PlayerPoint = { x: number; y: number };
export const PLAYER_MARGIN = 12;
export const MINI_WIDTH = 96;
export const MINI_HEIGHT = 48;
export const DEFAULT_PLAYER_ANCHOR: PlayerAnchor = {side:'right',vertical:0.12};
const clamp = (n:number,min:number,max:number) => Math.max(min,Math.min(max,n));
export function playerBounds(viewport:PlayerViewport,size:PlayerViewport) {
  const left=Math.min(PLAYER_MARGIN,Math.max(0,viewport.width-size.width));
  const top=Math.min(PLAYER_MARGIN,Math.max(0,viewport.height-size.height));
  return {left,top,right:Math.max(left,viewport.width-size.width-PLAYER_MARGIN),bottom:Math.max(top,viewport.height-size.height-PLAYER_MARGIN)};
}
export function clampPlayer(point:PlayerPoint,viewport:PlayerViewport,size:PlayerViewport):PlayerPoint {
  const b=playerBounds(viewport,size);
  return {x:clamp(point.x,b.left,b.right),y:clamp(point.y,b.top,b.bottom)};
}
export function playerPoint(anchor:PlayerAnchor,viewport:PlayerViewport,size:PlayerViewport):PlayerPoint {
  const b=playerBounds(viewport,size);
  return {x:anchor.side==='left'?b.left:b.right,y:b.top+(b.bottom-b.top)*clamp(anchor.vertical,0,1)};
}
export function snapPlayer(point:PlayerPoint,viewport:PlayerViewport,size:PlayerViewport):PlayerAnchor {
  const p=clampPlayer(point,viewport,size), b=playerBounds(viewport,size);
  return {side:p.x<(b.left+b.right)/2?'left':'right',vertical:b.bottom===b.top?0:(p.y-b.top)/(b.bottom-b.top)};
}
export function audioCloseAction(mode:'playback'|'recording',hasTrack:boolean):'collapse'|'close' {
  return mode==='playback'&&hasTrack?'collapse':'close';
}
