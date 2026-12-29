# Arquitectura

```mermaid
flowchart LR
  N[Navegador] -->|páginas y formularios| W[Next.js en Vercel]
  W -->|con la sesión del usuario| P[(PostgreSQL en Supabase)]
  W --> A[Supabase Auth]
  P --- C[pg_cron: limpieza y demo]
```

La web se pinta en el servidor y casi no lleva JavaScript propio: los formularios llaman a Server Actions, que validan lo que llega y se lo pasan a la base de datos **con la sesión del usuario**. No hay una cuenta con todos los permisos detrás de la web, así que un fallo en una página no abre los datos de nadie. La única parte que usa la clave de administración es el envío de recordatorios, que se ejecuta con una tarea programada y tiene su propio secreto.

## Papeles

| Papel | Cómo se consigue | Qué puede hacer |
| --- | --- | --- |
| Vecino | Entra con el código de la comunidad | Reservar, foro, mensajes y sus estadísticas |
| Presidente | Lo nombra quien administra la comunidad | Además, gestionar pistas, bloqueos, normas y vecinos. No ve precios |
| Administrador de fincas | Se lo concede el superadministrador | Crear y gestionar sus comunidades, y ver lo que cobra a cada una |
| Superadministrador | A mano, en la base de datos | Todo, incluida la facturación |

Una persona puede estar en varias comunidades con papeles distintos.

## Datos

```mermaid
erDiagram
  profiles ||--o{ memberships : "vive en"
  communities ||--o{ memberships : tiene
  communities ||--o{ courts : tiene
  communities ||--o{ quiet_hours : "horas de descanso"
  courts ||--o{ reservations : ""
  courts ||--o{ court_blocks : bloqueos
  courts ||--o{ waitlist : "lista de espera"
  profiles ||--o{ reservations : reserva
  communities ||--o{ forum_threads : foro
  forum_threads ||--o{ forum_replies : respuestas
  communities ||--o{ dm_conversations : mensajes
  dm_conversations ||--o{ dm_messages : ""
  communities ||--o{ audit_log : registro
  profiles ||--o{ payments : "pagos del administrador"
```

El esquema se construye entero con las migraciones de [`supabase/migrations`](../supabase/migrations), en orden. Las que ya están aplicadas no se tocan: los cambios van en una nueva.

## Permisos

Las 18 tablas tienen RLS y quien no ha iniciado sesión no puede leer ninguna. A partir de ahí:

- **Cada vecino ve lo suyo.** Su perfil, sus reservas y las comunidades a las que pertenece. De las reservas de los demás solo sabe que la franja está ocupada.
- **Quien gestiona ve a sus vecinos**, no a los de otras comunidades.
- **Los mensajes privados los leen las dos personas que hablan y nadie más**, ni siquiera el superadministrador desde la web.
- **Lo delicado no se escribe directamente en las tablas.** Reservar, cancelar, unirse a una comunidad o cambiar un papel son funciones `security definer` que comprueban quién llama. El rol global no se puede editar desde el cliente.
- **El código de acceso de una comunidad** solo lo lee quien la gestiona, y se puede regenerar si se filtra.

Todo esto está cubierto por los tests de [`supabase/tests`](../supabase/tests), que actúan como distintos usuarios e intentan saltárselo.

## Qué pasa al reservar

1. La web calcula las franjas del día a partir del horario de la pista y las pinta como libres, ocupadas, bloqueadas o de descanso.
2. Al pulsar «Reservar», la Server Action convierte la hora local en UTC y llama a `create_reservation`.
3. La función comprueba, por este orden: que la pista está activa, que perteneces a la comunidad, que la hora no ha pasado, que la franja encaja en el horario, que no es hora de descanso, que no hay un bloqueo y que no superas tu límite de reservas.
4. Al insertar, una restricción de exclusión impide que dos reservas activas de la misma pista se solapen. Si otro vecino se ha adelantado por milisegundos, falla aquí y se avisa.
5. Un disparador lo anota en el registro. Si se cancela, otro avisa a quien estuviera en la lista de espera.

## Cobros

Cada administrador paga un precio anual por comunidad. Los pagos se apuntan a mano, cada uno cubre un año y lleva un número correlativo que sale en el recibo. El estado (al día, próximo, vence pronto o impagado) no se guarda: se calcula a partir de las fechas y los pagos en [`billing.ts`](../src/lib/billing.ts), así no puede quedarse desfasado.

## La demo

Las tres comunidades de la demo son filas normales de las mismas tablas, así que pasan por los mismos permisos que las demás. Las cuentas llevan una marca en `app_metadata`, que el usuario no puede cambiar. Con ella:

- un disparador impide cambiarles el correo o la contraseña y borrarlas;
- no pueden subir fotos;
- sus datos no cuentan en el panel del superadministrador.

Cada hora, si alguien la ha usado, `demo.restore()` borra lo que haya y vuelve a crear los datos con fechas de hoy. El «azar» de las reservas sale de un hash, de modo que un mismo día siempre da el mismo resultado.

## Decisiones

- **Reglas en la base de datos y no en la web.** Hay más de una forma de llegar a los datos (la web, la API de Supabase y mañana una app). Si la regla está en Postgres, vale para todas.
- **Franjas fijas y no horas libres.** Es menos flexible, pero evita huecos de veinte minutos que nadie puede usar.
- **Apodos en el foro.** Los vecinos no ven el nombre real ni el correo de los demás. Solo se puede escribir en privado a quien ya ha participado en el foro: no hay un listado de vecinos.
- **Sin caché en el service worker.** La app se puede instalar, pero enseña datos privados y no quería que se quedaran guardados en un móvil compartido.
- **Auditoría con disparadores.** Se apunta lo que pasa en las tablas, venga de donde venga, en vez de acordarse de hacerlo en cada función. Se conserva 30 días.
- **Pagos a mano.** Con el volumen que tendría esto no compensaba integrar una pasarela.
