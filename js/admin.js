// Panel del dueño: activar / desactivar, añadir y borrar sabores.
// La seguridad real está en las políticas RLS de Supabase (supabase/politicas.sql):
// aunque alguien abra esta página, sin la cuenta del dueño no puede modificar nada.
const C = window.CONFIG;
const $ = (s) => document.querySelector(s);
const sb = supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY);

function aviso(texto) {
  $('#avisoPanel').textContent = texto;
  $('#avisoPanel').hidden = !texto;
}

async function mostrarVista() {
  const { data: { session } } = await sb.auth.getSession();
  $('#login').hidden = !!session;
  $('#panel').hidden = !session;
  $('#panelMensajeria').hidden = !session;
  if (session) {
    $('#usuario').textContent = session.user.email;
    cargarSabores();
    cargarPrecio();
  }
}

// ---------- Login ----------
$('#formLogin').onsubmit = async (e) => {
  e.preventDefault();
  $('#errorLogin').hidden = true;
  $('#btnEntrar').disabled = true;
  const { error } = await sb.auth.signInWithPassword({
    email: $('#email').value.trim(),
    password: $('#password').value,
  });
  $('#btnEntrar').disabled = false;
  if (error) {
    $('#errorLogin').textContent = 'Correo o contraseña incorrectos.';
    $('#errorLogin').hidden = false;
    return;
  }
  $('#password').value = '';
  mostrarVista();
};

$('#salir').onclick = async (e) => {
  e.preventDefault();
  await sb.auth.signOut({ scope: 'local' }); // solo este dispositivo
  mostrarVista();
};

// ---------- Sabores ----------
async function cargarSabores() {
  aviso('');
  const { data, error } = await sb.from('sabores').select('*').order('name');
  if (error) return aviso('No se pudieron cargar los sabores: ' + error.message);
  pintar(data);
}

function pintar(sabores) {
  const lista = $('#lista');
  lista.innerHTML = '';
  if (!sabores.length) lista.innerHTML = '<p class="nota">Todavía no hay sabores. Añade uno abajo.</p>';

  for (const s of sabores) {
    const fila = document.createElement('div');
    fila.className = 'fila-admin';

    const nombre = document.createElement('span');
    nombre.className = 'nombre';
    nombre.textContent = s.name;

    const estadoTxt = document.createElement('span');
    estadoTxt.className = 'estado-texto';
    const ponerTexto = (v) => {
      estadoTxt.textContent = v ? 'HAY' : 'AGOTADO';
      estadoTxt.style.color = v ? 'var(--verde)' : 'var(--rojo)';
    };
    ponerTexto(s.disponible);

    const interruptor = document.createElement('label');
    interruptor.className = 'interruptor';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = s.disponible;
    input.onchange = async () => {
      const valor = input.checked;
      input.disabled = true;
      ponerTexto(valor);
      const { data, error } = await sb.from('sabores').update({ disponible: valor }).eq('id', s.id).select();
      input.disabled = false;
      if (error || !data.length) {
        input.checked = !valor;
        ponerTexto(!valor);
        aviso('No se pudo guardar el cambio. ' + (error ? error.message : 'Tu cuenta no tiene permiso de administrador.'));
      } else {
        aviso('');
      }
    };
    interruptor.append(input, document.createElement('span'));

    const borrar = document.createElement('button');
    borrar.className = 'peligro';
    borrar.type = 'button';
    borrar.textContent = 'Borrar';
    borrar.onclick = async () => {
      if (!confirm(`¿Borrar "${s.name}" de la lista?`)) return;
      const { data, error } = await sb.from('sabores').delete().eq('id', s.id).select();
      if (error || !data.length) return aviso('No se pudo borrar. ' + (error ? error.message : 'Sin permiso.'));
      cargarSabores();
    };

    // Precio del sabor: se guarda al salir del campo o pulsar Enter.
    const precioBox = document.createElement('label');
    precioBox.className = 'precio-admin';
    const precio = document.createElement('input');
    precio.type = 'number';
    precio.min = '0';
    precio.step = '0.01';
    precio.inputMode = 'decimal';
    precio.placeholder = 'Precio USD';
    precio.value = s.precio ?? '';
    const marca = document.createElement('span');
    marca.textContent = 'USD';
    precio.onchange = async () => {
      const texto = precio.value.trim();
      const valor = texto === '' ? null : Number(texto);
      if (valor !== null && (!Number.isFinite(valor) || valor < 0)) {
        precio.value = s.precio ?? '';
        return aviso('Precio no válido.');
      }
      precio.disabled = true;
      marca.textContent = 'guardando…';
      const { data, error } = await sb.from('sabores').update({ precio: valor }).eq('id', s.id).select();
      precio.disabled = false;
      if (error || !data.length) {
        precio.value = s.precio ?? '';
        marca.textContent = 'USD';
        return aviso('No se pudo guardar el precio. ' + (error ? error.message : 'Sin permiso.'));
      }
      s.precio = valor;
      marca.textContent = 'USD ✓';
      aviso('');
    };
    precioBox.append(precio, marca);

    fila.append(nombre, precioBox, estadoTxt, interruptor, borrar);
    lista.append(fila);
  }
}

$('#formNuevo').onsubmit = async (e) => {
  e.preventDefault();
  const name = $('#nuevoNombre').value.trim();
  if (!name) return;
  const { error } = await sb.from('sabores').insert({ name, disponible: true });
  if (error) return aviso('No se pudo añadir: ' + error.message);
  $('#nuevoNombre').value = '';
  cargarSabores();
};

// ---------- Precio de mensajería ----------
function avisoPrecio(texto, ok) {
  const p = $('#avisoPrecio');
  p.textContent = texto;
  p.className = ok ? 'nota ok' : 'error';
  p.hidden = !texto;
}

async function cargarPrecio() {
  const { data, error } = await sb.from('ajustes').select('*').eq('id', 1).maybeSingle();
  if (error || !data) return avisoPrecio('No se pudieron leer los ajustes. ' + (error ? error.message : 'Falta la fila de ajustes.'));
  $('#precioKm').value = data.precio_km;
  $('#minimoEnvio').value = data.minimo_envio ?? 0;
  $('#tasaUsd').value = data.tasa_usd ?? '';
  // Si aún no se ha corrido supabase/minimo_envio.sql, la columna no existe
  hayMinimo = 'minimo_envio' in data;
  $('#minimoEnvio').disabled = !hayMinimo;
  avisoPrecio(hayMinimo ? '' : 'Falta correr supabase/minimo_envio.sql para poder guardar el mínimo.');
}
let hayMinimo = false;

$('#formPrecio').onsubmit = async (e) => {
  e.preventDefault();
  const precio = Number($('#precioKm').value);
  const minimo = Number($('#minimoEnvio').value || 0);
  const tasaTexto = $('#tasaUsd').value.trim();
  const tasa = tasaTexto === '' ? null : Number(tasaTexto);
  if (!Number.isFinite(precio) || precio < 0) return avisoPrecio('Escribe un precio por km válido.');
  if (!Number.isFinite(minimo) || minimo < 0) return avisoPrecio('Escribe un mínimo válido (0 = sin mínimo).');
  if (tasa !== null && (!Number.isFinite(tasa) || tasa <= 0)) return avisoPrecio('Escribe una tasa válida (mayor que 0).');
  const cambios = { precio_km: precio, tasa_usd: tasa };
  if (hayMinimo) cambios.minimo_envio = minimo;
  $('#btnPrecio').disabled = true;
  const { data, error } = await sb.from('ajustes').update(cambios).eq('id', 1).select();
  $('#btnPrecio').disabled = false;
  if (error || !data.length) return avisoPrecio('No se pudo guardar. ' + (error ? error.message : 'Sin permiso.'));
  avisoPrecio(
    `Guardado: ${precio} CUP por km` +
    (hayMinimo ? ` · mínimo ${minimo} CUP` : '') +
    (tasa ? ` · 1 USD = ${tasa} CUP.` : ' · sin tasa USD.'),
    true
  );
};

mostrarVista();
