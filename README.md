# ChucoSV · Cazadores de Estafas

ChucoSV es un juego cooperativo para celular que enseña a reconocer estafas digitales en El Salvador. En el mapa aparece un jefe cerca de tu ubicación. Para derrotarlo, leés un mensaje simulado, identificás las señales de engaño y atacás junto a otros cazadores. Al terminar, podés compartir con tu familia lo que aprendiste.

La idea del proyecto para el Supabase Buildathon es convertir una decisión cotidiana en algo que se pueda practicar. Por ejemplo, en una venta de Marketplace, el comprador te manda una captura de una transferencia y te apura para que entregués el celular. Reconocer la presión y cuestionar el comprobante debilita al jefe. La lección sirve también fuera del juego: antes de entregar el producto, verificá el depósito en tu propia cuenta.

## Cómo se juega

1. **Ubicate en el mapa.** Usá el GPS o activá el modo demo para saltar entre Metrocentro, UES, UCA, UDB, Escalón y Salvador del Mundo. Si al iniciar el juego no consigue tu ubicación, la demo arranca en Metrocentro.
2. **Entrá al combate.** Tocá el marcador del jefe o el botón **ATACAR**. La amenaza es ficticia y se elige según la zona del mapa. Dos personas en la misma celda geográfica encuentran el mismo caso.
3. **Buscá las tres banderas rojas.** Tenés 45 segundos para quitarle al jefe sus 1,500 puntos de vida. Cada señal que marcás le quita 120 puntos y aumenta el daño de tus siguientes golpes en un 25 % del daño base. Tocá el núcleo para atacar.
4. **Revisá el caso.** Ganés o perdás, al final podés leer por qué cada detalle era sospechoso y enviar la lección por WhatsApp. Una victoria suma experiencia según tu aporte. Los rangos van de Novato a Vigía, Cazador, Centinela y Guardián Cuscatleco.

## Los cuatro casos

| Jefe | Situación que practicás |
| --- | --- |
| El Phisher Bancario | Un SMS anuncia un supuesto bloqueo de cuenta y te apura para que validés tus datos desde un enlace. |
| El Reclutador Fantasma | Un contacto de WhatsApp ofrece trabajo y pide un pago para empezar. |
| El Courier Chuco | Un aviso de paquete retenido pide un cobro pequeño en una página que imita al servicio de entregas. |
| El Comprobante Falso | Un comprador de Marketplace usa una captura de pantalla y una excusa sobre el banco para que entregués el producto. |

Los mensajes, las señales que se pueden tocar y la explicación de cada una están en [el catálogo de casos](chuco-sv/src/data/scams.ts).

## Probar la demo en tu computadora

Desde la raíz del repositorio, con Node.js 22.12 o posterior y npm:

```sh
cd chuco-sv
npm ci
npm run dev
```

Abrí la dirección que imprime Vite y agregale `/?demo=1` (por ejemplo, `http://localhost:5173/?demo=1`). Elegí una de las seis ubicaciones y tocá **ATACAR**. Podés completar una partida sin configurar Supabase. El mapa base de CARTO requiere conexión para cargar las zonas por primera vez.

Para probar la versión instalable, ejecutá `npm run build` y después `npm run preview` desde `chuco-sv/`. La compilación genera el sitio en `dist/`, con manifiesto para pantalla completa en vertical, íconos y un *service worker* que guarda recursos de la aplicación y del mapa. El botón del rayo activa el modo ligero, que reemplaza el núcleo 3D por una figura animada. Este modo se activa inicialmente en dispositivos que informan cuatro núcleos lógicos o menos.

## Jugar con otras personas

Para conectar el prototipo con un proyecto de Supabase que permita canales públicos de Realtime, creá `chuco-sv/.env.local` con la URL de tu proyecto y su clave pública de cliente:

```dotenv
VITE_SUPABASE_URL=https://<id-del-proyecto>.supabase.co
VITE_SUPABASE_ANON_KEY=<clave-publica-anon>
```

Reiniciá Vite después de guardar el archivo. Para probar con dos celulares, abrí en ambos una dirección de la app que los dos puedan alcanzar. El botón **Invitar con QR** comparte esa dirección. Activen el modo demo, elijan el mismo lugar y entren al combate al mismo tiempo.

- **En el mapa**, Supabase Presence comparte el alias, las coordenadas de juego y el estado de combate con quienes están en el canal público `world`. En modo demo se comparte la ubicación elegida.
- **En el combate**, cada celda tiene un canal donde Broadcast transmite los golpes y las banderas descubiertas. Cada dispositivo lleva su propio reloj y sus puntos de vida. Cuando hay menos de tres jugadores en el combate, cazadores simulados aportan golpes locales.
- **Entre partidas**, Zustand guarda el alias, la experiencia, las victorias y la preferencia de modo ligero en el navegador. El prototipo se puede jugar sin registro.

## Código y diseño del proyecto

| Ruta | Qué vas a encontrar |
| --- | --- |
| [Aplicación](chuco-sv/src/App.tsx) | La selección del caso por zona y el paso del mapa al combate. |
| [Mundo y jugadores](chuco-sv/src/hooks/useWorld.ts) | GPS, ubicaciones de demo, presencia en vivo y cazadores simulados. |
| [Componentes](chuco-sv/src/components/) | Mapa táctico con MapLibre GL, controles del jugador y combate con un núcleo 3D de Three.js y React Three Fiber. |
| [Estado del juego](chuco-sv/src/store/game.ts) | Perfil local, progreso y preferencias. |
| [Configuración de Vite](chuco-sv/vite.config.ts) | Compilación de la aplicación React y TypeScript, Tailwind CSS y configuración de la PWA. |
| [Referencias visuales](references/gameplay/) | Imágenes de referencia para el diseño del juego. |

El [plan del MVP](chuco-sv/planning.md) y las [tareas del buildathon](chuco-sv/tasks.md) documentan el diseño inicial para 48 horas. Entre las ampliaciones previstas están el acceso anónimo con Supabase Auth, el historial de partidas y las rachas en Postgres, una clasificación global y la sincronización del reloj y de la vida del jefe mediante un anfitrión.
