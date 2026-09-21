import React from 'react';
import { LegalLayout } from '../components/LegalLayout';
import { ScreenView } from '../types';
import { PRIVACY_POLICY_VERSION } from '../utils/api';

interface Props {
  onNavigate: (screen: ScreenView) => void;
}

const H2: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h2 className="font-marcellus text-base text-slate-100 font-bold pt-2">{children}</h2>
);

export const PrivacyView: React.FC<Props> = ({ onNavigate }) => (
  <LegalLayout title="Política de Privacidad" lastUpdated={PRIVACY_POLICY_VERSION} onNavigate={onNavigate}>
    <p>
      <strong className="text-slate-100">Responsable:</strong> CUATROCIENTOSTRES 403 EVENTS S.A.S. (RUC
      0491535057001) y 403 Events LLC (New York City, New York, United States) — ambas entidades operan la
      marca 403 de forma conjunta. Contacto general:{' '}
      <a href="mailto:info@403events.com" className="text-slate-200 underline">info@403events.com</a>{' '}
      · Contacto de privacidad:{' '}
      <a href="mailto:privacy@403events.com" className="text-slate-200 underline">privacy@403events.com</a>{' '}
      · Teléfono: <a href="tel:+17073806872" className="text-slate-200 underline">+1 (707) 380-6872</a>.
    </p>

    <H2>1. Datos que recopilamos</H2>
    <p>
      Nombre, edad (a partir de tu fecha de nacimiento), ciudad, teléfono, correo electrónico, usuarios de
      Instagram y TikTok, estado de tu solicitud, información de compra, pago y entrada, y registros
      técnicos mínimos necesarios para la seguridad de la plataforma.
    </p>

    <H2>2. Para qué usamos tus datos</H2>
    <ul className="list-disc pl-5 space-y-1">
      <li>Recibir y evaluar solicitudes de acceso.</li>
      <li>Revisar los perfiles públicos que autorizaste (Instagram y TikTok).</li>
      <li>Contactarte sobre tu solicitud, compra o entrada.</li>
      <li>Gestionar aprobaciones, confirmar pagos, y emitir y validar entradas.</li>
      <li>Prevenir fraude y solicitudes duplicadas.</li>
      <li>Cumplir obligaciones legales y contractuales.</li>
      <li>Enviarte novedades de 403 — únicamente si diste tu consentimiento de marketing por separado.</li>
    </ul>

    <H2>3. Con quién compartimos datos</H2>
    <p>
      Usamos Supabase como infraestructura de base de datos, Google Workspace para nuestras
      comunicaciones internas, y WhatsApp/Meta cuando tú nos envías tu comprobante de pago por ese medio.
      También compartimos la información estrictamente necesaria con los proveedores que operan cada
      ciudad/edición (venue, logística). No compartimos tus datos con nadie más.
    </p>

    <H2>4. Transferencias internacionales</H2>
    <p>
      403 Events LLC está constituida en Estados Unidos y CUATROCIENTOSTRES 403 EVENTS S.A.S. opera
      localmente donde 403 organiza sus eventos (Ecuador, Colombia y Brasil), por lo que tus datos
      pueden tratarse desde distintos países y a través de proveedores internacionales (como los
      mencionados arriba).
    </p>

    <H2>5. Cuánto tiempo conservamos tus datos</H2>
    <ul className="list-disc pl-5 space-y-1">
      <li>Solicitudes rechazadas o inactivas: eliminamos o anonimizamos a los 30 días.</li>
      <li>Solicitudes aprobadas sin compra: se eliminan al cierre de esa edición, salvo que hayas dado tu consentimiento de marketing.</li>
      <li>Compras y pagos: se conservan solo el tiempo exigido por obligaciones financieras, fiscales, contractuales o de prevención de fraude.</li>
      <li>Consentimiento de marketing: hasta que lo retires.</li>
    </ul>
    <p>No eliminamos registros financieros que debamos conservar por ley.</p>

    <H2>6. Tus derechos</H2>
    <p>
      Puedes solicitarnos acceso, corrección, actualización o eliminación de tus datos, retirar tu
      consentimiento, oponerte al marketing, o pedir información sobre cómo tratamos tu información,
      escribiendo a{' '}
      <a href="mailto:privacy@403events.com" className="text-slate-200 underline">privacy@403events.com</a>.
    </p>

    <H2>7. Menores de edad</H2>
    <p>
      403 no acepta solicitudes de menores de 18 años. Si descubrimos que una solicitud fue enviada por
      un menor, eliminaremos esos datos.
    </p>

    <H2>8. Seguridad</H2>
    <p>
      Aplicamos controles técnicos y organizativos razonables para proteger tu información (por ejemplo,
      restricciones de acceso a la base de datos y cifrado en tránsito), sin que esto implique revelar
      detalles internos de nuestra infraestructura.
    </p>

    <H2>9. Cambios a esta política</H2>
    <p>
      Si hacemos cambios importantes a esta política, lo indicaremos actualizando la fecha de "última
      actualización" en esta misma página.
    </p>
  </LegalLayout>
);
