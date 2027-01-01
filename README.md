# XT

XT es una aplicación web adaptable para Windows 11 con un espacio personal de tareas, notas y sesiones de enfoque. Está construida como una web estática instalable (PWA) y puede publicarse en GitHub Pages o Azure Static Web Apps.

**[Abrir XT y probar la app →](https://funcion50-eng.github.io/XT/)** · No hace falta instalar nada ni iniciar sesión.

## Funciones iniciales

- Crear, completar, filtrar y eliminar tareas.
- Crear, editar, buscar y eliminar notas.
- Temporizador de enfoque de 15, 25 o 45 minutos.
- Tema claro/oscuro y diseño adaptable.
- Carl, un asistente local para consultar y gestionar tareas y notas; el chat no conserva el historial.
- Almacenamiento local en el navegador y shell básico disponible sin conexión.
- Búsqueda rápida con `Ctrl+K` o `⌘K`; `Ctrl+N` crea una nota.

Los datos se guardan en el navegador del dispositivo. El alojamiento en Azure publica la app, pero no sincroniza los datos entre dispositivos; para eso harían falta autenticación y un servicio de datos en la nube.

## Vista previa

Abre `index.html` en un navegador moderno. Para habilitar el modo PWA y la caché sin conexión, sirve la carpeta por HTTP o HTTPS; los service workers no funcionan al abrir directamente un archivo `file://`.

En VS Code, ejecuta **XT: Ver progreso** desde la paleta de comandos **Tasks: Run Task** para abrir el informe de hitos en el terminal integrado. Los hitos se mantienen en `.vscode/progress.json`.

## Publicación en GitHub Pages

1. En **Settings → Pages**, selecciona **GitHub Actions** como origen de publicación.
2. La rama `main` ejecuta `.github/workflows/github-pages.yml` y publica la app en `https://funcion50-eng.github.io/XT/`.

## Publicación en Azure Static Web Apps

1. Crea un recurso **Azure Static Web App**.
2. Añade `AZURE_STATIC_WEB_APPS_API_TOKEN` en los secretos del repositorio.
3. Ejecuta manualmente el workflow `.github/workflows/azure-static-web-apps.yml`.

El proyecto no necesita paquetes ni compilación.
