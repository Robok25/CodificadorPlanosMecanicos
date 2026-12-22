# Control de Mecánica PI · PWA

Aplicación instalable con React-free JavaScript, Vite y Supabase. El libro original se conserva. La importación inicial es una copia independiente y no sincroniza cambios posteriores.

## Funciones

- Consulta por PC y conjunto, avance por etapa, metas y planos vigentes.
- Captura de piezas y planos con código automático PC-TIPO-CLAVE-ETAPA-REVISIÓN.
- Historial de versiones, asignación y prioridad.
- Proyectos, conjuntos y metas, asignación por plano y biblioteca de vistas.
- Administrador gestiona proyectos, accesos, asignaciones y eliminaciones.
- Ingeniero captura y edita los planos que tiene asignados. Los permisos se aplican en Supabase mediante RLS y funciones SQL.
- La PWA guarda la interfaz estática para instalación. Las operaciones de datos requieren conexión.

## Desarrollo
```sh
cd pwa
npm ci
npm run dev
```
Para compilar, ejecuta `npm run build`. Los archivos finales quedan en `dist`.

## Supabase

El proyecto se configuró con `schema.sql`, `library.sql` y `priority.sql` en ese orden. Estos archivos sirven para reproducir la estructura en un proyecto vacío. No vuelvas a ejecutarlos en un proyecto ya configurado.

La URL y la clave publicable están en `src.js`. Nunca incluyas una clave secreta o service_role en el navegador.

## Primer administrador

1. Abre la aplicación y crea una cuenta por correo o con Google si ya configuraste ese proveedor.
2. Confirma el correo si Supabase lo solicita.
3. Solicita al propietario del proyecto que apruebe esa identidad desde el SQL Editor, usando su UUID real de Authentication → Users:

```sql
update public.profiles set role='admin', approved=true
where id='UUID_DEL_ADMINISTRADOR';
```

A partir de ahí, el administrador aprueba a los demás en Usuarios. Los nombres se administran en Catálogos → Personas, independientemente de los proyectos. Vincula cada persona con una cuenta aprobada para habilitar la edición de sus planos.

## Acceso Google

En Supabase abre Authentication → Providers → Google. Para habilitarlo, configura el cliente OAuth de Google siguiendo la guía oficial de Supabase. La URL de retorno de Google es `https://grhourvigsvchdogyyke.supabase.co/auth/v1/callback`. Guarda el secreto del cliente únicamente en Supabase.

En Authentication → URL Configuration configura Site URL con la dirección final de la PWA y agrega esa dirección a Redirect URLs. Para desarrollo agrega también la URL local.

## GitHub Pages

El flujo `.github/workflows/codificador-pages.yml` compila y publica `pwa/dist`. En Settings → Pages selecciona GitHub Actions como origen. Ejecuta el workflow manualmente desde Actions si aún no está habilitado. Usa la URL HTTPS publicada en la configuración de Supabase.

## Seguridad y operación

No se publican datos privados en GitHub. Las tablas contienen RLS. Las funciones save_drawing y delete_drawing usan permisos elevados internamente y verifican identidad, aprobación y rol. Las alertas del asesor sobre funciones SECURITY DEFINER son esperables para estas dos funciones.

El plan gratuito tiene cuotas y puede pausar proyectos inactivos. Conserva exportaciones periódicas de la base y del Sheets original. Verifica las políticas de tu empresa antes de alojar información de planos en servicios externos.

## Acceso e intercambio

Administradores consultan todos los planos y acceden a Intercambio. Ingenieros y consultores consultan y editan los planos asignados a su cuenta. Los proyectos y conjuntos sirven como catálogo común. Las vistas vinculadas siguen el permiso del plano. Los nombres antiguos sin cuenta asociada requieren asignación administrativa.

Intercambio permite exportar e importar CSV por tipo de datos. En Sheets abre el CSV y, para regresar datos, descarga la pestaña como CSV conservando sus encabezados. La importación omite coincidencias por defecto y no elimina filas ausentes. La opción de sobrescritura permite actualizar coincidencias y sustituir revisiones vigentes. Importa primero proyectos, después conjuntos, planos y vistas. Las vistas requieren el código del plano existente. Se admiten hasta 1,000 filas por lote.

El intercambio es manual. La sincronización automática con Google requiere una integración autorizada adicional. La migración access.sql se aplica después de priority.sql en instalaciones nuevas.

## Catálogo de personas

Aplica team_catalog.sql después de access.sql en instalaciones nuevas. Las personas se seleccionan por plano. Los proyectos no tienen responsables. Vincular una cuenta aprobada habilita el acceso a los planos de esa persona que aún no tienen cuenta vinculada.

## Orden y usuarios

Las tablas se ordenan inicialmente por nombre de proyecto y código. Los botones de los encabezados permiten alternar entre orden ascendente, descendente y predeterminado. La preferencia se guarda por cuenta en este navegador.

Equipos/Ensambles se abre dentro de Proyectos y agrupa los elementos por proyecto. La gestión de personas está en Usuarios. La barra de navegación mantiene visibles la cuenta y el cierre de sesión. Vistas permanece deshabilitada temporalmente y sus datos se conservan. La migración user_directory.sql restringe el acceso a esas tablas y habilita el directorio de correos para administradores.

El nombre visible se edita en Usuarios. El correo se consulta desde Supabase Auth en modo de solo lectura. La identidad de acceso y las asignaciones se vinculan mediante el identificador de la cuenta.

## Administración

Los administradores pueden crear cuentas con contraseña inicial, editar nombre, rol y acceso, y eliminar otras cuentas. Las cuentas creadas por un administrador quedan confirmadas. Comparte la contraseña inicial por un medio seguro. Al eliminar una cuenta se conservan los nombres en los planos y se desvincula la cuenta.

Eliminar un proyecto elimina sus equipos y planos. Eliminar un equipo conserva sus planos sin equipo. El PC de un proyecto existente se mantiene como identificador.

Aplica admin_management.sql después de user_directory.sql en instalaciones nuevas. La función Edge manage-codificador-users, incluida en functions/, requiere verificación JWT y las variables de entorno estándar de Supabase. Las credenciales de servicio permanecen en el servidor.

Asignaciones muestra códigos vigentes y anteriores asociados al nombre. Los totales corresponden a los vigentes y se pueden filtrar por proyecto.

La migración assignment_creator.sql asigna los planos nuevos a la cuenta que los crea. Solo los administradores pueden cambiar la asignación al editar. Las importaciones de planos nuevos se asignan a la cuenta que importa. Los registros existentes se conservan.

## Notificaciones y acceso con Google

La campana de administradores muestra solicitudes de acceso, planos nuevos y cambios de asignación. Se actualiza al abrir la aplicación y cada 30 segundos mientras está visible. Cada administrador administra sus propias notificaciones. Aplica admin_notifications.sql después de las migraciones anteriores en instalaciones nuevas.

Para habilitar Google, configura un cliente OAuth de tipo aplicación web en Google Cloud. El URI de redirección autorizado es https://grhourvigsvchdogyyke.supabase.co/auth/v1/callback . En Supabase, Authentication > Providers > Google, habilita el proveedor e introduce el ID y secreto del cliente. En URL Configuration configura Site URL y Redirect URLs con https://robok25.github.io/CodificadorPlanosMecanicos/ . Mantén el secreto exclusivamente en Supabase. Si la pantalla de consentimiento está en pruebas, agrega los usuarios de prueba autorizados.
