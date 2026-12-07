import React, { useEffect, useRef } from "react";
import "./StarBorder.css";

/** Canvas-rendered animated light trail that travels the rounded perimeter. */
export default function StarBorder({
  as: Component = "div",
  children,
  className = "",
  color = "#c4b5fd",
  trailColor = "#8b5cf6",
  duration = 4,
  thickness = 1,
  radius = 12,
  trailLength = 0.3,
  stars = 1,
  glow = 0.6,
  sparkle = false,
  direction = "clockwise",
  hover = "lap",
  clickPulse = true,
  ...props
}) {
  const rootRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!root || !canvas || !ctx) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0, height = 0, raf = 0, phase = 0, last = performance.now(), visible = true;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const measure = () => {
      width = root.clientWidth; height = root.clientHeight;
      canvas.width = Math.max(1, Math.ceil(width * dpr));
      canvas.height = Math.max(1, Math.ceil(height * dpr));
      canvas.style.width = width + "px"; canvas.style.height = height + "px";
      wake();
    };
    const perimeter = () => 2 * Math.max(0, width - 2 * radius) + 2 * Math.max(0, height - 2 * radius) + 2 * Math.PI * radius;
    const point = distance => {
      const r = Math.min(radius, width / 2, height / 2);
      const straightW = Math.max(0, width - 2 * r), straightH = Math.max(0, height - 2 * r);
      const arc = Math.PI * r / 2, total = 2 * straightW + 2 * straightH + 4 * arc;
      let d = ((distance % total) + total) % total;
      const sections = [
        [straightW, r, 0, 1, 0], [arc, width-r, r, 0, 0],
        [straightH, width, r, 0, 1], [arc, width-r, height-r, 0, 0],
        [straightW, width-r, height, -1, 0], [arc, r, height-r, 0, 0],
        [straightH, 0, height-r, 0, -1], [arc, r, r, 0, 0]
      ];
      for (let i=0;i<sections.length;i++) {
        const [len,x,y,dx,dy]=sections[i];
        if (d<=len) {
          if (i%2===0) return [x+dx*d,y+dy*d];
          const angles=[-Math.PI/2,0,Math.PI/2,Math.PI];
          const a=angles[Math.floor(i/2)]+d/r;
          const centers=[[width-r,r],[width-r,height-r],[r,height-r],[r,r]];
          return [centers[Math.floor(i/2)][0]+Math.cos(a)*r,centers[Math.floor(i/2)][1]+Math.sin(a)*r];
        }
        d-=len;
      }
      return [r,0];
    };
    const draw = now => {
      raf=0;
      if (!visible || width<2 || height<2) return;
      const dt=Math.min(.05,(now-last)/1000); last=now;
      const total=perimeter(), sign=direction==="counterclockwise"?-1:1;
      phase=(phase+ (reduce?0:sign*total/Math.max(.3,duration))*dt)%total;
      ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,width,height);
      ctx.globalCompositeOperation="lighter";
      const span=Math.max(14,total*Math.max(.02,Math.min(1,trailLength)));
      for(let n=0;n<Math.max(1,Math.min(6,stars));n++){
        const head=phase+n*total/stars;
        for(let i=0;i<42;i++){
          const t=i/42, p=point(head-sign*span*t), q=point(head-sign*span*(t+1/42));
          ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);
          ctx.strokeStyle=i<5?color:trailColor;ctx.globalAlpha=(1-t)*(i<5?.9:.5);
          ctx.lineWidth=thickness+glow*(1-t)*3;ctx.shadowColor=color;ctx.shadowBlur=glow*12*(1-t);
          ctx.stroke();
        }
        const [x,y]=point(head);ctx.globalAlpha=1;ctx.fillStyle=color;ctx.shadowBlur=glow*18;
        ctx.beginPath();ctx.arc(x,y,Math.max(1,thickness*1.3),0,Math.PI*2);ctx.fill();
        if(sparkle){ctx.beginPath();ctx.moveTo(x-5,y);ctx.lineTo(x+5,y);ctx.moveTo(x,y-5);ctx.lineTo(x,y+5);ctx.stroke();}
      }
      ctx.globalAlpha=1;ctx.shadowBlur=0;ctx.globalCompositeOperation="source-over";
      if(!reduce) raf=requestAnimationFrame(draw);
    };
    const wake=()=>{if(!raf&&!reduce&&visible)raf=requestAnimationFrame(draw);};
    const observer=new ResizeObserver(measure);observer.observe(root);
    const intersection=new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);if(visible)wake();else cancelAnimationFrame(raf);});
    intersection.observe(root);measure();
    return()=>{cancelAnimationFrame(raf);observer.disconnect();intersection.disconnect();};
  },[color,trailColor,duration,thickness,radius,trailLength,stars,glow,sparkle,direction]);

  return <Component ref={rootRef} className={`star-border ${className}`} {...props}>
    <canvas ref={canvasRef} className="star-border__light" aria-hidden="true" />
    {children}
  </Component>;
}
