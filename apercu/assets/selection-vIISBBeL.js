import{A as e,O as t}from"./coquille-C-B5vUkR.js";function n(n){return e`<label class="selection" ${t({title:n.aide??!1})}>
    <span>${n.nom}${n.marque&&e` <small>${n.marque}</small>`}</span>
    <select id="${n.id}">
      ${[...Map.groupBy(n.options,e=>e.groupe??``)].map(([r,i])=>{let a=i.map(r=>e`<option value="${r.valeur}" ${t({selected:r.valeur===n.choisie})}>${r.libelle}</option>`);return r?e`<optgroup label="${r}">${a}</optgroup>`:a})}
    </select>
  </label>`}function r(e,t){e.addEventListener(`change`,e=>{let n=e.target;n.closest(`.selection`)&&t(n.id,n.value)})}export{r as n,n as t};