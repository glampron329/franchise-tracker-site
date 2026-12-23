import{a as e,c as t,i as n,l as r,n as i,o as a,s as o,t as s}from"./theme-fsfV83AF.js";function c(e){let n=e.options.map(n=>t`<button type="button" data-valeur="${n.valeur}" aria-pressed="${String(n.valeur===e.choisie)}" aria-label="${n.nom??n.libelle}">${n.libelle}</button>`);return t`<div class="glissiere ${e.surEquipe&&`sur-equipe`}" id="${e.id}" role="group" aria-label="${e.nom}">${n}</div>`}function l(e,t,n){e.addEventListener(`click`,e=>{let r=e.target.closest(`#${t} button`);r&&n(r.dataset.valeur)})}var u=e=>t`<svg class="icone" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${e}</svg>`,d={lune:u(t`<path d="M12.8 10.2A5.6 5.6 0 0 1 5.8 3.2a5.6 5.6 0 1 0 7 7z" />`),soleil:u(t`<circle cx="8" cy="8" r="2.8" /><path d="M8 1.6v1.6M8 12.8v1.6M1.6 8h1.6M12.8 8h1.6M3.5 3.5l1.1 1.1M11.4 11.4l1.1 1.1M3.5 12.5l1.1-1.1M11.4 4.6l1.1-1.1" />`),succes:u(t`<circle cx="8" cy="8" r="6.6" /><path d="M5 8.4l2.1 2.1 4-4.4" />`),avertissement:u(t`<path d="M8 1.9 14.7 13.8H1.3Z" /><path d="M8 6.2v3.7M8 11.9v.1" />`),erreur:u(t`<circle cx="8" cy="8" r="6.6" /><path d="M5.6 5.6l4.8 4.8M10.4 5.6l-4.8 4.8" />`)};function f(e,t){let n=document.activeElement,r=n?.closest(`[id]`)?.id,i=n instanceof HTMLElement?n.dataset.valeur:void 0,a=e.contains(n);if(o(e,t),!a||!r)return;let s=document.getElementById(r);(i===void 0?s:s?.querySelector(`[data-valeur="${CSS.escape(i)}"]`))?.focus()}var p=[{code:`MTL`,fr:`Montréal`,en:`Montreal`,couleurs:[`#AF1E2D`,`#192168`]},{code:`NSH`,fr:`Nashville`,en:`Nashville`,couleurs:[`#FFB81C`,`#041E42`]},{code:`TOR`,fr:`Toronto`,en:`Toronto`,couleurs:[`#00205B`,`#FFFFFF`]},{code:`LAK`,fr:`Los Angeles`,en:`Los Angeles`,couleurs:[`#111111`,`#A2AAAD`]}],m=document.querySelector(`#app`),h={langue:a(),equipe:p[0],vue:`tableau`},g=(e,...t)=>r(h.langue,e,...t);function _(){let e=n()===`dark`,r=g(e?`theme.vers_clair`:`theme.vers_sombre`),i=c({id:`langue`,nom:g(`langue.choix`),surEquipe:!0,choisie:h.langue,options:[{valeur:`fr`,libelle:`FR`,nom:g(`langue.fr`)},{valeur:`en`,libelle:`EN`,nom:g(`langue.en`)}]}),a=c({id:`equipe`,nom:g(`demo.equipe`),choisie:h.equipe.code,options:p.map(e=>({valeur:e.code,libelle:e[h.langue]}))}),o=c({id:`vue`,nom:g(`demo.vue`),choisie:h.vue,options:[{valeur:`tableau`,libelle:g(`demo.vue_tableau`)},{valeur:`joueurs`,libelle:g(`demo.vue_joueurs`)}]});document.documentElement.lang=h.langue,document.title=`${g(`demo.titre`)} · ${g(`app.nom`)}`,f(m,t`<header class="glace demo-tete">
        <strong>${g(`app.nom`)}</strong>
        <div class="demo-rang">
          ${i}
          <button type="button" class="bouton sur-equipe" id="theme" aria-label="${r}" title="${r}">${e?d.soleil:d.lune}</button>
        </div>
      </header>
      <main class="demo">
        <h1>${g(`demo.titre`)}</h1>
        <p>${g(`demo.intro`)}</p>
        ${a}
        <div class="demo-grille">
          <section class="carte">
            <h3>${g(`demo.boutons`)}</h3>
            <div class="demo-rang">
              <button type="button" class="bouton principal">${g(`demo.envoyer`)}</button>
              <button type="button" class="bouton">${g(`demo.annuler`)}</button>
              <button type="button" class="bouton discret">${g(`demo.details`)}</button>
            </div>
            <div class="demo-rang">
              <button type="button" class="bouton effacer">${g(`demo.effacer`)}</button>
              <button type="button" class="bouton petit">${g(`demo.petit`)}</button>
              <button type="button" class="bouton principal" disabled>${g(`demo.inactif`)}</button>
            </div>
          </section>
          <section class="carte">
            <h3>${g(`demo.glissiere`)}</h3>
            ${o}
            <p role="status">${g(`demo.vue_choisie`,g(h.vue===`tableau`?`demo.vue_tableau`:`demo.vue_joueurs`))}</p>
          </section>
          <section class="carte">
            <h3>${g(`demo.couleurs`)}</h3>
            <div class="demo-rang">
              <span class="demo-pastille principale">${g(`demo.principale`)}</span>
              <span class="demo-pastille secondaire">${g(`demo.secondaire`)}</span>
            </div>
            <p class="demo-encre">${g(`demo.encre`)}</p>
            <p class="demo-encre2">${g(`demo.encre2`)}</p>
          </section>
          <section class="carte">
            <h3>${g(`demo.statuts`)}</h3>
            <p class="demo-statut succes">${d.succes} ${g(`demo.succes`)}</p>
            <p class="demo-statut avertissement">${d.avertissement} ${g(`demo.avertissement`)}</p>
            <p class="demo-statut erreur">${d.erreur} ${g(`demo.erreur`)}</p>
          </section>
          <section class="carte">
            <h3>${g(`demo.textes`)}</h3>
            <p class="demo-t5">${g(`demo.t5`)}</p>
            <p class="demo-t4">${g(`demo.t4`)}</p>
            <p>${g(`demo.t3`)}</p>
            <p class="demo-t2">${g(`demo.t2`)}</p>
            <p class="demo-t1">${g(`demo.t1`)}</p>
          </section>
        </div>
      </main>`)}function v(e){h.equipe=p.find(t=>t.code===e)??h.equipe,i(h.equipe.couleurs),_()}l(m,`langue`,t=>{h.langue=t===`en`?`en`:`fr`,e(h.langue),_()}),l(m,`equipe`,v),l(m,`vue`,e=>{h.vue=e,_()}),m.addEventListener(`click`,e=>{e.target.closest(`#theme`)&&(s(n()===`dark`?`light`:`dark`),_())}),matchMedia(`(prefers-color-scheme: dark)`).addEventListener(`change`,_),function(){let e=document.createElement(`div`);e.className=`halo`,document.body.prepend(e);let t=0;addEventListener(`pointermove`,n=>{n.pointerType===`mouse`&&(cancelAnimationFrame(t),t=requestAnimationFrame(()=>{e.style.transform=`translate(${n.clientX}px, ${n.clientY}px)`,e.dataset.visible=``}))},{passive:!0}),document.documentElement.addEventListener(`pointerleave`,()=>{cancelAnimationFrame(t),delete e.dataset.visible})}(),v(`MTL`);