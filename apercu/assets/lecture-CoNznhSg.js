import{A as e}from"./coquille-DJrHffk6.js";/* empty css                      */import{f as t,t as n}from"./page-5R3sAXQ-.js";n({tables:[`contract`,`trade`],titre:e=>e(`lecture.titre`),dessiner:({t:n,donnees:{player:r,player_stint:i,contract:a,trade:o}})=>{let s=t(r,i),c=[[n(`lecture.joueurs`),s.length],[n(`lecture.actuels`),s.filter(e=>e.lien===`actuel`).length],[n(`lecture.contrats`),a.length],[n(`lecture.echanges`),o.length]].map(([t,n])=>e`<tr><th scope="row">${t}</th><td>${n}</td></tr>`);return e`<div class="demo">
      <h1>${n(`lecture.titre`)}</h1>
      <p>${n(`lecture.intro`)}</p>
      <table class="demo-table"><thead><tr><th scope="col">${n(`lecture.donnee`)}</th><th scope="col">${n(`lecture.nombre`)}</th></tr></thead><tbody>${c}</tbody></table>
    </div>`}});