# Delta for autenticacion-roles

## MODIFIED Requirements

### Requirement: Autorización con verificación de nivel y ámbito
Cada endpoint protegido SHALL verificar sesión válida, nivel mínimo requerido y ámbito de acceso (escuela/región según el rol). La verificación SHALL ejecutarse en el servidor en cada petición. Al autorizar contra una `escuelaId`, el sistema SHALL resolver la región de esa escuela: un Admin País (nivel 1) SHALL quedar autorizado sin restricción; un Admin Regional (nivel 2) SHALL quedar autorizado solo cuando la región de la escuela coincida con su `regionId`; un Admin Escuela o Staff (niveles 3 y 4) SHALL quedar autorizado solo cuando la `escuelaId` coincida con la de su sesión. El registro de actas y de escaneos (`POST /api/actas`, `POST /api/escaneos`) SHALL permitir nivel mínimo 4 (Staff), aplicando la misma verificación de ámbito al `escuelaId` de la petición.
(Previously: la coincidencia de escuela se omitía para nivel ≤ 2, por lo que un Admin Regional podía operar sobre escuelas de otras regiones)

#### Scenario: Verificación de ámbito por escuela
- **WHEN** un Admin Escuela de escuela_id=5 intenta acceder a datos de escuela_id=10
- **THEN** la verificación de ámbito retorna no autorizado

#### Scenario: Admin Regional accede a escuelas de su región
- **WHEN** un Admin Regional de region_id=2 intenta acceder a una escuela de region_id=2
- **THEN** la verificación de ámbito retorna autorizado

#### Scenario: Admin Regional no accede a escuelas de otra región
- **WHEN** un Admin Regional de region_id=2 intenta acceder a una escuela de region_id=3
- **THEN** la verificación de ámbito retorna no autorizado

#### Scenario: Admin Regional no puede registrar un acta en otra región
- **WHEN** un Admin Regional de region_id=2 envía `POST /api/actas` con un `escuelaId` de una escuela de region_id=3
- **THEN** la petición responde `403` y no se crea el acta

#### Scenario: Admin País accede a cualquier escuela
- **WHEN** un Admin País intenta acceder a una escuela de cualquier región
- **THEN** la verificación de ámbito retorna autorizado

#### Scenario: Staff registra un acta en su propia escuela
- **WHEN** un Staff (nivel 4) de escuela_id=5 envía `POST /api/actas` con `escuelaId: 5`
- **THEN** la petición se autoriza y el acta se crea

#### Scenario: Staff no puede registrar un acta en otra escuela
- **WHEN** un Staff (nivel 4) de escuela_id=5 envía `POST /api/actas` con `escuelaId: 10`
- **THEN** la petición responde `403` y no se crea el acta

#### Scenario: Staff registra un escaneo en su propia escuela
- **WHEN** un Staff (nivel 4) de escuela_id=5 envía `POST /api/escaneos` con `escuelaId: 5`
- **THEN** la petición se autoriza y se prepara la subida

#### Scenario: Staff no puede registrar un escaneo en otra escuela
- **WHEN** un Staff (nivel 4) de escuela_id=5 envía `POST /api/escaneos` con `escuelaId: 10`
- **THEN** la petición responde `403` y no se crea el escaneo

### Requirement: Rate limiting en login para mitigar fuerza bruta
El inicio de sesión SHALL tener un rate limiter en memoria con ventana deslizante, configurable via `LOGIN_RATE_LIMIT_MAX` (default 5 intentos por minuto por IP). Al exceder el límite SHALL rechazar el ingreso con un código que indique los segundos de espera, y la pantalla SHALL mostrarlos. NextAuth no permite responder `429` desde `authorize`, por lo que la espera viaja en el código del error.

#### Scenario: El ingreso bloqueado indica cuánto esperar
- **WHEN** una IP excede `LOGIN_RATE_LIMIT_MAX` intentos en un minuto
- **THEN** la pantalla muestra "Demasiados intentos. Intente de nuevo en N segundos."

## ADDED Requirements

### Requirement: Una cuenta desactivada pierde el acceso de inmediato
El servidor SHALL comprobar en cada petición que la cuenta de la sesión siga activa. Una sesión de una cuenta desactivada SHALL tratarse como inexistente.

#### Scenario: Sesión abierta de una cuenta desactivada
- **GIVEN** un usuario con sesión abierta cuya cuenta se desactiva
- **WHEN** envía cualquier petición a la API
- **THEN** la respuesta tiene código `401` y no se lee ni se escribe nada

### Requirement: La API responde 401 cuando la sesión venció
Las rutas `/api/` sin sesión SHALL responder `401` con un mensaje en JSON y NO SHALL redirigir a la página de ingreso, para que la pantalla no confunda la redirección con un guardado exitoso. Las páginas SHALL seguir redirigiendo a `/iniciar-sesion`.

#### Scenario: Guardar con la sesión vencida
- **WHEN** se envía una escritura a la API sin sesión válida
- **THEN** la respuesta tiene código `401` y la pantalla avisa que el cambio no se guardó

### Requirement: El correo de ingreso no distingue mayúsculas
La búsqueda de cuentas por correo SHALL ignorar mayúsculas y los espacios al inicio y al final.

#### Scenario: Ingreso con el correo en mayúsculas
- **WHEN** una cuenta `admin@escuela.local` ingresa como `Admin@Escuela.local` con su contraseña correcta
- **THEN** el ingreso es exitoso
