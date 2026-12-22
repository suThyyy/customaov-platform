const clamp=(x:number)=>Math.min(1,Math.max(0,x))
const tau=Math.PI*2
const gold='#ffda87'

export function animateArena(root:HTMLElement,duration:number,story:number,finish:()=>void,cue?:(a:number,b:number,d:number)=>void){
  const canvas=root.querySelector('canvas')!
  const ctx=canvas.getContext('2d')!
  if(!ctx){finish();return}
  const all=(s:string)=>Array.from(root.querySelectorAll<HTMLElement>(s))
  const targets=all('[data-target]')
  const sources=targets.map(el=>root.querySelector<HTMLElement>('[data-source="'+el.dataset.target+'"]')!)
  const intro=all('.assembly > :not(ol)')
  const titles=all('.versus h3,.emblem')
  const outro=all('.lineup > :not(.versus)')
  const touched=[...sources,...targets,...intro,...titles,...outro]
  let w=0,h=0
  function measure(){
    for(const el of touched)el.style.transform=''
    const box=canvas.getBoundingClientRect()
    w=box.width;h=box.height
    const d=Math.min(devicePixelRatio,1.5)
    canvas.width=w*d;canvas.height=h*d
    ctx.setTransform(d,0,0,d,w*d/2,h*d/2)
    return [...sources,...targets].map(el=>{
      const r=el.getBoundingClientRect()
      return [r.left+r.width/2-box.left-w/2,r.top+r.height/2-box.top-h/2]
    })
  }
  let coords=measure()
  const observer=new ResizeObserver(()=>{coords=measure()})
  observer.observe(canvas)
  const cues=[[0,330,880,350],[440,90,470,1160],[1600,220,900,840],[2440,1700,90,260],[2570,145,35,500],
    ...Array.from({length:5},(_,i)=>[3400+i*220,270+i*50,100,230]),[4340,160,640,740]]
  const start=performance.now()
  let frame=0
  function ring(radius:number,color:string,n=64,angle=0){
    ctx.strokeStyle=color
    ctx.beginPath()
    for(let i=0;i<=n;i++){
      const a=angle+tau*i/n
      ctx.lineTo(radius*Math.cos(a),radius*Math.sin(a))
    }
    ctx.stroke()
  }
  function draw(now:number){
    const t=(now-start)*story/duration
    if(t>=story){finish();return}
    while(cues.length && cues[0][0]<=t){
      const [,a,b,ms]=cues.shift()!
      cue?.(a,b,ms*duration/story/1000)
    }
    const phase=(from:number,length:number)=>clamp((t-from)/length)
    const pull=phase(440,1160), squeeze=phase(1600,840),hit=phase(2440,460),vs=phase(4340,860)
    root.style.setProperty('--light',String(phase(2440,2100)))
    ctx.clearRect(-w/2,-h/2,w,h)
    ctx.shadowColor=gold;ctx.shadowBlur=9
    ctx.globalAlpha=pull*(1-hit)
    const r=Math.min(w*.31,h*.225)*(1-.93*Math.sin(squeeze*Math.PI/2))
    if(t<2900){
      ring(r,gold);ring(r*.8,gold,6,t/440);ring(r*.96,gold,4,-t/510)
      ring(r*1.07,'#fff6cc',10,t/360)
      const glow=ctx.createRadialGradient(0,0,0,0,0,100)
      glow.addColorStop(0,'#fff');glow.addColorStop(.2,'#ffc65399');glow.addColorStop(1,'#ffac0000')
      ctx.fillStyle=glow;ctx.fillRect(-100,-100,200,200)
    }
    intro.forEach(el=>el.style.opacity=String(1-phase(0,440)))
    sources.forEach((el,i)=>{
      const [x,y]=coords[i], [tx,ty]=coords[i+10]
      const a=i*tau/10+squeeze*4.5
      const row=i%5, side=i<5?-1:1
      const land=3400+220*row
      const fly=phase(2900+row*135,land-2900-row*135)
      const px=(1-pull)*x+pull*r*Math.cos(a)+Math.sin(pull*Math.PI)*y*.38
      const py=(1-pull)*y+pull*r*Math.sin(a)-Math.sin(pull*Math.PI)*x*.2
      el.style.transform='translate('+(px-x)+'px,'+(py-y)+'px) scale('+(1-pull)+')'
      el.style.opacity=String(1-phase(1110,420))
      el.style.setProperty('--sweep',(phase(0,440)*200-100)+'%')
      const dest=targets[i],pop=phase(land-140,310)
      const color=side===1?'#ff7286':'#57c9ff'
      dest.style.opacity=String(clamp(pop*2))
      dest.style.setProperty('--sweep',(pop*200-100)+'%')
      dest.style.transform='scale('+(pop+.34*Math.sin(pop*Math.PI))+')'
      dest.style.boxShadow='0 0 '+Math.sin(pop*Math.PI)*32+'px '+color
      if(t>440 && t<land){
        ctx.shadowColor=ctx.fillStyle=t<2900?gold:color
        for(let k=0;k<12;k++){
          const f=clamp(fly-k*.019)
          ctx.globalAlpha=(1-k/12)*pull
          const dx=t<2900?px+k*Math.sin(a)*3:tx*f
          const dy=t<2900?py-k*Math.cos(a)*3:ty*f+Math.sin(f*Math.PI)*(row-2)*38
          ctx.beginPath();ctx.arc(dx,dy,6-k*.43,0,tau);ctx.fill()
        }
      }
    })
    ctx.shadowColor=gold
    if(hit>0 && hit<1){
      ctx.save();ctx.rotate(-.43);ctx.globalAlpha=Math.sin(hit*Math.PI)
      ctx.fillStyle='#fffbe0';ctx.fillRect(-w*(1-hit),-5,w,10)
      ctx.restore()
      root.style.transform='translateX('+Math.sin(hit*24)*(1-hit)*4+'px)'
    }else root.style.transform=''
    if(hit>0 && t<3900){
      const burst=phase(2440,1460)
      ctx.globalAlpha=1-burst
      ring(burst*w*.42,gold)
      for(let i=0;i<(w<600?32:90);i++){
        const x=Math.cos(i*21)
        ctx.fillStyle=i%3?x<0?'#57c9ff':'#ff7286':gold
        ctx.fillRect(x*w*burst*(.1+i%7*.08),Math.sin(i*21)*burst*h*.52,5,2)
      }
    }
    titles.forEach(el=>{
      el.style.opacity=String(clamp(vs*3))
      el.style.transform='scale('+(vs+.56*Math.sin(vs*Math.PI))+')'
    })
    if(vs>0 && vs<1){ctx.globalAlpha=1-vs;ring(vs*260,gold)}
    outro.forEach(el=>el.style.opacity=String(phase(5200,500)))
    frame=requestAnimationFrame(draw)
  }
  frame=requestAnimationFrame(draw)
  return ()=>{
    cancelAnimationFrame(frame)
    observer.disconnect()
    for(const el of touched)el.removeAttribute('style')
    root.style.transform=''
    root.style.removeProperty('--light')
  }
}
