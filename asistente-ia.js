/* Asistente IA independiente: no interviene en cámara, collage ni flujo de WhatsApp. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const FIELD_MAP = [
    ['servicio', 'Servicio'], ['equipo', 'Equipo médico'], ['marca', 'Marca'],
    ['modelo', 'Modelo'], ['serial', 'Serial'], ['bienNacional', 'Bien Nacional'],
    ['fallas', 'Fallas reportadas'], ['trabajos', 'Trabajos realizados'],
    ['estatus', 'Estatus del equipo'], ['recomendaciones', 'Observaciones / recomendaciones']
  ];
  const MAX_IMAGES = 6;
  const MAX_IMAGE_BYTES = 7 * 1024 * 1024;
  let selectedImages = [];
  let recognition = null;
  let listening = false;
  let pendingResult = null;

  function status(message) { $('aiStatus').textContent = message || ''; }
  function openModal() {
    $('aiModal').classList.add('open');
    $('aiModal').setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }
  function closeModal() {
    stopVoice();
    $('aiModal').classList.remove('open');
    $('aiModal').setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }
  function renderFiles() {
    const target = $('aiFileList');
    target.replaceChildren();
    selectedImages.forEach((file, index) => {
      const chip = document.createElement('span');
      chip.className = 'ai-file-chip';
      chip.textContent = `${file.name || `Imagen ${index + 1}`} · ${(file.size / 1024 / 1024).toFixed(1)} MB`;
      target.appendChild(chip);
    });
    $('aiFileCount').textContent = selectedImages.length ? `${selectedImages.length} imagen(es) agregada(s).` : 'Todavía no has agregado fotografías.';
  }
  function addImages(files) {
    const incoming = Array.from(files || []).filter(f => f.type && f.type.startsWith('image/'));
    for (const file of incoming) {
      if (selectedImages.length >= MAX_IMAGES) { status(`Puedes agregar hasta ${MAX_IMAGES} fotografías por análisis.`); break; }
      if (file.size > MAX_IMAGE_BYTES) { status(`La imagen «${file.name}» supera 7 MB. Elige una versión más ligera.`); continue; }
      selectedImages.push(file);
    }
    renderFiles();
  }
  function fileToDataURL(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error(`No se pudo leer ${file.name || 'una imagen'}.`));
      reader.readAsDataURL(file);
    });
  }
  function startVoice() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      status('Este navegador no ofrece dictado por voz integrado. Puedes dictar con el micrófono del teclado del teléfono.');
      return;
    }
    if (listening) { stopVoice(); return; }
    recognition = new SpeechRecognition();
    recognition.lang = 'es-ES';
    recognition.continuous = true;
    recognition.interimResults = true;
    const baseText = $('aiDescription').value.trim();
    let finalTranscript = '';
    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const phrase = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalTranscript += phrase + ' ';
        else interim += phrase;
      }
      $('aiDescription').value = [baseText, finalTranscript.trim(), interim ? `[${interim}]` : ''].filter(Boolean).join(' ');
    };
    recognition.onerror = (event) => status(`No se pudo continuar el dictado (${event.error}).`);
    recognition.onend = () => {
      listening = false;
      $('aiVoiceBtn').classList.remove('recording');
      $('aiVoiceBtn').textContent = '🎙️ Hablar';
      const cleaned = $('aiDescription').value.replace(/\s*\[[^\]]*\]\s*$/, '').trim();
      $('aiDescription').value = cleaned;
    };
    try {
      recognition.start();
      listening = true;
      $('aiVoiceBtn').classList.add('recording');
      $('aiVoiceBtn').textContent = '⏹ Detener dictado';
      status('Te estoy escuchando. Cuando termines, pulsa «Detener dictado».');
    } catch (error) { status('No se pudo iniciar el micrófono. Revisa los permisos del navegador.'); }
  }
  function stopVoice() {
    if (recognition && listening) { try { recognition.stop(); } catch (_) {} }
    listening = false;
    if ($('aiVoiceBtn')) {
      $('aiVoiceBtn').classList.remove('recording');
      $('aiVoiceBtn').textContent = '🎙️ Hablar';
    }
  }
  function getCurrentFields() {
    const fields = {};
    FIELD_MAP.forEach(([id]) => { const el = $(id); if (el) fields[id] = el.value || ''; });
    return fields;
  }
  function renderResults(data) {
    pendingResult = data;
    const list = $('aiResultList');
    list.replaceChildren();
    let count = 0;
    FIELD_MAP.forEach(([id, label]) => {
      const value = typeof data[id] === 'string' ? data[id].trim() : '';
      if (!value) return;
      count++;
      const row = document.createElement('label');
      row.className = 'ai-field';
      const check = document.createElement('input');
      check.type = 'checkbox';
      check.dataset.field = id;
      check.checked = true;
      const content = document.createElement('span');
      const title = document.createElement('strong');
      title.textContent = label;
      const text = document.createElement('span');
      text.textContent = value;
      content.append(title, text);
      row.append(check, content);
      list.appendChild(row);
    });
    $('aiResults').style.display = 'block';
    $('aiResultSummary').textContent = count ? `${count} campo(s) reconocido(s). Marca los que quieras incorporar al reporte.` : 'No se reconocieron datos suficientes. Prueba con más detalles o fotografías más nítidas.';
    $('aiApplyBtn').disabled = count === 0;
  }
  async function analyze() {
    const endpoint = String(window.CHET_AI_API_URL || '').trim();
    if (!endpoint) {
      status('Falta configurar el servicio seguro de IA. No se debe colocar una clave de OpenAI en esta página. Revisa backend/INSTRUCCIONES.txt.');
      return;
    }
    const description = $('aiDescription').value.trim();
    if (!description && !selectedImages.length) { status('Escribe o dicta información, o agrega al menos una fotografía.'); return; }
    if (!/^https:\/\//i.test(endpoint)) { status('La dirección del servicio IA debe comenzar por https://'); return; }
    const button = $('aiAnalyzeBtn');
    button.disabled = true;
    $('aiResults').style.display = 'none';
    status('Preparando fotografías y analizando la información…');
    try {
      const images = await Promise.all(selectedImages.map(async file => ({ name: file.name, dataUrl: await fileToDataURL(file) })));
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description, currentFields: getCurrentFields(), images })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || `El servicio respondió con error ${response.status}.`);
      if (!payload.fields || typeof payload.fields !== 'object') throw new Error('La respuesta del servicio no tiene el formato esperado.');
      renderResults(payload.fields);
      status('Análisis terminado. Revisa los resultados antes de aplicarlos.');
    } catch (error) {
      status(error.message || 'No se pudo completar el análisis. Comprueba tu conexión e inténtalo de nuevo.');
    } finally { button.disabled = false; }
  }
  function applyResults() {
    if (!pendingResult) return;
    let applied = 0;
    document.querySelectorAll('#aiResultList input[type="checkbox"]:checked').forEach(check => {
      const id = check.dataset.field;
      const field = $(id);
      const value = pendingResult[id];
      if (!field || typeof value !== 'string' || !value.trim()) return;
      if (id === 'estatus') {
        const option = Array.from(field.options).find(item => item.value.toLowerCase() === value.trim().toLowerCase());
        if (option) field.value = option.value;
        else return;
      } else field.value = value.trim();
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
      applied++;
    });
    if (applied) {
      if (typeof window.showToast === 'function') window.showToast(`${applied} campo(s) incorporado(s). Revisa el reporte antes de compartirlo.`);
      status(`${applied} campo(s) incorporado(s) al formulario.`);
      closeModal();
    } else status('No se aplicaron campos. Revisa las selecciones o el estatus reconocido.');
  }
  function resetAssistant() {
    stopVoice();
    selectedImages = [];
    pendingResult = null;
    $('aiDescription').value = '';
    $('aiCameraInput').value = '';
    $('aiGalleryInput').value = '';
    $('aiResults').style.display = 'none';
    renderFiles();
    status('');
  }

  document.addEventListener('DOMContentLoaded', () => {
    $('btnAutocompletarIA').addEventListener('click', openModal);
    $('aiClose').addEventListener('click', closeModal);
    $('aiCancel').addEventListener('click', closeModal);
    $('aiModal').addEventListener('click', event => { if (event.target === $('aiModal')) closeModal(); });
    $('aiCameraInput').addEventListener('change', event => { addImages(event.target.files); event.target.value = ''; });
    $('aiGalleryInput').addEventListener('change', event => { addImages(event.target.files); event.target.value = ''; });
    $('aiVoiceBtn').addEventListener('click', startVoice);
    $('aiAnalyzeBtn').addEventListener('click', analyze);
    $('aiApplyBtn').addEventListener('click', applyResults);
    $('aiClearBtn').addEventListener('click', resetAssistant);
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && $('aiModal').classList.contains('open')) closeModal(); });
    renderFiles();
  });
})();
