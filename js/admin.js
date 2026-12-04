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
  await sb.auth.signOut();
  mostrarVista();
};

// ---------- Sabores ----------
async function cargarSabores() {
  aviso('');
  const { data, error } = await sb.from('sabores').select('id,name,disponible').order('name');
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

    fila.append(nombre, estadoTxt, interruptor, borrar);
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
  const { data, error } = await sb.from('ajustes').select('precio_km').eq('id', 1).maybeSingle();
  if (error || !data) return avisoPrecio('No se pudo leer el precio. ' + (error ? error.message : 'Falta la fila de ajustes.'));
  $('#precioKm').value = data.precio_km;
  avisoPrecio('');
}

$('#formPrecio').onsubmit = async (e) => {
  e.preventDefault();
  const precio = Number($('#precioKm').value);
  if (!Number.isFinite(precio) || precio < 0) return avisoPrecio('Escribe un precio válido.');
  $('#btnPrecio').disabled = true;
  const { data, error } = await sb.from('ajustes').update({ precio_km: precio }).eq('id', 1).select();
  $('#btnPrecio').disabled = false;
  if (error || !data.length) return avisoPrecio('No se pudo guardar. ' + (error ? error.message : 'Sin permiso.'));
  avisoPrecio(`Guardado: ${precio} CUP por km.`, true);
};

mostrarVista();
