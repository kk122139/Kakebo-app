# Despliegue para la evaluación

El despliegue usa bases nuevas para la demo. Render inicia la API pública, Neon guarda los datos de la app y Atlas guarda la auditoría.

1. Crea un proyecto PostgreSQL en Neon. En **Connect**, copia la cadena de conexión con TLS para `DATABASE_URL`.
2. En MongoDB Atlas, crea un clúster Free y un usuario de base de datos con permiso de lectura y escritura sobre `kakebo`. Copia la cadena de **Connect → Drivers** para `MONGODB_URI`. En **Network Access**, autoriza los rangos de salida de la instancia de Render. Se consultan en **Connect → Outbound** en Render.
3. En Render, crea un **Blueprint** desde `kk122139/Kakebo-app`, rama `main`. Introduce las cadenas de Neon y Atlas en los campos de entorno de Render. El Blueprint genera `JWT_SECRET` e instala el esquema antes de iniciar la API.
4. Comprueba que `https://URL-DE-RENDER/health` devuelva `{"ok":true}`.
5. Compila la APK con `EXPO_PUBLIC_API_URL=https://URL-DE-RENDER`, siguiendo [ENTREGA.md](ENTREGA.md). Prueba el registro, presupuesto y gasto desde Android usando datos móviles antes de publicar el instalador.

## Correo de recuperación

Render Free bloquea los puertos SMTP de Gmail. Para habilitar la recuperación por HTTPS, agrega `RESEND_API_KEY` y `PASSWORD_RESET_FROM` en Render con un remitente verificado de Resend. Los valores de conexión y las claves se guardan solo en los paneles de cada servicio.
