import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Política de privacidad · Urbas" };

const h2 = "mt-8 text-lg font-semibold";

/** Qué datos trata la aplicación. Si algún día se usa con clientes, hay que revisarlo con un profesional. */
export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10">
      <Link href="/login" className="text-sm text-indigo-600 hover:underline dark:text-indigo-400">
        ← Volver
      </Link>
      <h1 className="mt-3 text-2xl font-bold tracking-tight">Política de privacidad</h1>
      <p className="mt-1 text-sm text-slate-500">Última actualización: diciembre de 2026</p>

      <div className="mt-6 space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        <h2 className={h2}>Responsable del tratamiento</h2>
        <p>
          Urbas es un proyecto personal de Antonio Manzanero, sin actividad comercial. Contacto:{" "}
          <a href="https://github.com/antoniogomez06" className="text-indigo-600 hover:underline dark:text-indigo-400">
            github.com/antoniogomez06
          </a>
          .
        </p>
        <p>Si solo has entrado en la demo no hemos guardado ningún dato tuyo: las cuentas y los vecinos que ves ahí son inventados. Lo que escribas en ella lo puede ver cualquiera hasta que se restaura, así que no pongas datos reales.</p>

        <h2 className={h2}>Qué datos tratamos</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Datos de cuenta: nombre, correo electrónico y contraseña (almacenada cifrada; nunca la vemos). Si accedes con Google, tu nombre, correo y foto de perfil.</li>
          <li>Datos de uso: comunidades a las que perteneces, reservas de pistas y espacios, listas de espera y notificaciones.</li>
          <li>Preferencias: si aceptas recibir recordatorios por correo.</li>
        </ul>

        <h2 className={h2}>Para qué los usamos</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Gestionar tu cuenta y permitirte reservar las instalaciones de tu comunidad.</li>
          <li>Enviarte correos necesarios del servicio (verificación de la cuenta, recuperación de contraseña) y, solo si lo aceptas, recordatorios de reservas.</li>
          <li>Que el presidente y el administrador de fincas de tu comunidad puedan gestionarla: ven tu nombre, correo y reservas dentro de esa comunidad. Los demás vecinos no ven tus datos personales.</li>
        </ul>

        <h2 className={h2}>Base legal</h2>
        <p>Ejecución del servicio que solicitas al crear tu cuenta y, para los recordatorios por correo, tu consentimiento, que puedes retirar en cualquier momento desde Ajustes.</p>

        <h2 className={h2}>Encargados del tratamiento</h2>
        <p>Almacenamos los datos con Supabase (base de datos y autenticación, región de la Unión Europea) y alojamos la aplicación en un proveedor de hosting. Si activas el acceso con Google, Google participa en la autenticación. Los correos se envían mediante un proveedor de correo transaccional.</p>

        <h2 className={h2}>Conservación</h2>
        <p>Conservamos tus datos mientras mantengas la cuenta. Cuando la elimines o lo solicites, los borraremos, salvo lo que la ley obligue a conservar.</p>

        <h2 className={h2}>Tus derechos</h2>
        <p>Puedes solicitar el acceso, rectificación, supresión, oposición, limitación y portabilidad de tus datos escribiendo al contacto indicado arriba. También puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).</p>
      </div>
    </main>
  );
}
