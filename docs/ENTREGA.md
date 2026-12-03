# Entrega de Kakebo

## Base de datos

El [archivo Compose](../docker-compose.yml) inicia PostgreSQL 16 y MongoDB 7. PostgreSQL guarda cuentas, presupuestos, gastos, metas y cierres. MongoDB guarda eventos de auditoría y su colección se crea al procesar los primeros eventos.

El [esquema de PostgreSQL](../apps/api/src/schema.sql) sirve para instalaciones nuevas y actualizaciones locales. El paquete de base de datos contiene la estructura, sin registros de usuarios ni credenciales de las cuentas.

Desde la raíz del repositorio, con Node.js, npm y Docker Desktop instalados:

```powershell
npm ci
Copy-Item apps/api/.env.example apps/api/.env
docker compose up -d --wait
```

Configura `JWT_SECRET` en `apps/api/.env` con un valor aleatorio de al menos 32 caracteres. Si ese archivo ya existe, conserva sus valores. El envío de recuperación requiere las variables de Gmail descritas en el [README](../README.md).

```powershell
npm run db:migrate -w apps/api
npm run api
```

La API escucha en el puerto 3000. Desde el PC puedes comprobar que responde en `http://localhost:3000/health`.

## APK de demostración

La APK para Android ARM64 contiene el código compilado y se instala sin Expo Go. Usa una firma de desarrollo para la evaluación.

La compilación de entrega usa `http://192.168.1.5:3000`. Para probarla, mantén la API y Docker activos en el PC con esa IP y conecta el teléfono a la misma red. Puedes compilar con la URL de otro equipo.

Para compilar con otra URL, modifica `EXPO_PUBLIC_API_URL` en `apps/mobile/.env` o como variable de entorno. Con JDK 17 y el SDK de Android instalados, ejecuta desde `apps/mobile`:

```powershell
npx expo prebuild --platform android --no-install
Set-Location android
.\gradlew.bat :app:assembleRelease -PreactNativeArchitectures=arm64-v8a
```

El resultado queda en `apps/mobile/android/app/build/outputs/apk/release/app-release.apk`.
