// Small vector pictograms, country flags and circuit outlines.
const ICONS={
 garage:'M3 20V8l9-5 9 5v12H3Zm4 0v-9h10v9M7 14h10M7 17h10',
 flag:'M4 22V4c6-5 10 5 16 0v11c-6 5-10-5-16 0M4 9c6-5 10 5 16 0M9 3.5v11M15 5.5v11',
 chart:'M3 3v17h18M6 15l4-6 4 3 6-8M16 4h4v4',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3.1 3.1 0 1 1 4.6 2.7c-1 .6-1.6 1.1-1.6 2.5M12 17h.01',
 full:'M9 4H4v5M15 4h5v5M20 15v5h-5M4 15v5h5',
 mute:'M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5',
 sound:'M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6M18 5q7 7 0 14',
 orbit:'M7 7c-3 .8-5 2.5-5 5s4.5 5 10 5 10-2.2 10-5-4.5-5-10-5M9 14l3 3-3 3M10 5l-3 2 3 2',
 reset:'M4 4v6h6M4 10a8.5 8.5 0 1 1 .8 6',
 engine:'M2 10v7m0-3h3M8 4h8m-4 0v3M5 9h3l2-2h5l2 3h2v8h-2l-2 2H9l-2-3H5zM19 14h2m1-4v8',
 wing:'M2 5h20l-3 5H5zm3 5v7m14-7v7m-17 2h20M8 13h8',
 tire:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM5 10h14M12 19v-5M7 10l3 4h4l3-4M9 14l-3 2m9-2 3 2',
 therm:'M14 13.5V5a3 3 0 0 0-6 0v8.5a5 5 0 1 0 6 0ZM11 9v9m6-13h3m-3 4h2m-2 4h3',
 wallet:'M3 7V5l14-2v4M3 7h18v13H3zM21 11h-6v5h6M17 13.5h.1',
 down:'M6 9l6 6 6-6',up:'M6 15l6-6 6 6',arrow:'M4 12h16m-6-6 6 6-6 6',next:'M9 6l6 6-6 6',back:'M20 12H4m6-6-6 6 6 6',
 check:'M4 12l5 5L20 6',close:'M5 5l14 14M5 19 19 5',
 power:'M4 18a10 10 0 1 1 16 0H4ZM12 14l5-6M6 11l1 1m5-7v2m7 4-1 1',
 mass:'M5 9h14l3 12H2zM15 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
 heat:'M12 2c2 7-5 8-5 12-1-1-2-2-2-4-5 10 8 16 14 8 3-5-1-11-7-16ZM9 19q-1-3 3-6 4 3 2 6',
 flow:'M2 7h10a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-3-3M3 17h9a3 3 0 1 1-3 3',
 drop:'M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13zM8 15q0 3 3 3',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
 rain:'M6 15a4 4 0 1 1 0-8 6 6 0 0 1 11 1 3.5 3.5 0 1 1 1 7H6ZM8 18l-1 3m6-3-1 3m6-3-1 3',
 night:'M21 15A10 10 0 0 1 9 3a9.5 9.5 0 1 0 12 12ZM15 4h5m-2.5-2.5v5',
 snow:'M12 1v22M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M3 11l4-2-1-4m12 14-1-4 4-2M3 13l4 2-1 4M18 5l-1 4 4 2',
 road:'M8 3 3 21m13-18 5 18M12 3v3m0 4v3m0 4v4',
 clock:'M21 13a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 8v5l4 2M10 1h4',
 pause:'M8 5v14M16 5v14',play:'M5 3v18l15-9Z',bolt:'M14 2 4 14h7l-1 8 10-12h-7Z',
 sliders:'M3 6h8m4 0h6M3 12h2m4 0h12M3 18h12m4 0h2M11 4h4v4h-4zM5 10h4v4H5zM15 16h4v4h-4z'
};
function icon(k,size=20) {
 return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${ICONS[k]}"/></svg>`;
}
function flag(i) {
 return `<svg class="country" viewBox="0 0 30 20" aria-hidden="true">${[
  '<path fill="#fff" d="M0 0h30v20H0z"/><path fill="#ef2836" d="M8 0h22v20H8l5-2-5-2 5-2-5-2 5-2-5-2 5-2-5-2 5-2z"/>',
  '<path fill="#ee3547" d="M0 0h30v20H0z"/><path fill="#fff" d="M0 7h30v6H0z"/>',
  '<path fill="#fff" d="M0 0h30v20H0z"/><path fill="#e82838" d="M0 0h30v10H0z"/><path fill="white" d="M7 1.4a3.65 3.65 0 1 0 0 7.2A4 4 0 0 1 7 1.4Z"/><g fill="white">'+[0,1,2,3,4].map(j=>`<circle cx="${8+2*Math.sin(j*1.257)}" cy="${5-2*Math.cos(j*1.257)}" r=".6"/>`).join('')+'</g>',
  '<path fill="#1750a5" d="M0 0h30v20H0z"/><path stroke="#fff" stroke-width="5" d="M10 0v20M0 10h30"/><path stroke="#e93646" stroke-width="2.5" d="M10 0v20M0 10h30"/>'
 ][i]}</svg>`;
}
function powerIcon(i) {
 const pistons=(n,y)=>Array.from({length:n},(_,j)=>`<path d="M${9+30*j/n} ${y}h${26/n}v6h-${26/n}zM${11+30*j/n} ${y+6}v3"/>`).join('');
 const motor='<ellipse cx="19" cy="19" rx="10" ry="12"/><path d="M19 7h10c13 0 13 24 0 24H19M27 9q10 9 0 20M6 17h11v4H6zM18 14a4 6 0 1 1 0 10M31 12h5m-4 4h6m-6 4h6m-7 4h6"/>';
 return `<svg class="plantIcon" viewBox="0 0 48 38" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.6" aria-hidden="true">${[
 '<path d="M8 13h32v13l-6 5H16l-8-6zm-2 2H3v9h5m32-7h4v7h-4M14 30v3h20v-3M15 21h18m-14-4v9m5-9v9m5-9v9"/>'+pistons(3,5),
 '<path d="M4 12h12l3 4h10l3-4h12v16H32l-3-3H19l-3 3H4zM8 15v10m4-10v10m24-10v10m4-10v10M15 15V9h18v6M18 8V5h12v4M8 29v3h10m12 0h10v-3"/><circle cx="24" cy="20.5" r="6"/><circle cx="24" cy="20.5" r="2"/>',
 '<path d="M2 9l12-5 10 15L34 4l12 5-11 19H13zM4 12l11-5M33 7l11 5M9 12l6 11m-2-13 6 10m20-8-6 11m2-13-6 10M16 29v4h16v-4"/><circle cx="24" cy="25" r="6"/><circle cx="24" cy="25" r="2"/>',
 motor,
 '<g transform="translate(-2,-4) scale(.83)">'+motor+'</g><g transform="translate(11,10) scale(.82)">'+motor+'</g>',
 '<path d="M2 10l10-5 8 9 8-9 10 5-7 15H10zM4 13l10-5m13 0 10 5M12 26v5h14M10 13l5 8m12-8-5 9M39 15l-8 10h5l-2 9 10-12h-6z"/>'
 ][i]}</svg>`;
}
function driveIcon(i){
 return `<svg width="26" height="29" viewBox="0 0 28 32" fill="none" stroke="#858c99" stroke-width="2" aria-hidden="true"><path d="M5 7h18M5 25h18M14 7v18"/>${[0,1].map(j=>`<g transform="translate(0,${j*18})" stroke="none" fill="${i===j||i===2?'currentColor':'#626773'}"><rect x="1" y="1" width="6" height="12" rx="2"/><rect x="21" y="1" width="6" height="12" rx="2"/><circle cx="14" cy="7" r="3.4"/></g>`).join('')}</svg>`;
}
function trackMap(road,live=false) {
 const pp=road.points;
 const X=pp.map(p=>p.x), Z=pp.map(p=>p.z);
 const xmin=Math.min(...X),zmin=Math.min(...Z),width=Math.max(...X)-xmin,height=Math.max(...Z)-zmin;
 const path='M'+pp.filter((_,i)=>i%4===0).map(p=>p.x.toFixed(1)+' '+p.z.toFixed(1)).join('L')+'Z';
 if(!live)return `<svg class="route" viewBox="${xmin-42} ${zmin-42} ${width+84} ${height+84}" fill="none" aria-hidden="true"><path d="${path}" stroke="#090b10" stroke-width="37"/><path d="${path}" stroke="#f5f6f8" stroke-width="19"/><path class="tracer" pathLength="1" d="${path}" stroke-linecap="round" stroke="#ff584c" stroke-width="21"/><circle r="24" fill="#ff4038" stroke="#fff" stroke-width="6"/></svg>`;
 const start=road.at(0);
 const arrow='M0-51L39 37 0 21-39 37Z';
 return `<svg class="route" viewBox="${xmin-82} ${zmin-82} ${width+164} ${height+164}" fill="none" role="img" aria-label="Race map. Red arrow marks your direction. Colored dots are rivals.">
   <path d="${path}" stroke="#090c13" stroke-width="40" stroke-linejoin="round"/>
   <path d="${path}" stroke="#f4f8ff" stroke-width="20" stroke-linejoin="round"/>
   <g transform="translate(${start.x} ${start.z}) rotate(${mapHeading(start)})">
     <g class="mapFinish"><rect x="-64" y="-24" width="128" height="48" rx="6" fill="#0b111b" stroke="#fff" stroke-width="4"/>
       <path fill="#fff" d="M-60-20h20v20h-20zM-20-20h20v20h-20zM20-20h20v20H20zM-40 0h20v20h-20zM0 0h20v20H0zM40 0h20v20H40z"/>
     </g>
   </g>
   ${['#42baff','#ffb31d','#a786ff'].map((color,i)=>`<g id="dot${i+1}"><g class="mapRival">
      <path stroke="#111825" stroke-width="9" stroke-linecap="round"/>
      <circle r="23" fill="${color}" stroke="#080d17" stroke-width="11"/>
      <circle r="20" stroke="white" stroke-width="5"/>
   </g></g>`).reverse().join('')}
   <g id="dot0"><g class="mapPlayer" stroke-linejoin="round">
     <path d="${arrow}" stroke="#0a0f17" stroke-width="23"/>
     <path d="${arrow}" stroke="#fff" stroke-width="9" fill="#ff3026"/>
   </g></g>
 </svg>`;
}
function mapHeading(p) {
 return Math.atan2(p.dx,-p.dz)*180/Math.PI;
}
function updateLiveMarker(road,o,i) {
 const el=document.getElementById('dot'+i);
 if(!el)return;
 const out=Boolean(o.finished||o.retired);
 el.style.display=out?'none':'';
 if(out)return;
 const p=road.at(o.s),svg=el.ownerSVGElement;
 el.setAttribute('transform',`translate(${p.x.toFixed(2)} ${p.z.toFixed(2)}) rotate(${mapHeading(p).toFixed(2)})`);
 if(i===0){
   svg.playerDistance=o.s;
   return;
 }
 // A pack can fit in just two pixels at launch. Spread the dots beside
 // the arrow, keeping a leader to each car's true location on the route.
 const gap=(o.s-(svg.playerDistance??o.s))%road.length;
 const distance=gap>road.length*.5?gap-road.length:gap< -road.length*.5?gap+road.length:gap;
 const spread=Math.max(0,Math.min(1,(106-Math.abs(distance))/64));
 const x=i===3?0:(i===1?-1:1)*73*spread;
 const y=i===3?(distance<0?1:-1)*82*spread:0;
 const marker=el.firstElementChild;
 marker.setAttribute('transform',`translate(${x.toFixed(2)} ${y.toFixed(2)})`);
 marker.firstElementChild.setAttribute('d',spread?`M0 0L${-x} ${-y}`:'');
}
