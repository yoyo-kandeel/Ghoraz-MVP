/** A hardware/viewport profile, independent of the chosen input device. */
export function isMobileDevice() {
  return (navigator.maxTouchPoints>0 || matchMedia('(any-pointer: coarse)').matches)
    && Math.min(screen.width,screen.height)<=900;
}
export function gameViewport() {
  const v=window.visualViewport;
  return {width:Math.max(1,Math.round(v?.width??document.documentElement.clientWidth??innerWidth)),
    height:Math.max(1,Math.round(v?.height??document.documentElement.clientHeight??innerHeight))};
}
export function mobilePixelRatio(width:number,height:number,dpr:number,budget=600000) {
  return Math.min(dpr,1.5,Math.max(.8,Math.sqrt(budget/Math.max(1,width*height))));
}
export function watchViewport(resize:()=>void) {
  addEventListener('resize',resize);
  window.visualViewport?.addEventListener('resize',resize);
  window.visualViewport?.addEventListener('scroll',resize);
}
