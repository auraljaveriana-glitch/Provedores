(function(){
  "use strict";

  if(!window.supabase || !window.SUPABASE_URL || window.SUPABASE_URL.indexOf("TU-PROYECTO") !== -1){
    document.body.innerHTML = '<div style="max-width:520px;margin:80px auto;padding:24px;font-family:system-ui;line-height:1.5;">' +
      '<h2>Falta configurar Supabase</h2>' +
      '<p>Abre <code>supabase-config.js</code> y pega la URL y la llave pública (anon key) de tu proyecto de Supabase.</p></div>';
    return;
  }

  // Este formulario es público (nadie inicia sesión aquí): usa el mismo
  // cliente con la llave pública, que en Supabase opera con el rol "anon".
  // Las políticas de seguridad (ver schema.sql, FASE 3) solo le permiten
  // CREAR solicitudes nuevas — nunca leer, editar ni borrar nada.
  // Importante: esta página vive en el mismo dominio que el panel interno,
  // así que si en este mismo navegador alguien ya inició sesión ahí, el
  // cliente de Supabase recogería esa sesión guardada y la solicitud
  // dejaría de enviarse como "anon". Para evitarlo, este cliente nunca lee
  // ni guarda ninguna sesión: siempre actúa como visitante anónimo.
  var sb = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });

  function todayISO(){ return new Date().toISOString().slice(0,10); }

  // Suma días hábiles (de lunes a viernes) a una fecha, sin contar
  // festivos colombianos — es una fecha estimada mínima, no exacta.
  function addBusinessDays(date, days){
    var d = new Date(date.getTime());
    var added = 0;
    while(added < days){
      d.setDate(d.getDate() + 1);
      var dow = d.getDay();
      if(dow !== 0 && dow !== 6) added++;
    }
    return d;
  }
  function toISO(d){ return d.toISOString().slice(0,10); }
  function fmtDateLong(iso){
    var d = new Date(iso + 'T00:00:00');
    return d.toLocaleDateString('es-CO', {weekday:'long', day:'numeric', month:'long', year:'numeric'});
  }

  // El mínimo de días hábiles depende del tipo de solicitud: una pieza de
  // video toma más tiempo de producción/edición que una de diseño.
  var MIN_BUSINESS_DAYS = { diseno: 2, video: 5 };
  var minDateByKind = {
    diseno: toISO(addBusinessDays(new Date(), MIN_BUSINESS_DAYS.diseno)),
    video: toISO(addBusinessDays(new Date(), MIN_BUSINESS_DAYS.video))
  };
  var REQUEST_FILES_BUCKET = "proyectos-archivos";

  function orNull(v){ return v ? v : null; }

  // La sección "7. Entrega" (formato de archivo, CMYK/sangrado) solo aplica
  // a piezas de diseño/impresión — para video no tiene sentido, así que se
  // esconde cuando se elige "Video".
  function syncDeliverySection(){
    var kind = document.querySelector('input[name="rq-kind"]:checked').value;
    document.getElementById('rq-delivery-section').hidden = (kind !== 'diseno');
  }

  // El aviso de tiempo de entrega (arriba del formulario) cambia según si
  // se eligió Diseño (2 días hábiles) o Video (5 días hábiles).
  function syncEtaNote(){
    var kind = document.querySelector('input[name="rq-kind"]:checked').value;
    var days = MIN_BUSINESS_DAYS[kind];
    var noteEl = document.getElementById('req-note-days');
    if(noteEl) noteEl.textContent = days + (days === 1 ? ' día hábil' : ' días hábiles');
  }

  document.querySelectorAll('input[name="rq-kind"]').forEach(function(radio){
    function sync(){
      document.getElementById('rt-label-diseno').classList.toggle('active', document.querySelector('input[name="rq-kind"][value="diseno"]').checked);
      document.getElementById('rt-label-video').classList.toggle('active', document.querySelector('input[name="rq-kind"][value="video"]').checked);
      syncDeliverySection();
      syncEtaNote();
    }
    radio.addEventListener('change', sync);
    sync();
  });

  document.getElementById('request-form').addEventListener('submit', function(ev){
    ev.preventDefault();
    var errEl = document.getElementById('req-error');
    errEl.hidden = true;

    var kind = document.querySelector('input[name="rq-kind"]:checked').value;
    var name = document.getElementById('rq-name').value.trim();
    var area = document.getElementById('rq-area').value.trim();
    var title = document.getElementById('rq-title').value.trim();
    var desc = document.getElementById('rq-desc').value.trim();
    var wanted = document.getElementById('rq-date').value;

    if(!name || !area || !title || !desc){
      errEl.textContent = 'Por favor completa todos los campos obligatorios.';
      errEl.hidden = false;
      return;
    }

    var minDate = minDateByKind[kind] || minDateByKind.diseno;
    var dueDate = (wanted && wanted > minDate) ? wanted : minDate;
    var priority = document.querySelector('input[name="rq-priority"]:checked');
    var tone = document.querySelector('input[name="rq-tone"]:checked');
    var deliveryFormats = Array.prototype.slice.call(document.querySelectorAll('.rq-delivery-format:checked')).map(function(el){ return el.value; });
    var deliveryVersions = Array.prototype.slice.call(document.querySelectorAll('.rq-delivery-version:checked')).map(function(el){ return el.value; });

    var data = {
      kind: kind,
      name: title,
      description: desc,
      status: 'todo',
      due_date: dueDate,
      requested_by: name,
      requested_area: area,
      source: 'solicitud',
      priority: priority ? priority.value : null,
      objective_goal: orNull(document.getElementById('rq-objective-goal').value.trim()),
      objective_action: orNull(document.getElementById('rq-objective-action').value.trim()),
      target_audience: orNull(document.getElementById('rq-audience').value.trim()),
      tone: tone ? tone.value : null,
      piece_format: orNull(document.getElementById('rq-format').value.trim()),
      piece_quantity: orNull(document.getElementById('rq-quantity').value.trim()),
      piece_location: orNull(document.getElementById('rq-location').value.trim()),
      main_message: orNull(document.getElementById('rq-message').value.trim()),
      secondary_texts: orNull(document.getElementById('rq-secondary-texts').value.trim()),
      cta_text: orNull(document.getElementById('rq-cta').value.trim()),
      contact_info: orNull(document.getElementById('rq-contact').value.trim()),
      legal_notes: orNull(document.getElementById('rq-legal').value.trim()),
      final_texts_link: orNull(document.getElementById('rq-texts-link').value.trim()),
      references_like: orNull(document.getElementById('rq-ref-like').value.trim()),
      references_avoid: orNull(document.getElementById('rq-ref-avoid').value.trim()),
      delivery_formats: deliveryFormats.length ? deliveryFormats.join(', ') : null,
      delivery_version: deliveryVersions.length ? deliveryVersions.join(', ') : null
    };

    var btn = document.getElementById('req-submit');
    btn.disabled = true;
    btn.textContent = 'Enviando…';

    var file = document.getElementById('rq-file').files && document.getElementById('rq-file').files[0];
    var chain = Promise.resolve();
    if(file){
      chain = chain.then(function(){
        var safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        var path = 'ref-' + (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())) + '-' + safeName;
        return sb.storage.from(REQUEST_FILES_BUCKET).upload(path, file).then(function(res){
          if(res.error) throw res.error;
          data.reference_file_path = path;
          data.reference_file_name = file.name;
          data.reference_file_type = file.type;
        });
      });
    }

    chain.then(function(){
      return sb.from('creative_projects').insert(data);
    }).then(function(res){
      btn.disabled = false;
      btn.textContent = 'Enviar solicitud';
      if(res.error){
        errEl.textContent = 'No se pudo enviar la solicitud: ' + res.error.message;
        errEl.hidden = false;
        return;
      }
      document.getElementById('request-form').hidden = true;
      document.getElementById('req-note').hidden = true;
      document.getElementById('request-success').hidden = false;
      document.getElementById('req-eta-date').textContent = fmtDateLong(dueDate);
    }).catch(function(e){
      btn.disabled = false;
      btn.textContent = 'Enviar solicitud';
      errEl.textContent = 'No se pudo enviar la solicitud: ' + (e && e.message ? e.message : e);
      errEl.hidden = false;
    });
  });

  document.getElementById('req-another').addEventListener('click', function(){
    document.getElementById('request-form').reset();
    document.getElementById('request-form').hidden = false;
    document.getElementById('req-note').hidden = false;
    document.getElementById('request-success').hidden = true;
    document.querySelectorAll('input[name="rq-kind"]').forEach(function(r){ if(r.value==='diseno') r.checked = true; });
    document.getElementById('rt-label-diseno').classList.add('active');
    document.getElementById('rt-label-video').classList.remove('active');
    syncDeliverySection();
    syncEtaNote();
  });
})();
