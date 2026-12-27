# Delta for almacenamiento-r2

## ADDED Requirements

### Requirement: Un folio digitalizado no se sobrescribe
`POST /api/escaneos` SHALL responder `409` cuando el folio ya tiene un archivo almacenado, sin emitir una URL de subida. Un folio registrado cuyo archivo no existe SHALL poder subirse de nuevo.

#### Scenario: Subir un folio repetido
- **GIVEN** un folio con su imagen almacenada
- **WHEN** se solicita subir otra imagen para la misma escuela, tomo y folio
- **THEN** la respuesta tiene código `409` y la imagen original no cambia

### Requirement: El escaneo se registra cuando el archivo ya llegó
`POST /api/escaneos` SHALL devolver solo la URL de subida. `POST /api/escaneos/confirmar` SHALL comprobar que el archivo exista en el almacenamiento antes de crear el registro y su auditoría.

#### Scenario: La subida se interrumpe
- **WHEN** se prepara una subida y el archivo nunca llega
- **THEN** el folio no aparece en el tomo y se puede volver a intentar

#### Scenario: Confirmar sin archivo
- **WHEN** se confirma una subida cuyo archivo no existe
- **THEN** la respuesta tiene código `400` y no se crea el registro
