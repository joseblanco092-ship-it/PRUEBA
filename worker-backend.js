/**
 * Backend seguro para Autocompletar con IA (Cloudflare Worker).
 * Configura OPENAI_API_KEY como secreto y ALLOWED_ORIGIN como el dominio de la app.
 */
const FIELDS = ['servicio','equipo','marca','modelo','serial','bienNacional','fallas','trabajos','estatus','recomendaciones'];
const FIELD_SCHEMA = {
  type: 'object', additionalProperties: false, required: FIELDS,
  properties: {
    servicio: { type: 'string' }, equipo: { type: 'string' }, marca: { type: 'string' },
    modelo: { type: 'string' }, serial: { type: 'string' }, bienNacional: { type: 'string' },
    fallas: { type: 'string' }, trabajos: { type: 'string' },
    estatus: { type: 'string', enum: ['', 'Operativo', 'Operativo con observaciones', 'Fuera de servicio', 'Pendiente por repuestos', 'Pendiente por evaluación técnica'] },
    recomendaciones: { type: 'string' }
  }
};
const INSTRUCTIONS = `Eres un asistente para completar reportes técnicos de mantenimiento de equipos médicos en español. Extrae únicamente datos explícitos del texto y de las fotografías. No inventes ni deduzcas números de serie, bienes nacionales, marcas, modelos, servicios, fallas ni trabajos. Si un dato no aparece o no se lee con claridad, devuelve una cadena vacía. Distingue número de serie de bien nacional. Usa el texto dictado y las imágenes de forma complementaria. Los datos actuales del formulario son contexto: conserva esos valores si la nueva información no los contradice; si hay contradicción, usa el dato más explícito y visible/reciente. No inventes procedimientos médicos ni afirmes pruebas que no se mencionan. Para estatus, usa exactamente una de las opciones permitidas o cadena vacía. En fallas y trabajos, redacta con claridad sin agregar acciones no descritas.`;
function cors(origin, allowed) {
  const permitted = allowed === '*' || origin === allowed;
  return {
    'Access-Control-Allow-Origin': permitted ? (allowed === '*' ? '*' : allowed) : 'null',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin'
  };
}
function json(data, status, headers) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers } });
}
export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = env.ALLOWED_ORIGIN || '';
    const headers = cors(origin, allowed);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return json({ error: 'Método no permitido.' }, 405, headers);
    if (!env.OPENAI_API_KEY) return json({ error: 'El backend no tiene configurada su clave de IA.' }, 503, headers);
    if (allowed && allowed !== '*' && origin !== allowed) return json({ error: 'Origen no autorizado.' }, 403, headers);
    try {
      const body = await request.json();
      const description = typeof body.description === 'string' ? body.description.slice(0, 12000) : '';
      const currentFields = body.currentFields && typeof body.currentFields === 'object' ? body.currentFields : {};
      const images = Array.isArray(body.images) ? body.images.slice(0, 6) : [];
      const content = [{ type: 'input_text', text: `Información dictada/escrita:\n${description || '(No se proporcionó texto)'}\n\nValores que ya están en el formulario (úsalos como contexto, no los borres sin motivo):\n${JSON.stringify(currentFields)}` }];
      for (const image of images) {
        if (!image || typeof image.dataUrl !== 'string' || !/^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(image.dataUrl)) continue;
        if (image.dataUrl.length > 10_000_000) return json({ error: 'Una fotografía es demasiado grande. Redúcela e inténtalo de nuevo.' }, 413, headers);
        content.push({ type: 'input_image', image_url: image.dataUrl, detail: 'high' });
      }
      const aiResponse = await fetch('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: env.OPENAI_MODEL || 'gpt-4o-mini',
          instructions: INSTRUCTIONS,
          input: [{ role: 'user', content }],
          text: { format: { type: 'json_schema', name: 'reporte_mantenimiento', strict: true, schema: FIELD_SCHEMA } },
          max_output_tokens: 1200,
          store: false
        })
      });
      const result = await aiResponse.json();
      if (!aiResponse.ok) return json({ error: result.error?.message || 'El proveedor de IA no pudo procesar la solicitud.' }, 502, headers);
      const outputText = (result.output || []).flatMap(item => item.content || []).find(item => item.type === 'output_text')?.text || result.output_text;
      if (!outputText) return json({ error: 'La IA no devolvió información estructurada.' }, 502, headers);
      const fields = JSON.parse(outputText);
      const clean = {};
      for (const key of FIELDS) clean[key] = typeof fields[key] === 'string' ? fields[key].trim().slice(0, 4000) : '';
      return json({ fields: clean }, 200, headers);
    } catch (error) {
      return json({ error: error.message || 'No se pudo procesar la solicitud.' }, 400, headers);
    }
  }
};
