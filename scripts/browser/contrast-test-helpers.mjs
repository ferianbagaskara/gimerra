/** Sample actual production-rendered text/background colors during state
 * changes with either motion preference. Composite transparent backgrounds through their
 * ancestors, normalize modern CSS colors to sRGB with Canvas, and measure
 * WCAG relative luminance at each animation frame (not just settled colors). */
export async function sampleSelectionContrast(target, groupSelector = null) {
  return target.evaluate(async (element, groupSelector) => {
    const buttons = groupSelector ? [...element.closest(groupSelector).querySelectorAll('button')] : [element];
    const canvas=document.createElement('canvas');canvas.width=1;canvas.height=1;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const rgb=colors=>{ctx.clearRect(0,0,1,1);for(const color of colors){ctx.fillStyle=color;ctx.fillRect(0,0,1,1);}return [...ctx.getImageData(0,0,1,1).data].slice(0,3);};
    const lum=rgb=>rgb.map(v=>v/255).map(v=>v<=0.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
    const ratio=(a,b)=>{const [low,high]=[lum(a),lum(b)].sort((a,b)=>a-b);return (high+.05)/(low+.05);};
    const background=node=>{const colors=[];for(let e=node;e;e=e.parentElement)colors.unshift(getComputedStyle(e).backgroundColor);return ['rgb(255,255,255)',...colors];};
    const samples=[];const sample=t=>{for(const el of buttons){if(!el.isConnected||el.matches(':disabled'))continue;const style=getComputedStyle(el),colors=background(el);samples.push({label:el.textContent.trim(),ms:Math.round(t),ratio:ratio(rgb(colors),rgb([...colors,style.color])),transition:style.transitionDuration});}};
    sample(-1);element.click();const start=performance.now();
    await new Promise(resolve=>{const frame=()=>{const t=performance.now()-start;sample(t);if(t<250)requestAnimationFrame(frame);else resolve();};requestAnimationFrame(frame);});
    return samples;
  },groupSelector);
}
