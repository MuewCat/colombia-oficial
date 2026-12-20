# Colombia Oficial

Web y canal de Telegram que reúnen lo que publican las entidades del Estado
colombiano en sus canales oficiales.

Funciona sin servidor: una GitHub Action revisa las fuentes varias veces al día,
envía lo nuevo al canal de Telegram y regenera la web estática en GitHub Pages.
No hay nada que mantener encendido ni que pagar.

## Cómo funciona

```
cada pasada (GitHub Actions)
  ├─ arranca RSSHub dentro de la propia Action (sin servidor propio)
  ├─ lee webs, YouTube, X y TikTok de 61 entidades
  ├─ descarta notificaciones a particulares, PQRS y banners
  ├─ limpia los textos y separa noticias de boletines y documentos
  ├─ une el mismo mensaje publicado en varias redes
  ├─ envía lo nuevo al canal de Telegram (si está configurado)
  ├─ guarda el estado (rama `datos`, un solo commit que se reemplaza)
  └─ publica la web en GitHub Pages
```

La primera vez que se lee cada fuente, su historial se guarda sin notificar.
Desde ahí solo lo nuevo llega a Telegram.

## Activar el canal de Telegram

1. Habla con [@BotFather](https://t.me/BotFather), usa `/newbot` y copia el token.
2. Crea un canal público y agrega al bot como **administrador**.
3. En el repositorio: **Settings → Secrets and variables → Actions**
   - pestaña *Secrets*: `TELEGRAM_TOKEN` = el token
   - pestaña *Variables*: `TELEGRAM_CANAL` = `@nombre_del_canal`
4. **Actions → Monitor → Run workflow** para probar.

La web mostrará el botón "Seguir en Telegram" automáticamente.

## Qué se monitorea

`entidades.json` lista las entidades (Presidencia, ministerios, Congreso, altas
cortes, Fiscalía, órganos de control, Registraduría, Fuerza Pública,
superintendencias, etc.). `npm run descubrir` visita la web oficial de cada una,
extrae sus cuentas oficiales y feeds RSS, y los guarda en `fuentes.json`
(editable a mano).

| Red | Cómo se lee | Estado |
|---|---|---|
| Sitios web (.gov.co) | RSS de la entidad o, si no tiene, su listado de noticias (`paginas`, `sharepoint` u `oracle` en `fuentes.json`) | Activo |
| YouTube | Feed RSS público del canal | Activo |
| Telegram | Vista pública `t.me/s/<canal>` | Activo si la entidad tiene canal |
| X, TikTok | RSSHub, sin cuenta ni contraseña | Activo |
| Facebook | RSSHub | Funciona en local; bloquea a los servidores de GitHub, así que allí queda como enlace |

### Redes sociales con RSSHub

[RSSHub](https://docs.rsshub.app) lee las páginas públicas de cada red y las
convierte en RSS. El workflow lo arranca en cada pasada, así que no hay que
alojarlo. Cada cuenta se consulta como mucho una vez cada 50 minutos
(`PUENTE_CADA_MIN`), y las que fallan seguido se reintentan cada vez menos.

Las redes cambian a menudo y pueden bloquear la lectura. Si pasa, esa red
aparece "con errores" en **Fuentes** y el resto sigue funcionando. Para
desactivar una: variable `PUENTE_X=no` (o `PUENTE_FACEBOOK`, `PUENTE_TIKTOK`).

Como alternativa de pago, `X_BEARER_TOKEN` usa la API oficial de X (unos
0,005 USD por post, con tope mensual en `X_LIMITE_MENSUAL`).

### Ajustar qué se muestra

- `src/temas.js`: palabras que definen cada tema (Empleo, Subsidios, Alertas...).
- `src/limpieza.js`: qué se descarta y qué cuenta como documento.

## En local

Requiere Node.js 22.5 o superior.

```bash
npm install
npm test        # pruebas
npm run ciclo   # una pasada: lee fuentes y genera dist/
npm run ver     # http://localhost:3000
```

## Límites conocidos

- Cada pasada deja programada la siguiente con el workflow **Reloj**, que espera
  30 minutos. Necesita el entorno `espera` con ese temporizador (Settings >
  Environments > Wait timer). Para detenerlo todo, desactiva Reloj y Monitor en
  Actions.
- GitHub ejecuta los cron "lo mejor que puede": se piden dos pasadas por hora,
  pero en la práctica puede haber varias horas entre una y otra.
- GitHub Pages en repositorios privados requiere un plan de pago.
- En repositorios públicos, GitHub pausa los workflows programados tras 60 días
  sin actividad en el repositorio. Si pasa, se reactiva desde la pestaña Actions.
- Algunos sitios .gov.co bloquean conexiones desde fuera de Colombia o tienen
  certificados mal configurados; aparecen como "con errores" en **Fuentes**.
