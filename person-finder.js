/* Find a Person. Builds one record per person from the tables on directory.html.
   On directory.html it reads the page itself; anywhere else (the home page) put
   data-src="directory.html" on the #pfq input and it fetches that page on first use,
   so the extension lists stay the single source. */
(function(){
  var q=document.getElementById('pfq'), out=document.getElementById('pfres');
  if(!q||!out) return;
  var SRC=q.getAttribute('data-src'), ready=false, loading=false;

  /* Work addresses only: anything outside the district domain is ignored.
     Add people whose address is not already on this page as "Last, First": "address". */
  var WORK=/@nchcityschools\.org$/i;
  var EMAILS={
  };

  var people=[], SUFFIX=/^(jr\.?|sr\.?|ii|iii|iv)$/i;
  function txt(el){return (el.textContent||'').replace(/\s+/g,' ').trim();}
  function norm(s){return (s||'').toLowerCase().replace(/[^a-z]/g,'');}
  function toks(s){return (s.toLowerCase().match(/[a-z][a-z'’-]*/g)||[]).map(function(t){return t.replace(/[’']/g,'');});}
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function add(arr,v){ if(v && arr.indexOf(v)<0) arr.push(v); }

  /* "Last, First “Nick”" or "First Last" -> parts */
  function parseName(raw, firstLast){
    var nick='', m=raw.match(/[“"]([^”"]+)[”"]/);
    if(m){ nick=m[1]; raw=raw.replace(m[0],''); }
    raw=raw.replace(/\s+/g,' ').trim();
    var last, first;
    if(firstLast){
      var w=raw.split(' '), title='';
      if(/^(dr\.|mr\.|ms\.|mrs\.)$/i.test(w[0])) title=w.shift()+' ';
      var suf=SUFFIX.test(w[w.length-1])?' '+w.pop():'';
      last=w.pop(); first=title+w.join(' ');
      return {last:last, first:first, nick:nick, suffix:suf.trim()};
    }
    var c=raw.indexOf(',');
    if(c<0) return {last:raw, first:'', nick:nick, suffix:''};
    return {last:raw.slice(0,c).trim(), first:raw.slice(c+1).trim(), nick:nick, suffix:''};
  }
  function firstKey(f){ return norm(f.replace(/^(dr|mr|ms|mrs)\.\s*/i,'').split(' ')[0]); }

  function find(n){
    var L=norm(n.last), F=firstKey(n.first);
    var same=people.filter(function(p){return norm(p.last)===L;});
    if(F){
      var hit=same.filter(function(p){return firstKey(p.first)===F;})[0];
      if(hit) return hit;
      var blank=same.filter(function(p){return !p.first;});
      if(blank.length===1){ blank[0].first=n.first; return blank[0]; }
      return null;
    }
    return same.length===1?same[0]:null;
  }
  function get(n){
    var p=find(n);
    if(!p){
      p={last:n.last, first:n.first, nick:'', suffix:n.suffix||'', titles:[], buildings:[], groups:[],
         rooms:[], exts:[], emails:[], goFor:[], duties:[], notes:[]};
      people.push(p);
    }
    if(n.nick) p.nick=n.nick;
    if(!p.first && n.first) p.first=n.first;
    return p;
  }

  function build(doc){
    var ROOM=/^(M|H|ES)\d|library|office|media|central/i;

    /* 1. extension lists */
    [['extensions','High School'],['ms-extensions','Middle School']].forEach(function(b){
      var card=doc.getElementById(b[0]); if(!card) return;
      card.querySelectorAll('.extgrid section').forEach(function(sec){
        var group=txt(sec.querySelector('h3'));
        if(/^locations$/i.test(group)) return;
        sec.querySelectorAll('.extrow').forEach(function(row){
          var nm=row.querySelector('.nm'), role=nm.querySelector('.role');
          var roleTxt=role?txt(role):'';
          var nameTxt=txt(nm); if(roleTxt) nameTxt=nameTxt.slice(0, nameTxt.length-roleTxt.length).trim();
          var ext=txt(row.querySelector('.num'));
          var parts=roleTxt?roleTxt.split(/\s*·\s*/):[], title='', rooms=[];
          parts.forEach(function(x){ if(ROOM.test(x)) rooms=rooms.concat(x.split(/\s*\/\s*/)); else title=title?title+' · '+x:x; });
          var pieces=nameTxt.split(/\s+(?:\/|&)\s+/);
          pieces.forEach(function(piece){
            var p=get(parseName(piece));
            add(p.titles,title); add(p.buildings,b[1]); add(p.groups,group); add(p.exts,ext);
            rooms.forEach(function(r){add(p.rooms,r);});
          });
        });
      });
    });

    /* 2. MS intervention specialists */
    var ms=doc.getElementById('ms-extensions');
    if(ms) ms.querySelectorAll('table.sched tbody tr').forEach(function(tr){
      var td=tr.querySelectorAll('td'); if(td.length<3) return;
      var rooms=txt(td[2]).split(/\s*\/\s*/);
      txt(td[0]).split(/\s+\/\s+/).forEach(function(piece){
        var p=get(parseName(piece)); add(p.titles,'Intervention Specialist ('+txt(td[1]).replace(/\s*IS$/,'')+')');
        add(p.buildings,'Middle School');
        if(rooms.length===1) add(p.rooms,rooms[0]);
      });
    });

    /* 3. admin split + counselors */
    doc.querySelectorAll('#admin .admin > div').forEach(function(d){
      var p=find(parseName(txt(d.querySelector('h3')))); if(!p) return;
      d.querySelectorAll('li').forEach(function(li){add(p.duties,txt(li));});
    });
    doc.querySelectorAll('#counselors .admin > div').forEach(function(d){
      var p=find(parseName(txt(d.querySelector('h3')),true)); if(!p) return;
      d.querySelectorAll('li').forEach(function(li){ var t=txt(li);
        if(/^last names/i.test(t)) add(p.duties,'Counselor for students with '+t.charAt(0).toLowerCase()+t.slice(1)); });
    });

    /* 4. central office, treasurer, board */
    var central=doc.getElementById('central');
    if(central){
      var tabs=central.querySelectorAll('table.sched');
      if(tabs[0]) tabs[0].querySelectorAll('tbody tr').forEach(function(tr){
        var td=tr.querySelectorAll('td'), p=get(parseName(txt(td[0]),true));
        add(p.titles, txt(td[1]).replace(/\s*—\s*title not listed.*$/,'')); add(p.buildings,'Central Office');
        add(p.groups,'Executive Cabinet');
      });
      if(tabs[1]) tabs[1].querySelectorAll('tbody tr').forEach(function(tr){
        var td=tr.querySelectorAll('td'), b=td[1].querySelector('b'); if(!b) return;
        var p=get(parseName(txt(b),true)), a=td[1].querySelector('a[href^="mailto:"]');
        var after=txt(td[1]).replace(txt(b),'').split('·')[0].replace(/^,\s*/,'').trim();
        add(p.titles, after||'Treasurer’s Office'); add(p.buildings,'Central Office');
        if(a && WORK.test(a.getAttribute('href').slice(7))) add(p.emails,a.getAttribute('href').slice(7));
        add(p.goFor, txt(td[0]));
      });
    }
    doc.querySelectorAll('#board table.sched tbody tr').forEach(function(tr){
      var td=tr.querySelectorAll('td'), p=get(parseName(txt(td[0]),true));
      var pos=td[1].cloneNode(true), sec=pos.querySelector('.sec');
      if(sec){ add(p.notes, txt(sec)); sec.remove(); }
      add(p.titles,'Board of Education — '+txt(pos)); add(p.buildings,'Board of Education');
    });

    /* 5. Who to Ask: attach each need to the people it names */
    doc.querySelectorAll('#whotoask tbody tr').forEach(function(tr){
      var td=tr.querySelectorAll('td'); if(td.length<2) return;
      var need=txt(td[0]), cellT=toks(txt(td[1])), matched=[];
      td[1].querySelectorAll('b').forEach(function(b){
        var bt=toks(txt(b));
        var cand=people.filter(function(p){ return bt.indexOf(toks(p.last).join(' ').toLowerCase())>=0 || toks(p.last).every(function(t){return bt.indexOf(t)>=0;}) && toks(p.last).length; });
        if(cand.length>1) cand=cand.filter(function(p){
          var f=firstKey(p.first); return (f && bt.indexOf(f)>=0) || (p.nick && bt.indexOf(norm(p.nick))>=0); });
        if(cand.length===1) add(matched,cand[0]);
      });
      var cell=' '+cellT.join(' ')+' ';
      people.forEach(function(p){
        var f=firstKey(p.first);
        if(f && cell.indexOf(' '+f+' '+toks(p.last).join(' ')+' ')>=0) add(matched,p);
      });
      matched.forEach(function(p){ add(p.goFor, need); });
    });

    people.forEach(function(p){
      var e=EMAILS[p.last+', '+p.first]; if(e && WORK.test(e)) add(p.emails,e);
    });
  }

  /* shared lines */
  function sharers(p){
    return people.filter(function(o){ return o!==p && o.exts.some(function(x){return p.exts.indexOf(x)>=0;}); });
  }
  function display(p){ return (p.first?p.first+' ':'')+p.last+(p.suffix?' '+p.suffix:''); }

  function index(){ people.forEach(function(p){
    p.hay=[display(p), p.last+', '+p.first, p.nick, p.titles.join(' '), p.groups.join(' '),
      p.buildings.join(' '), p.rooms.join(' '), p.exts.join(' '), p.emails.join(' '),
      p.goFor.join(' '), p.duties.join(' ')].join(' | ').toLowerCase();
    p.nameHay=(display(p)+' '+p.nick).toLowerCase();
  }); }

  function card(p){
    var title=p.titles[0]||(p.groups[0]?p.groups[0].replace(/s$/,''):'');
    var h='<div class="pf-card"><h3>'+esc(display(p))+(p.nick?' <span class="nick">“'+esc(p.nick)+'”</span>':'')+'</h3>';
    if(title) h+='<div class="pf-title">'+esc(p.titles.length?p.titles.join(' · '):title)+'</div>';
    var tags=p.buildings.concat(p.groups.filter(function(g){return p.titles.indexOf(g)<0;}));
    if(tags.length) h+='<div class="pf-tags">'+tags.map(function(t){return '<span>'+esc(t)+'</span>';}).join('')+'</div>';
    h+='<dl class="pf-kv"><dt>Ext.</dt><dd>'+(p.exts.length?'<span class="ext">'+esc(p.exts.join(' / '))+'</span>':'<span class="none">none listed</span>')+'</dd>';
    h+='<dt>Email</dt><dd>'+(p.emails.length?p.emails.map(function(e){
        return '<a href="mailto:'+esc(e)+'">'+esc(e)+'</a><button type="button" class="pf-copy" data-copy="'+esc(e)+'">Copy</button>';}).join('<br>')
      :'<span class="none">not listed yet</span>')+'</dd>';
    if(p.rooms.length) h+='<dt>Room</dt><dd>'+esc(p.rooms.join(', '))+'</dd>';
    h+='</dl>';
    var sh=sharers(p);
    if(sh.length) h+='<div class="pf-sec"><b>Shares the line with</b>'+esc(sh.map(display).join(', '))+'</div>';
    if(p.duties.length) h+='<div class="pf-sec"><b>Handles</b><ul>'+p.duties.map(function(d){return '<li>'+esc(d)+'</li>';}).join('')+'</ul></div>';
    if(p.goFor.length) h+='<div class="pf-sec"><b>Go to them for</b><ul>'+p.goFor.map(function(d){return '<li>'+esc(d)+'</li>';}).join('')+'</ul></div>';
    if(p.notes.length) h+='<div class="pf-sec"><b>Note</b>'+esc(p.notes.join(' '))+'</div>';
    return h+'</div>';
  }

  /* match only at the start of a word, so "king" does not find "working" */
  function wordStart(h,t){
    var i=h.indexOf(t);
    while(i>=0){ if(i===0||!/[a-z0-9]/.test(h.charAt(i-1))) return true; i=h.indexOf(t,i+1); }
    return false;
  }
  function prepare(cb){
    if(ready) return cb();
    if(!SRC){ build(document); index(); ready=true; return cb(); }
    if(loading) return;
    loading=true;
    fetch(SRC).then(function(r){return r.text();}).then(function(html){
      build(new DOMParser().parseFromString(html,'text/html')); index(); ready=true; loading=false; cb();
    }).catch(function(){ loading=false;
      out.innerHTML='<p class="pf-empty">Could not load the directory. <a href="'+esc(SRC)+'">Open the Directory page</a>.</p>'; });
  }
  function run(){ prepare(search); }
  function search(){
    var raw=q.value.trim().toLowerCase();
    if(!raw){ out.innerHTML=''; return; }
    var terms=raw.split(/\s+/), hits=[];
    people.forEach(function(p){
      var sc=0;
      for(var i=0;i<terms.length;i++){
        var t=terms[i];
        if(!wordStart(p.hay,t)) return;
        if((' '+p.nameHay).indexOf(' '+t)>=0) sc+=10;
        else if(p.nameHay.indexOf(t)>=0) sc+=6;
        else if(p.exts.indexOf(t)>=0) sc+=10;
        else if(p.titles.join(' ').toLowerCase().indexOf(t)>=0) sc+=4;
        else sc+=1;
      }
      hits.push({p:p,sc:sc});
    });
    hits.sort(function(a,b){return b.sc-a.sc || a.p.last.localeCompare(b.p.last);});
    var more=hits.length>12; hits=hits.slice(0,12);
    out.innerHTML=hits.length?hits.map(function(h){return card(h.p);}).join('')
      :'<p class="pf-empty">No one in the directory matches “'+esc(q.value.trim())+'”. Try the site search at the top, which also reads every PDF.</p>';
    if(more) out.insertAdjacentHTML('beforeend','<p class="pf-empty">Showing the first 12 — add more of the name to narrow it.</p>');
  }
  var t;
  q.addEventListener('input',function(){ clearTimeout(t); t=setTimeout(run,100); });
  out.addEventListener('click',function(e){
    var b=e.target.closest('.pf-copy'); if(!b) return;
    var v=b.getAttribute('data-copy');
    function done(){ b.textContent='Copied'; setTimeout(function(){b.textContent='Copy';},1400); }
    if(navigator.clipboard) navigator.clipboard.writeText(v).then(done,function(){});
  });
  if(SRC) q.addEventListener('focus',function(){ prepare(function(){}); },{once:true});
  /* directory.html?who=name opens with that search filled in */
  var m=location.search.match(/[?&]who=([^&]+)/);
  if(m){ q.value=decodeURIComponent(m[1].replace(/\+/g,' ')); run(); }
})();
