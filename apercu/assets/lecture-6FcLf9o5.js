import{u as e}from"./coquille-B4dZd85O.js";/* empty css                      */import{r as t,t as n}from"./page-CLnLC1mk.js";n({tables:[`contract`,`trade`],titre:e=>e(`lecture.titre`),dessiner:(n,r,{player:i,player_stint:a,contract:o,trade:s})=>{let c=t(i,a),l=[[n(`lecture.joueurs`),c.length],[n(`lecture.actuels`),c.filter(e=>e.lien===`actuel`).length],[n(`lecture.contrats`),o.length],[n(`lecture.echanges`),s.length]].map(([t,n])=>e`<tr><th scope="row">${t}</th><td>${n}</td></tr>`);return e`<div class="demo">
      <h1>${n(`lecture.titre`)}</h1>
      <p>${n(`lecture.intro`)}</p>
      <table class="demo-table"><thead><tr><th scope="col">${n(`lecture.donnee`)}</th><th scope="col">${n(`lecture.nombre`)}</th></tr></thead><tbody>${l}</tbody></table>
    </div>`}});