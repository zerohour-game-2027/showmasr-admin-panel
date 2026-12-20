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
function smWmDraw(ctx,W,H){
  if(!SM_WM_IMG) return;
  var lw=Math.round(W*0.17);
  var lh=Math.round(lw*(SM_WM_IMG.naturalHeight||512)/(SM_WM_IMG.naturalWidth||512));
  var m=Math.round(W*0.025);
  var x=Math.max(0,W-lw-m), y=Math.max(0,H-lh-m);
  var lum=120;
  try{
    var d=ctx.getImageData(x,y,lw,lh).data, s=0, n=0;
    for(var i=0;i<d.length;i+=16){ s+=0.299*d[i]+0.587*d[i+1]+0.114*d[i+2]; n++; }
    if(n) lum=s/n;
  }catch(e){}
  ctx.save();
  ctx.globalAlpha=0.38;
  if(lum<120 && SM_WM_WHITE) ctx.drawImage(SM_WM_WHITE,x,y,lw,lh);
  else ctx.drawImage(SM_WM_IMG,x,y,lw,lh);
  ctx.restore();
}
/* بيرجّع {clean, marked}: نسخة نضيفة (مصغّرة) ونسخة عليها العلامة */
function smProcess(file,max,q){
  max=max||1200; q=q||0.72;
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
