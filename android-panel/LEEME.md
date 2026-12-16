# App del panel admin (ventas presenciales)

Abre https://admin.anita-new-style.xyz a pantalla completa con Chrome (Trusted Web Activity),
para usar el panel en la tablet o el celular de la tienda. **No va a la Play Store.**
Lo que se ve es el panel: los cambios del panel llegan a la app sin instalar nada nuevo.

## Descargar e instalar

GitHub → Releases → **«App Panel»** → `anita-panel-X.Y.Z.apk`. En la tablet:
1. Abrir esa página en Chrome y tocar el `.apk`.
2. Permitir «instalar apps de origen desconocido» para Chrome cuando lo pida.
3. Aparece como **Anita Panel** (ícono con la franja «PANEL»). La pantalla gira libre.

## Armado automático

Cada cambio en `android-panel/` en main lo arma GitHub (`.github/workflows/app-panel.yml`)
con la misma llave de la tienda (secretos `ANDROID_FIRMA_JKS` y `ANDROID_FIRMA_CLAVE`).
También a mano: Actions → «App Panel» → Run workflow.

Para que la tablet acepte una actualización, subir `versionCode` (y `versionName`) en
`app/build.gradle.kts`.

## Armar en la computadora

Requiere Android Studio y la carpeta `android/firma` (la llave de la tienda).

```
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
cd android-panel
.\gradlew.bat assembleRelease
```

Sale en `app/build/outputs/apk/release/app-release.apk`.

## El enlace con el panel

`frontend/public/.well-known/assetlinks.json` prueba que la app y el panel son del mismo dueño.
Si falta o no coincide, la app muestra una barra con la dirección arriba (igual funciona).
