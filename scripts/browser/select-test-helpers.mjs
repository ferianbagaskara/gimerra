export async function measureFramedSelectors(scope) {
  return await scope.locator('.gimerra-framed-select:visible').evaluateAll(wrappers=>wrappers.map(wrapper=>{
    const select=wrapper.querySelector('select'),arrow=wrapper.querySelector('svg'), style=getComputedStyle(select);
    const r=select.getBoundingClientRect(),a=arrow.getBoundingClientRect(),ctx=document.createElement('canvas').getContext('2d');
    ctx.font=`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const text=select.selectedOptions[0]?.textContent?.trim()??'';
    const available=select.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
    return {label:select.id||select.getAttribute('aria-label'),appearance:style.appearance,text,width:ctx.measureText(text).width,available,arrow:a.right<=r.right-1&&a.left>=r.right-parseFloat(style.paddingRight),center:Math.abs((a.y+a.height/2)-(r.y+r.height/2))<2,pointer:getComputedStyle(arrow).pointerEvents,visible:arrow.getAttribute('aria-hidden')};
  }));
}

export function framedSelectIsReadable(m) {
  return m.appearance==='none' && m.arrow && m.center && m.pointer==='none' && m.visible==='true' && m.width<=m.available+1;
}
