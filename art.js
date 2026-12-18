function paint(canvas,k=0,title='',author=''){
let c=canvas.getContext('2d'),w=canvas.width,h=canvas.height,s=42+k,r=()=> (s=s*16807%2147483647)/2147483647
function rect(x,y,a,b,f){c.fillStyle=f;c.fillRect(x,y,a,b)}
function ball(x,y,a,f){c.fillStyle=f;c.beginPath();c.arc(x,y,a,0,Math.PI*2);c.fill()}
function poly(p,f){c.fillStyle=f;c.beginPath();for(let [x,y] of p)c.lineTo(x,y);c.closePath();c.fill()}
function grad(...colors){let g=c.createLinearGradient(0,0,0,h);colors.forEach((a,i)=>g.addColorStop(i/(colors.length-1),a));rect(0,0,w,h,g)}
function stars(n){while(n--){let x=r()*w,y=r()*h,a=r()**5*2+.6;ball(x,y,a,'#fff0ccbb');if(r()<.055){rect(x-7,y,15,1,'#fff0cc');rect(x,y-7,1,15,'#fff0cc')}}}
function pine(x,y,a,f){rect(x-a*.016,y-a,a*.032,a,f);for(let j=1;j<18;j++)for(let d of [-1,1]){let v=a*j/20,t=y-a+v;poly([[x,t-v*.36],[x+d*v*(.15+r()*.14),t+v*.13],[x,t]],f)}}
function mountains(y,a,f){let p=[[0,h]],z=0;for(let x=0;x<=w;x+=2){z=z*.94+(r()-.5)*8;p.push([x,y+z+a*(Math.sin(x*.011+s%2)*.12+Math.sin(x*.017)*.1+Math.cos((x-w*.73)*.009)+.04*Math.sin(x*.056))])}poly([...p,[w,h]],f)}
if(!k){
grad('#101930','#354778','#ab8290','#efb078','#23395c');stars(680)
let x=1610,y=147,g=c.createRadialGradient(x,y,40,x,y,260);g.addColorStop(0,'#ffc58855');g.addColorStop(1,'#ffc58800');rect(0,0,w,h,g)
c.fillStyle='#ffe4ac';c.shadowColor='#ffbf75';c.shadowBlur=25;c.beginPath();c.arc(x,y,66,-1.65,.55,true);c.bezierCurveTo(x-2,y+44,x-36,y-29,x-5,y-66);c.fill();c.shadowBlur=0
for(let j=0;j<42;j++){let u=r()*w,v=245+r()*130;poly([[u,v],[u+170*r(),v-5],[u+350*r(),v]],'#ffca9a26')}
mountains(349,76,'#55527a');mountains(383,60,'#373f65');mountains(425,43,'#212f50')
for(let j=0;j<157;j++){let f=j/157; c.drawImage(canvas,0,461-j*.65,w,1,r()*14-7,463+j,w,1);rect(0,463+j,w,1,'#3246756b');for(let i=0;i<4;i++)rect(x+(r()-.6)*(50+f*280),463+j,4+r()*60,1.5,r()<.42?'#ffbe8099':'#f4bc8622');rect(r()*w,463+j,r()*200,1,'#ffffff25')}
for(let d of [-1,1])for(let l=0;l<3;l++){let f=['#1d2945','#111e35','#091427'][l];for(let i=0;i<780;i+=3){let u=x+d*(i+130+160*l),v=506+57*l-i*i*.00063;rect(u,v,4,h,f);pine(u,v+6,(12+i*.21)*(.18+r())*(1+l*.38),f)}}
}else{
let ink='#ffe6af'
if(k===1){grad('#132548','#314d72','#ec9b69');stars(200);c.strokeStyle='#f8c88d';for(let j=0;j<6;j++){c.beginPath();c.arc(300,550,145+j*22,0,7);c.stroke()}for(let j=0;j<120;j++){c.save();c.translate(300,550);c.rotate(j*Math.PI/60);rect(-1,205,2,j%5?12:35,ink);c.restore()}ball(300,550,133,'#edb975');mountains(645,76,'#9b5751');mountains(705,64,'#422e44');mountains(756,50,'#121d38')}
else if(k===2){grad('#b4cfc9','#6eabb9','#123b51');ink='#102f40';ball(305,475,153,'#f5e2bc');for(let j=0;j<10;j++){let p=[[0,900]];for(let x=0;x<=600;x++)p.push([x,568+j*34+29*Math.sin(j+x*.016)+r()*7]);poly([...p,[600,900]],j%2?'#103246':'#286279')}c.fillStyle='#102b3f';c.fill(new Path2D('M210 618 Q300 498 240 448 Q118 446 65 326 Q163 374 292 398 Q368 316 537 313 Q460 432 353 451 Q329 522 380 606Z'))}
else if(k===3){grad('#123634','#184638','#0a2723');for(let j=0;j<160;j++){let x=r()*600,y=r()*900;if(x>100&&x<500&&y<400)continue;c.save();c.translate(x,y);c.rotate(r()*6.28);c.fillStyle=['#567756','#889357','#275749'][j%3];c.beginPath();c.ellipse(0,0,11,40,0,0,7);c.fill();if(j%4===0){for(let t=0;t<5;t++){c.rotate(1.257);ball(0,17,14,'#d98c74')}ball(0,0,9,ink)}c.restore()}c.strokeStyle=ink;c.lineWidth=12;c.beginPath();c.arc(300,470,53,0,7);c.stroke();rect(294,523,12,162,ink);rect(300,650,46,14,ink);rect(300,617,30,14,ink)}
else{grad('#68222b','#c24b31','#f5a450');stars(180);ball(300,530,206,'#ffbd72');for(let j=0;j<14;j++)rect(60,430+j*22,500,j*.7,'#b33b2c');mountains(674,55,'#953331');mountains(733,46,'#471e30');mountains(790,31,'#211830');for(let x of [60,320,540])poly([[275,495],[x,820],[315,487]],'#201827');ball(291,469,60,'#201827');rect(186,465,211,23,'#201827');ball(291,469,12,ink)}
c.lineWidth=2;c.strokeStyle=ink;c.strokeRect(26,24,548,852);c.textAlign='center';c.fillStyle=ink;c.font='500 26px Georgia';c.letterSpacing='5px';c.fillText(author.toUpperCase(),300,99,480);c.letterSpacing='1px';c.font='bold 65px Georgia';let words=title.toUpperCase().split(' '),lines=[''];for(let word of words){if((lines.at(-1)+word).length>12&&lines.at(-1))lines.push('');lines[lines.length-1]+=word+' '}lines.slice(0,3).forEach((l,j)=>c.fillText(l.trim(),300,203+73*j,500))
let b=c.createLinearGradient(0,0,32,0);b.addColorStop(0,'#0006');b.addColorStop(.38,'#fff2');b.addColorStop(.7,'#0004');b.addColorStop(1,'#0000');rect(0,0,32,h,b)}
let a=c.getImageData(0,0,w,h);for(let j=0;j<a.data.length;j+=4){let v=(r()-.5)*(k?24:10);for(let i=0;i<3;i++)a.data[j+i]+=v}c.putImageData(a,0,0)}
paint(document.querySelector('#sky'))
