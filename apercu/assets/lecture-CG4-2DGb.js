import{_ as e}from"./coquille-Bt02SNYZ.js";/* empty css                      */import{t,u as n}from"./page-BsSgRvZM.js";t({tables:[`contract`,`trade`],titre:e=>e(`lecture.titre`),dessiner:({t,donnees:{player:r,player_stint:i,contract:a,trade:o}})=>{let s=n(r,i),c=[[t(`lecture.joueurs`),s.length],[t(`lecture.actuels`),s.filter(e=>e.lien===`actuel`).length],[t(`lecture.contrats`),a.length],[t(`lecture.echanges`),o.length]].map(([t,n])=>e`<tr><th scope="row">${t}</th><td>${n}</td></tr>`);return e`<div class="demo">
      <h1>${t(`lecture.titre`)}</h1>
      <p>${t(`lecture.intro`)}</p>
      <table class="demo-table"><thead><tr><th scope="col">${t(`lecture.donnee`)}</th><th scope="col">${t(`lecture.nombre`)}</th></tr></thead><tbody>${c}</tbody></table>
    </div>`}});