# Evaluación de WebAuthn para CAPO

Estado: evaluado, **sin activar ni registrar credenciales**. La firma dibujada sigue disponible y no cambia de significado. No se guardan imágenes de huellas, plantillas ni otros datos biométricos.

WebAuthn puede acreditar el uso de una credencial registrada para una identidad. La verificación del usuario ocurre en el autenticador: puede utilizar huella, rostro o PIN. CAPO recibe una respuesta verificable y la clave pública, no la huella. No se debe presentar la función como garantía de que se utilizó específicamente una huella. [W3C, privacidad biométrica](https://www.w3.org/TR/webauthn-3/#sctn-biometric-privacy); [MDN, Web Authentication API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Authentication_API).

## Identidades y dispositivo compartido

El auditor se autenticaría con su cuenta y su credencial. El responsable requiere una identidad propia previamente verificada por la empresa y una credencial vinculada exclusivamente a esa identidad. La cuenta del auditor no puede registrar una credencial como si perteneciera al encargado ni convertir su propia autenticación en conformidad del responsable.

Si utilizan el mismo celular del auditor, una huella o PIN aceptado por ese teléfono solo permite usar la credencial seleccionada: no demuestra que quien tocó el sensor sea el responsable indicado en la auditoría. Tampoco basta con cambiar el nombre escrito en el formulario. Un autenticador compartido con varias huellas o un PIN compartido no separa identidades por sí solo.

Antes de implementar se debe elegir y aprobar el proceso de identificación del responsable. La opción propuesta es una cuenta propia verificada y una passkey bajo su control, usando su teléfono mediante autenticación entre dispositivos o un autenticador personal. Si solo hay un dispositivo compartido sin credenciales personales separadas, conservar firma manual y aclaración del responsable, identificando al auditor como recolector. No marcar esa firma como autenticación biométrica del responsable. No se exige comprar dispositivos ni contratar servicios.

## Condiciones técnicas para una futura implementación

- Registro solo después de verificar la identidad correspondiente, con alta, revocación y recuperación de credenciales auditables.
- Desafíos del servidor de un solo uso y vencimiento breve, ligados al proyecto CAPO, auditoría, revisión/contenido, sector o visita y papel del firmante. Verificar origen HTTPS, RP ID, desafío, credencial e identidad en servidor con una biblioteca establecida.
- Separar la sesión que carga la auditoría de la identidad que presta conformidad. Los permisos de sucursal siguen aplicándose en servidor; autenticarse no concede más sucursales.
- El enlace actual usa el origen `https://aliasjohel.github.io`; WebAuthn se vincula a un RP ID, no a una carpeta de GitHub Pages. Antes del alta definitiva hay que evaluar ese origen compartido y la continuidad del RP ID, sin cambiar ahora el enlace ni tocar otros proyectos.
- La validación definitiva exige conexión al servidor. Offline se conserva la firma dibujada y se informa que la autenticación adicional está pendiente, sin simular una verificación.
- Probar con Android y PC físicos, dos personas, credenciales diferentes, cancelación, PIN alternativo, revocación y recuperación. Las pruebas de navegador emulado no sustituyen esta aceptación.

No se desplegaron endpoints WebAuthn, no se modificó Auth para habilitar biometría y no se añadieron dependencias o servicios pagos.
