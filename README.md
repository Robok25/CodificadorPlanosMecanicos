# Codificador de planos mecánicos

PWA en español para registrar planos y consultar órdenes mediante Google Sheets. Incluye acceso Google, panel de búsqueda, clientes, órdenes PC, usuarios y prioridades.

## Permisos

- **Administrador / Editor** registra clientes y órdenes, aprueba usuarios, asigna planos y prioridades, edita cualquier registro y elimina registros de la vista.
- **Ingeniero mecánico** captura planos a su nombre y edita únicamente los que tiene asignados. Puede consultar los registros del equipo.
- Las verificaciones se realizan en el servidor. El acceso inicial de un ingeniero queda pendiente hasta su aprobación. El correo ADMIN_EMAIL inicia como administrador al entrar por primera vez.
- La eliminación es lógica: la fila permanece en la hoja con deleted=true para recuperación manual. No se conserva un historial completo de revisiones.

## Configuración

1. Crea una hoja de cálculo nueva en Google Sheets. Copia el ID de la URL. Esta aplicación crea las pestañas Usuarios, Clientes, Ordenes y Planos con encabezados propios. El libro anterior requiere migración explícita.
2. En Google Cloud habilita Google Sheets API. Crea una cuenta de servicio y comparte la hoja con el correo de esa cuenta como **Editor**. En producción usa una identidad de servicio adjunta al servidor con Application Default Credentials (ADC). Los usuarios finales inician sesión con Google y no necesitan permisos directos sobre la hoja. Compartirles edición directa permitiría saltarse los permisos de la aplicación.
3. Configura la pantalla de consentimiento y crea un cliente OAuth de tipo aplicación web. Registra el origen JavaScript autorizado, por ejemplo http://localhost:8080 y el dominio HTTPS de producción. Si la aplicación está en pruebas, agrega los usuarios de prueba correspondientes.
4. Copia .env.example a .env y completa las variables. Genera SESSION_SECRET con un generador criptográfico, por ejemplo openssl rand -hex 32. No subas secretos ni credenciales a GitHub.
5. Para desarrollo configura ADC con gcloud auth application-default login usando una identidad con acceso a la hoja y alcance de Sheets. También puedes configurar GOOGLE_APPLICATION_CREDENTIALS con una ruta local fuera del repositorio si tu organización usa claves de servicio.
6. Ejecuta npm install y npm start, cargando las variables de .env con node --env-file=.env server.js. Abre http://localhost:8080. En producción configura APP_ORIGIN con el origen HTTPS exacto y las variables como secretos del entorno.

## Publicación

El Dockerfile permite desplegar en Cloud Run u otro servidor Node 20+. Usa HTTPS, una cuenta de servicio con acceso a la hoja y un único proceso/instancia para serializar las escrituras. Configura máximo una instancia y concurrencia 1 para esta versión. Sheets tiene cuotas y no ofrece transacciones de base de datos. Para mayor escala migra a una base transaccional.

## Uso

El administrador inicia sesión, crea clientes y órdenes PC y aprueba a los ingenieros en Usuarios. Los ingenieros capturan planos. El panel permite buscar por PC, cliente, ingeniero o código, con coincidencias parciales y exactas. La PWA guarda únicamente la interfaz estática en caché. La autenticación y los datos requieren conexión.

## Pruebas

Ejecuta npm test. Las pruebas unitarias verifican permisos y validación. La integración real requiere configurar Google OAuth y una hoja de prueba.
