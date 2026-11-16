# Generador de Reportes Técnicos — Historial en la nube

## Qué incorpora
- Inicio de sesión y registro de cuenta con Supabase Auth.
- Historial cloud privado por usuario.
- Búsqueda por ID, equipo, serial, servicio, marca y modelo.
- Filtros por estatus y rango de fechas.
- Ver detalles y fotografías; editar reportes guardados; eliminar reportes.
- Compartir un reporte histórico por WhatsApp o menú nativo de compartir.
- Fotografías almacenadas en un bucket privado de Supabase.
- Se conservan las funciones existentes de generación, cámara/galería, collage, copia, WhatsApp, tema oscuro y PWA.

## Configuración obligatoria de Supabase
Esta versión del HTML ya contiene el módulo, pero no puede conectarse hasta que se configure tu proyecto cloud.

1. Crea un proyecto en https://supabase.com/.
2. En el panel del proyecto abre **SQL Editor**, crea una consulta nueva y ejecuta todo el archivo `SUPABASE_SETUP.sql`.
3. En **Project Settings > API** copia:
   - Project URL
   - `anon` / publishable public key (nunca uses `service_role` en el navegador).
4. Abre `index.html` y busca:
   `const SUPABASE_URL = 'https://TU-PROYECTO.supabase.co';`
   `const SUPABASE_ANON_KEY = 'TU_CLAVE_PUBLICA_ANON';`
   Sustituye esos dos valores por los de tu proyecto.
5. En Supabase > Authentication > URL Configuration agrega tu URL de GitHub Pages a **Site URL** y **Redirect URLs**, por ejemplo:
   `https://joseblanco092-ship-it.github.io/Reportes/`
6. Sube todos los archivos de esta carpeta a tu repositorio GitHub Pages y abre la página. Crea una cuenta o inicia sesión.

## Importante
- La clave `anon`/publicable está diseñada para usarse en frontend con Row Level Security habilitado. No publiques nunca la clave `service_role`.
- Cada usuario solo puede leer, modificar y eliminar sus propios reportes; las fotos se guardan en almacenamiento privado.
- El historial cloud requiere internet. La generación y las herramientas actuales del reporte siguen disponibles aunque no se haya iniciado sesión, pero no se guardará en el historial cloud hasta iniciar sesión.
- Los reportes creados antes de activar este módulo no se migran automáticamente.
- Las fotos se suben al generar/guardar el reporte. Al editar, las nuevas fotos sustituyen las anteriores.
