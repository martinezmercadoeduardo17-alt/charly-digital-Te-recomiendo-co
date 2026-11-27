# CHarly Digital — versión inicial

Aplicación web de lealtad para Vulcanizadora Charly. Incluye registro, acceso, tarjeta de cuatro sellos, panel administrativo, premios y apertura de WhatsApp con mensaje preparado.

## 1. Qué necesitas
- Una cuenta gratuita de Supabase: https://supabase.com/
- Una cuenta de GitHub para publicar gratis con GitHub Pages.
- Un correo de administración.
- No necesitas Node.js para esta versión: es HTML/CSS/JavaScript estático.

## 2. Crear la base de datos
1. Crea un proyecto en Supabase.
2. Entra a **SQL Editor**.
3. Abre `supabase_schema.sql`, copia todo y ejecútalo.
4. En **Authentication > Providers > Email**, deja habilitado Email. Para pruebas puedes desactivar temporalmente la confirmación de correo; antes de abrir al público, es preferible mantenerla activa.
5. En **Project Settings > API**, copia Project URL y la clave pública `anon` o `publishable`.
6. Abre `config.js` y reemplaza los dos valores `PEGA_AQUI...`.

**Nunca pegues la clave `service_role` en config.js ni en archivos públicos.**

## 3. Crear tu cuenta de administrador
1. Abre la app ya conectada y regístrate con tu correo y celular.
2. Confirma el correo si Supabase lo solicita.
3. En Supabase abre **Authentication > Users** y localiza tu usuario.
4. Edita sus `app_metadata` y agrega:
   ```json
   {"role":"admin"}
   ```
5. Guarda, cierra sesión en la app y vuelve a entrar. La cuenta tendrá acceso al panel privado.

No asignes el rol admin a clientes. El rol se configura en `app_metadata`, no en `user_metadata`, porque el cliente no debe poder editarlo.

## 4. Publicar gratis con GitHub Pages
1. Crea un repositorio privado o público en GitHub. Si el repositorio es público, recuerda que `config.js` y la clave anon son visibles; esto es normal siempre que RLS esté bien configurado.
2. Sube `index.html`, `styles.css`, `app.js` y `config.js`.
3. En Settings > Pages selecciona la rama principal y la carpeta raíz.
4. GitHub te dará una dirección `https://...github.io/...`.
5. Abre esa dirección e inicia sesión como administrador. El panel genera un QR con la URL pública.
6. Imprime el QR y pruébalo desde otro teléfono antes de pegarlo en el local.

## 5. Cómo se usa
- Cliente: crea cuenta con nombre, celular, correo y contraseña. Acepta el consentimiento de WhatsApp.
- Administrador: busca al cliente, selecciona todos los servicios realizados en esa visita y registra **un solo sello**.
- Servicios que cuentan: rotación, parche, inyección, cambio de llanta, compra de llanta y sellado.
- No cuentan: inflado de aire o revisión de presión.
- Al cuarto sello se crea un folio único y la tarjeta comienza un nuevo ciclo de cuatro sellos.
- El panel permite marcar el premio como canjeado.
- El botón de WhatsApp abre la conversación con el mensaje listo; el administrador confirma el envío. No se envía solo ni requiere API de pago.

## 6. Premio configurado
Un sushi o ramen acompañado de una soda en Drive Back Coffee, primera sucursal. Confirma con el negocio aliado disponibilidad, condiciones, vigencia y forma de canje antes de anunciarlo públicamente.

## 7. Antes de usar con clientes reales
- Completa y publica un aviso de privacidad con responsable, finalidades, derechos ARCO y medio de contacto.
- Prueba el flujo de registro, confirmación de correo, login, sellos, cuarto sello, folio y canje.
- Protege tu cuenta de Supabase con contraseña fuerte y doble factor si está disponible.
- Revisa los límites vigentes del plan gratuito de Supabase y GitHub Pages. Los planes gratuitos pueden cambiar y tienen cuotas.
- La clave anon/publicable se puede incluir en el frontend; la seguridad depende de las políticas RLS y funciones SQL. No publiques nunca una clave `service_role`.
- Esta versión no valida que una persona esté físicamente en el local: el administrador debe comprobar el servicio y registrar la visita.

## Archivos
- `index.html`: pantallas y estructura.
- `styles.css`: diseño adaptable a celular.
- `app.js`: registro, acceso, tarjeta, administración y WhatsApp.
- `config.js`: conexión pública a Supabase.
- `supabase_schema.sql`: tablas, permisos, trigger y funciones seguras.
