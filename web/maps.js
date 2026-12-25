// Газрын зургийн нэгдсэн давхарга (сайт, захиалга хянах, админ гурвуулаа үүгээр дамжина).
// CONFIG.GOOGLE_MAPS_KEY байвал Google Maps JavaScript API-ийн сүүлийн хувилбар (v=weekly) ажиллана.
// Түлхүүр хоосон, буруу, эсвэл Google ачаалагдаагүй бол өмнөх Leaflet (OpenStreetMap) газрын зураг автоматаар ажиллана.
// Координат: оролтод [lat,lng] эсвэл {lat,lng}, гаралтод {lat,lng}.
const MapKit=(()=>{
  const KEY=(typeof CONFIG!=='undefined'&&CONFIG.GOOGLE_MAPS_KEY)||'',MAPID=(typeof CONFIG!=='undefined'&&CONFIG.GOOGLE_MAP_ID)||'DEMO_MAP_ID';
  const P=p=>Array.isArray(p)?p:[p.lat,p.lng],O=p=>({lat:p[0],lng:p[1]}),all=new Set();
  const icons=()=>{try{typeof paint==='function'&&paint()}catch(e){}};
  const plain=h=>String(h).replace(/<[^>]+>/g,'');
  let G=null,gLoad=null;
  function loadGoogle(){
    return gLoad||(gLoad=new Promise((ok,no)=>{
      window.gm_authFailure=()=>{[...all].forEach(m=>m._fallback())};   // түлхүүр буруу / billing асаагүй / домайн зөвшөөрөгдөөгүй
      window.__gmReady=async()=>{try{const[a,b,c]=await Promise.all(['maps','marker','core'].map(n=>google.maps.importLibrary(n)));G={...a,...b,...c};ok()}catch(e){no(e)}};
      const s=document.createElement('script');
      s.src='https://maps.googleapis.com/maps/api/js?key='+encodeURIComponent(KEY)+'&v=weekly&loading=async&region=MN&callback=__gmReady';
      s.async=true;s.onerror=()=>no(new Error('google maps'));document.head.append(s);
      setTimeout(()=>no(new Error('timeout')),15000);
    }));
  }

  /* ---------- Leaflet ---------- */
  class LB{
    constructor(el,o){
      const m=this.m=L.map(el,{scrollWheelZoom:o.wheel!==false,maxBounds:o.bounds,maxBoundsViscosity:.9,minZoom:o.minZoom,zoomControl:o.zoomControl!==false}).setView(P(o.center),o.zoom);
      this.base=baseLayers(m,o.names);this.o=o;
      m.on('click',e=>o.onClick&&o.onClick({lat:e.latlng.lat,lng:e.latlng.lng}));
    }
    view(ll,z){z==null?this.m.panTo(P(ll)):this.m.setView(P(ll),z)}
    fit(pts,o){this.m.fitBounds(L.latLngBounds(pts.map(P)),{padding:[o.padding||0,o.padding||0],maxZoom:o.maxZoom})}
    resize(){this.m.invalidateSize()}
    names(n){[...this.m.getContainer().querySelectorAll('.leaflet-control-layers-base label>span>span')].forEach((e,i)=>e.textContent=' '+n[i])}
    add(i){
      if(i.k==='circle')i.h=L.circle(P(i.ll),{radius:i.r,color:i.color,weight:1.5,fillColor:i.color,fillOpacity:i.fill,interactive:false}).addTo(this.m);
      else if(i.k==='line')i.h=i.layers.map(l=>L.polyline(i.pts.map(P),{color:l.color,weight:l.weight,opacity:l.opacity??1,...(l.dash?{dashArray:'1 10',lineCap:'round'}:{})}).addTo(this.m));
      else{
        const[w,h]=i.size,m=i.h=L.marker(P(i.ll),{draggable:!!i.drag,interactive:!!(i.drag||i.popup||i.tip),zIndexOffset:i.z||0,
          icon:L.divIcon({className:'',html:i.html,iconSize:i.size,iconAnchor:i.anchor==='c'?[w/2,h/2]:[w/2,h]})}).addTo(this.m);
        if(i.tip)m.bindTooltip(i.tip,i.tipFixed?{permanent:true,direction:'right',offset:[16,0],className:'addrTip'}:{});
        if(i.popup)m.bindPopup(i.popup);
        if(i.drag)m.on('dragend',()=>{const p=m.getLatLng();i.ll=[p.lat,p.lng];i.drag({lat:p.lat,lng:p.lng})});
      }
    }
    rm(i){[].concat(i.h).forEach(x=>x&&x.remove())}
    move(i){i.h.setLatLng(P(i.ll))}
    tip(i){i.h.setTooltipContent(i.tip)}
    open(i){i.h.openPopup()}
    destroy(){this.m.remove()}
  }

  /* ---------- Google Maps ---------- */
  class GB{
    constructor(el,o){
      el.textContent='';this.o=o;
      const[s,w]=o.bounds[0],[n,e]=o.bounds[1],c=P(o.center);
      const m=this.m=new G.Map(el,{center:{lat:c[0],lng:c[1]},zoom:o.zoom,minZoom:o.minZoom,mapId:MAPID,
        restriction:{latLngBounds:{south:s,west:w,north:n,east:e},strictBounds:false},
        gestureHandling:o.wheel===false?'cooperative':'greedy',zoomControl:o.zoomControl!==false,
        mapTypeControl:true,mapTypeControlOptions:{mapTypeIds:['roadmap','hybrid']},
        streetViewControl:false,fullscreenControl:false,clickableIcons:false});
      this.iw=new G.InfoWindow();
      m.addListener('click',e=>o.onClick&&o.onClick({lat:e.latLng.lat(),lng:e.latLng.lng()}));
    }
    view(ll,z){const p=O(P(ll));this.m.panTo(p);if(z!=null)this.m.setZoom(z)}
    fit(pts,o){
      const b=new G.LatLngBounds();pts.map(P).forEach(p=>b.extend(O(p)));
      this.m.fitBounds(b,o.padding||0);
      if(o.maxZoom)G.event.addListenerOnce(this.m,'idle',()=>{if(this.m.getZoom()>o.maxZoom)this.m.setZoom(o.maxZoom)});
    }
    resize(){G.event.trigger(this.m,'resize')}
    names(){}
    add(i){
      if(i.k==='circle')i.h=new G.Circle({map:this.m,center:O(P(i.ll)),radius:i.r,strokeColor:i.color,strokeWeight:1.5,fillColor:i.color,fillOpacity:i.fill,clickable:false});
      else if(i.k==='line')i.h=i.layers.map((l,z)=>new G.Polyline({map:this.m,path:i.pts.map(p=>O(P(p))),clickable:false,zIndex:z,
        ...(l.dash?{strokeOpacity:0,icons:[{icon:{path:G.SymbolPath.CIRCLE,fillColor:l.color,fillOpacity:1,strokeColor:l.color,strokeOpacity:1,scale:l.weight/2},offset:'0',repeat:'11px'}]}
          :{strokeColor:l.color,strokeWeight:l.weight,strokeOpacity:l.opacity??1})}));
      else{
        const c=document.createElement('div');c.style.cssText='position:relative;display:inline-block';
        if(i.anchor==='c')c.style.transform='translateY(50%)';   // AdvancedMarker үндсэндээ доод голд бэхлэгддэг
        c.innerHTML=i.html;
        if(i.tip){if(i.tipFixed){const t=document.createElement('span');t.className='gTip';t.innerHTML=i.tip;c.append(t);i.t=t}else c.title=plain(i.tip)}
        const m=i.h=new G.AdvancedMarkerElement({map:this.m,position:O(P(i.ll)),content:c,gmpDraggable:!!i.drag,gmpClickable:!!i.popup,zIndex:i.z});
        if(i.popup)m.addEventListener('gmp-click',()=>this.open(i));
        if(i.drag)m.addListener('dragend',()=>{const p=m.position,a=typeof p.lat==='function'?[p.lat(),p.lng()]:[p.lat,p.lng];i.ll=a;i.drag(O(a))});
      }
    }
    rm(i){[].concat(i.h).forEach(x=>{if(!x)return;if(x instanceof G.AdvancedMarkerElement)x.map=null;else x.setMap(null)})}
    move(i){i.h.position=O(P(i.ll))}
    tip(i){if(i.t)i.t.innerHTML=i.tip;else i.h.content.title=plain(i.tip)}
    open(i){this.iw.setContent(i.popup);this.iw.open({map:this.m,anchor:i.h})}
    destroy(){this.iw.close();this.m.getDiv().textContent=''}
  }

  /* ---------- Нийтийн бүрхүүл ---------- */
  class KMap{
    constructor(el,o){this.el=el;this.o=o;this.items=[];this.cmd=null;this.b=null;this.dead=false;all.add(this);
      if(KEY)loadGoogle().then(()=>this._mount(GB),()=>this._mount(LB));else this._mount(LB)}
    _mount(B){
      if(this.dead)return;
      if(this.b){try{this.b.destroy()}catch(e){}}
      try{this.b=new B(this.el,this.o)}catch(e){if(B===GB)return this._mount(LB);throw e}
      this.items.forEach(i=>this.b.add(i));if(this.cmd)this.cmd(this.b);icons();
    }
    _fallback(){if(this.b instanceof GB){this.el.textContent='';this._mount(LB)}}
    _do(f){this.cmd=f;if(this.b)f(this.b)}
    _add(i){this.items.push(i);if(this.b){this.b.add(i);icons()}return i}
    view(ll,z){this._do(b=>b.view(ll,z))}
    fit(pts,o={}){this._do(b=>b.fit(pts,o))}
    // төвөөс r метр радиустай нутгийг дүүргэж харуулна
    fitRadius(c,r){const[la,lo]=P(c),dy=r/111320,dx=r/(111320*Math.cos(la*Math.PI/180));this.fit([[la-dy,lo-dx],[la+dy,lo+dx]])}
    resize(){if(this.b)this.b.resize()}
    names(n){this.o.names=n;if(this.b)this.b.names(n)}
    circle(ll,r,color,fill=.06){return this._add({k:'circle',ll,r,color,fill})}
    line(pts,layers){return this._add({k:'line',pts,layers})}
    // o: {html,size:[w,h],anchor:'c'|'b',tip,tipFixed,popup,drag(fn),z}
    marker(ll,o){
      const i=this._add({k:'marker',ll:P(ll),...o}),k=this;
      return{set(p){i.ll=P(p);if(k.b&&i.h)k.b.move(i)},get(){return O(i.ll)},
        tip(t){i.tip=t;if(k.b&&i.h)k.b.tip(i)},open(){if(k.b&&i.h)k.b.open(i)},
        remove(){const n=k.items.indexOf(i);if(n>=0)k.items.splice(n,1);if(k.b&&i.h)k.b.rm(i)}};
    }
    destroy(){this.dead=true;all.delete(this);if(this.b){try{this.b.destroy()}catch(e){}this.b=null}}
  }
  return{create:(el,o)=>new KMap(typeof el==='string'?document.querySelector(el):el,{zoom:14,minZoom:13,names:['Газрын зураг','Хиймэл дагуул'],...o}),google:!!KEY};
})();
