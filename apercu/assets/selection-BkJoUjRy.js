import{E as e,O as t}from"./coquille-DP8lFgSL.js";function n(n){return t`<label class="selection" ${e({title:n.aide??!1})}>
    <span>${n.nom}${n.marque&&t` <small>${n.marque}</small>`}</span>
    <select id="${n.id}">
      ${[...Map.groupBy(n.options,e=>e.groupe??``)].map(([r,i])=>{let a=i.map(r=>t`<option value="${r.valeur}" ${e({selected:r.valeur===n.choisie})}>${r.libelle}</option>`);return r?t`<optgroup label="${r}">${a}</optgroup>`:a})}
    </select>
  </label>`}function r(e,t){e.addEventListener(`change`,e=>{let n=e.target;n.closest(`.selection`)&&t(n.id,n.value)})}export{r as n,n as t};