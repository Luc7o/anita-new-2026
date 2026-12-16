# App de la tienda para la Play Store

Abre https://www.anita-new-style.xyz a pantalla completa con Chrome (Trusted Web Activity).
Lo que se ve es la página: los cambios en la tienda llegan a la app sin publicar versión nueva.

## Armar el paquete

Requiere Android Studio instalado (usa su Java y su SDK).

```
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
cd android
.\gradlew.bat bundleRelease
```

Sale en `app/build/outputs/bundle/release/app-release.aab`: ese archivo se sube a la Play Console.

Para una versión nueva (solo si cambia el ícono, el nombre o algo de esta carpeta):
subir `versionCode` en 1 en `app/build.gradle.kts`.

## Armado automático en GitHub

Cada vez que cambia algo en `android/` en main, GitHub arma la app y la deja en
**Releases → «App Android»**: el `.apk` para instalar directo en el celular y el `.aab` para
la Play Store. También se puede correr a mano: Actions → «App Android» → Run workflow.

Necesita dos secretos en GitHub → Settings → Secrets and variables → Actions:
`ANDROID_FIRMA_JKS` (la llave en base64) y `ANDROID_FIRMA_CLAVE` (su clave). Los dos textos
están listos en `firma/PEGAR-EN-*.txt`.

## La llave de firma

`firma/` (no está en el repositorio) guarda la llave de subida y su clave.
Guarda una copia de esa carpeta en un lugar seguro: sin ella no se pueden subir versiones nuevas
(Google permite cambiarla, pero hay que pedirlo y esperar).

## El enlace con la página

`web/public/.well-known/assetlinks.json` prueba que la app y la página son del mismo dueño.
Si falta o no coincide, la app muestra una barra con la dirección arriba.
Lleva dos huellas: la de la llave de subida y la que da Google al firmar
(Play Console → Prueba y lanzamiento → Configuración → Integridad de la app → Firma de apps).

## Imágenes para la ficha

`play-store/`: ícono 512×512, gráfico destacado 1024×500 y tres capturas del celular
(1080×1920). Los textos de la ficha y lo que falta configurar en la Play Console están en
`play-store/FICHA.md`.

## La app del panel

La del panel admin (ventas presenciales) está aparte, en `android-panel/`: no va a la Play
Store, se instala con el APK de GitHub → Releases → «App Panel».
