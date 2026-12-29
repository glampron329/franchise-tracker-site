import{W as e}from"./coquille-D0MNOoEH.js";function t(t){let n=t.equipe.split(` `),r=n.length>3?[n.slice(0,2).join(` `),n.slice(2).join(` `)]:n,i=r.some(e=>e.length>9)?13:16,a=`etoiles-${t.niveau}-${t.annee??`x`}`;return e`<svg class="etoiles" viewBox="0 0 120 170" role="img" aria-label="${t.nom}">
    <defs><linearGradient id="${a}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" class="clair"></stop><stop offset="1" class="or"></stop></linearGradient></defs>
    <rect class="fond" width="120" height="170" rx="8"></rect>
    <path class="motif" d="M0 0 60 60 120 0M0 170 60 110 120 170M0 60 60 0 120 60M0 110 60 170 120 110"></path>
    <path class="losange" d="M60 8 102 50 60 92 18 50z" stroke="url(#${a})"></path>
    <path class="filet" d="M60 16 94 50 60 84 26 50z"></path>
    <path class="ecu" d="M60 26 70 30v8c0 5-4 8.5-10 11-6-2.5-10-6-10-11v-8z"></path>
    <text class="blanc" x="60" y="41" font-size="6.4">${t.ligue}</text><text class="blanc" x="60" y="61" font-size="8.5">${t.prix}</text>
    ${t.annee!==null&&e`<text class="annee" x="60" y="74" font-size="10">${t.annee}</text>`}
    ${r.map((t,n)=>e`<text class="mot" x="60" y="${112+n*(i+2)}" font-size="${i}" fill="url(#${a})">${t}</text>`)}
  </svg>`}export{t};