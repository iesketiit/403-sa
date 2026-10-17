import React from 'react';
import { LegalLayout } from '../components/LegalLayout';
import { ScreenView } from '../types';
import { TERMS_VERSION } from '../utils/api';

interface Props {
  onNavigate: (screen: ScreenView) => void;
}

const H2: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h2 className="font-marcellus text-base text-slate-100 font-bold pt-2">{children}</h2>
);

export const TermsView: React.FC<Props> = ({ onNavigate }) => (
  <LegalLayout title="Términos de Solicitud y Compra" lastUpdated={TERMS_VERSION} onNavigate={onNavigate}>
    <p>
      <strong className="text-slate-100">Identificación legal:</strong> estos Términos y Condiciones son
      emitidos por <strong className="text-slate-100">CUATROCIENTOSTRES 403 EVENTS S.A.S.</strong>, RUC{' '}
      <strong className="text-slate-100">0491535057001</strong>, en conjunto con 403 Events LLC (New York
      City, New York, United States) — ambas entidades operan la marca 403 de forma conjunta.
    </p>

    <H2>Solicitud y aprobación</H2>
    <ul className="list-disc pl-5 space-y-1">
      <li>Solicitar acceso no garantiza tu aprobación.</li>
      <li>Ser aprobado no es lo mismo que tener una entrada — es el permiso para comprar una.</li>
      <li>Si eres aprobado, tienes <strong className="text-slate-100">24 horas desde tu aprobación para completar la compra</strong>, o hasta las 23:59 del día anterior al evento si esa fecha llega primero (en la zona horaria de la ciudad del evento).</li>
      <li>Una aprobación cuyo plazo ya venció puede liberar el cupo a otra persona.</li>
    </ul>

    <H2>Pago</H2>
    <ul className="list-disc pl-5 space-y-1">
      <li>El pago se realiza mediante transferencia bancaria a la cuenta indicada para tu ciudad.</li>
      <li>El comprobante se envía al WhatsApp oficial indicado en la plataforma.</li>
      <li>El pago no se considera confirmado hasta que 403 Global lo valide manualmente.</li>
      <li>Nunca envíes datos bancarios sensibles (números de tarjeta, claves) por WhatsApp — solo el comprobante de tu transferencia.</li>
    </ul>

    <H2>La entrada (QR)</H2>
    <ul className="list-disc pl-5 space-y-1">
      <li>Tu entrada se emite como un código QR personal.</li>
      <li>El QR es único, personal e intransferible.</li>
      <li>Está prohibida su reventa, duplicación o alteración.</li>
      <li>La primera lectura válida del QR puede invalidar cualquier uso posterior.</li>
    </ul>

    <H2>En la puerta</H2>
    <ul className="list-disc pl-5 space-y-1">
      <li>Debes presentar tu QR y un documento de identidad original y válido.</li>
      <li>Solo pueden ingresar mayores de 18 años.</li>
      <li>Si declaraste una edad falsa o no presentas documento, el ingreso será denegado sin reembolso.</li>
      <li>El disfraz completo es obligatorio.</li>
      <li>El derecho de admisión se aplica mediante reglas objetivas, legales y no discriminatorias — nunca en base a características protegidas.</li>
      <li>Debes respetar las normas de seguridad, aforo, conducta y sustancias prohibidas del venue.</li>
      <li>El venue puede negar el acceso por riesgo, violencia, fraude o incumplimiento de estas reglas.</li>
    </ul>

    <p className="text-[11px] text-slate-500 pt-4">
      Consulta también nuestra{' '}
      <button onClick={() => onNavigate('privacy')} className="underline hover:text-slate-300">
        Política de Privacidad
      </button>{' '}
      y nuestra{' '}
      <button onClick={() => onNavigate('refunds')} className="underline hover:text-slate-300">
        Política de Reembolsos
      </button>
      .
    </p>
  </LegalLayout>
);
