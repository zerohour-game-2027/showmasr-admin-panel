/* ---------- 1.11.97 (panel): علامة مائية تلقائية على صور المنتجات ---------- */
var SM_WM_IMG=null, SM_WM_WHITE=null, SM_WM_P=null;
function smWmLoad(){
  if(SM_WM_P) return SM_WM_P;
  SM_WM_P=new Promise(function(res){
    try{
      var im=new Image();
      im.onload=function(){
        SM_WM_IMG=im;
        var c=document.createElement('canvas'); c.width=im.naturalWidth||512; c.height=im.naturalHeight||512;
        var x=c.getContext('2d'); x.drawImage(im,0,0,c.width,c.height);
        x.globalCompositeOperation='source-in'; x.fillStyle='#fff'; x.fillRect(0,0,c.width,c.height);
        SM_WM_WHITE=c; res(true);
      };
      im.onerror=function(){ res(false); };
      im.crossOrigin='anonymous'; im.src='https://lxurfcqzxcszkodlatls.supabase.co/storage/v1/object/public/site/v1/logo.png';
    }catch(e){ res(false); }
  });
  return SM_WM_P;
}
/* هندسة المرجع (٢٢ ديسمبر): علامة ٧.٤٪ من أصغر ضلع، مسافة ٢٤.٤٪، شبكة مدوّرة −٢٣°، شفافية ٢٥٪.
   اللون: أبيض فوق الأماكن الغامقة، واللوجو الأصلي فوق الأماكن الفاتحة — إلا لو المنتج متظبط غامق/فاتح. */
var SM_WM_MODE='auto';
function smWmDraw(ctx,W,H){
  if(!SM_WM_IMG) return;
  try{
    var mn=Math.min(W,H);
    var size=Math.max(28,Math.round(mn*0.074));
    var step=Math.max(60,Math.round(mn*0.244));
    var ang=-23*Math.PI/180;
    var ax=Math.cos(ang)*step, ay=-Math.sin(ang)*step;
    var bx=Math.sin(ang)*step, by=Math.cos(ang)*step;
    var lum=null;
    try{ lum=ctx.getImageData(0,0,W,H).data; }catch(e){ lum=null; }
    function lightAt(x,y){
      if(!lum) return 0.5;
      var i=((y*W)+x)*4; var r=lum[i],g=lum[i+1],b=lum[i+2];
      return (0.299*r+0.587*g+0.114*b)/255;
    }
    var mode=SM_WM_MODE||'auto';
    var n=Math.ceil((W+H)/step)+3;
    ctx.save();
    ctx.globalAlpha=0.25;
    for(var i=-n;i<=n;i++){
      for(var j=-n;j<=n;j++){
        var cx=W/2+i*ax+j*bx, cy=H/2+i*ay+j*by;
        if(cx<-step||cx>W+step||cy<-step||cy>H+step) continue;
        var col=mode;
        if(mode!=='dark'&&mode!=='light'){
          var l=lightAt(Math.min(W-1,Math.max(0,Math.round(cx))),Math.min(H-1,Math.max(0,Math.round(cy))));
          col=(l<0.5)?'light':'dark';
        }
        var mark=(col==='light'&&SM_WM_WHITE)?SM_WM_WHITE:SM_WM_IMG;
        ctx.save();
        ctx.translate(cx,cy);
        ctx.rotate(ang);
        ctx.drawImage(mark,-size/2,-size/2,size,size);
        ctx.restore();
      }
    }
    ctx.restore();
  }catch(e){}
}
/* بيرجّع {clean, marked}: نسخة نضيفة (مصغّرة) ونسخة عليها العلامة */
function smProcess(file,max,q,mode){
  max=max||1200; q=q||0.72;
  SM_WM_MODE=(mode==='dark'||mode==='light')?mode:'auto';
  return smWmLoad().then(function(){
    return new Promise(function(res,rej){
      var url=URL.createObjectURL(file), img=new Image();
      img.onload=function(){
        try{
          var w=img.naturalWidth, h=img.naturalHeight;
          if(w>max||h>max){ var k=Math.min(max/w,max/h); w=Math.round(w*k); h=Math.round(h*k); }
          function render(mark){
            return new Promise(function(r2){
              var c=document.createElement('canvas'); c.width=w; c.height=h;
              var x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,w,h); x.drawImage(img,0,0,w,h);
              if(mark) smWmDraw(x,w,h);
              c.toBlob(function(b){ r2(b); },'image/jpeg',q);
            });
          }
          Promise.all([render(false),render(true)]).then(function(bs){
            URL.revokeObjectURL(url);
            if(!bs[1]) { rej(new Error('blob')); return; }
            res({clean:bs[0],marked:bs[1],w:w,h:h});
          });
        }catch(e){ URL.revokeObjectURL(url); rej(e); }
      };
      img.onerror=function(){ URL.revokeObjectURL(url); rej(new Error('img')); };
      img.src=url;
    });
  });
}

/* نفس الرسم بس من لينك صورة موجودة — لإعادة معالجة صور المنتجات القديمة */
function smRenderUrl(src,max,q,mode){
  max=max||1200; q=q||0.72;
  SM_WM_MODE=(mode==='dark'||mode==='light')?mode:'auto';
  return smWmLoad().then(function(){
    return new Promise(function(res,rej){
      var img=new Image();
      img.crossOrigin='anonymous';
      img.onload=function(){
        try{
          var w=img.naturalWidth, h=img.naturalHeight;
          if(w>max||h>max){ var k=Math.min(max/w,max/h); w=Math.round(w*k); h=Math.round(h*k); }
          function render(mark){
            return new Promise(function(r2){
              var c=document.createElement('canvas'); c.width=w; c.height=h;
              var x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,w,h); x.drawImage(img,0,0,w,h);
              if(mark) smWmDraw(x,w,h);
              c.toBlob(function(b){ r2(b); },'image/jpeg',q);
            });
          }
          Promise.all([render(false),render(true)]).then(function(bs){
            if(!bs[1]){ rej(new Error('blob')); return; }
            res({clean:bs[0],marked:bs[1],w:w,h:h});
          });
        }catch(e){ rej(e); }
      };
      img.onerror=function(){ rej(new Error('img')); };
      img.src=src;
    });
  });
}
