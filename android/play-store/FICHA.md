# Ficha de la Play Store: Anita New Style

Textos listos para copiar en la Play Console (Crecimiento → Presencia en la tienda → Ficha
principal) y la lista de lo que falta para publicar.

## Archivos de esta carpeta

| Archivo | Dónde va en la Play Console |
|---|---|
| `icono-512.png` | Ícono de la app (512 × 512) |
| `grafico-destacado-1024x500.png` | Gráfico de funciones (1024 × 500) |
| `captura-1-inicio.png`, `captura-2-catalogo.png`, `captura-3-producto.png` | Capturas de pantalla del teléfono (1080 × 1920) |

El `.aab` para subir sale de GitHub → Releases → «App Android» (`anita-new-style-X.Y.Z-play-store.aab`).

## Textos

**Nombre de la app** (máx. 30):
```
Anita New Style
```

**Descripción breve** (máx. 80):
```
Moda, carteras y calzado en Huancayo. Compra con Yape o tarjeta desde tu celular.
```

**Descripción completa** (máx. 4000):
```
Anita New Style es tu tienda de moda en Huancayo, ahora en tu celular.

Encuentra carteras, calzado, mochilas y accesorios para toda la familia, con ofertas de temporada y novedades cada semana.

• Explora el catálogo por categoría, color, talla y precio.
• Mira cada producto en detalle, con varias fotos y los colores disponibles.
• Guarda tus favoritos para comprarlos después.
• Paga con Yape o tarjeta de forma segura.
• Elige recojo en tienda o envío a domicilio.
• Sigue tus pedidos desde tu cuenta.
• Escríbenos por WhatsApp si tienes dudas.

Descárgala y lleva Anita New Style contigo.
```

**Categoría:** Compras. **Etiquetas:** Moda, Compras.

**Correo de contacto:** el correo de la tienda (el mismo de la página Contacto).
**Sitio web:** `https://www.anita-new-style.xyz`
**Política de privacidad:** `https://www.anita-new-style.xyz/politica-de-privacidad`

## Lo que falta en la Play Console (lo hace la dueña de la cuenta)

1. **Contenido de la app** (Política → Contenido de la app):
   - Política de privacidad: el enlace de arriba.
   - Acceso a la app: «Toda la funcionalidad está disponible sin restricciones» (se puede mirar
     sin cuenta; para comprar se crea una cuenta gratis).
   - Anuncios: «No, mi app no contiene anuncios».
   - Clasificación del contenido: llenar el cuestionario (tienda, sin violencia ni contenido
     para adultos) → sale «Para todos».
   - Público objetivo: 18 años o más.
   - Seguridad de los datos: recopila nombre, correo, teléfono y dirección (para los pedidos y
     la cuenta), datos cifrados en tránsito, el usuario puede pedir que se borren. Los pagos los
     procesa la pasarela; la app no guarda tarjetas.
2. **Prueba cerrada:** las cuentas de desarrollador personales nuevas deben probar la app con
   **al menos 12 personas durante 14 días** antes de poder publicarla para todos
   (Prueba y lanzamiento → Pruebas → Prueba cerrada). Sirven familiares, amigos o clientes
   frecuentes con cuenta de Gmail.
3. **Segunda huella en assetlinks:** después de subir el primer `.aab`, copiar la huella
   SHA-256 de «Certificado de la clave de firma de apps» (Prueba y lanzamiento → Configuración →
   Integridad de la app → Firma de apps) y agregarla en
   `web/public/.well-known/assetlinks.json`, al lado de la que ya está. Sin ella, la app bajada
   de la Play Store muestra una barra con la dirección arriba.
