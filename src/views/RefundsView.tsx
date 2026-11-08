import React from 'react';
import { LegalLayout } from '../components/LegalLayout';
import { ScreenView } from '../types';
import { TERMS_VERSION } from '../utils/api';

interface Props {
  onNavigate: (screen: ScreenView) => void;
}

export const RefundsView: React.FC<Props> = ({ onNavigate }) => (
  <LegalLayout title="Política de Reembolsos" lastUpdated={TERMS_VERSION} onNavigate={onNavigate}>
    <p className="text-slate-100 font-marcellus text-base font-bold">
      Las entradas no son reembolsables, salvo cancelación definitiva del evento, sin perjuicio de los
      derechos obligatorios que correspondan al comprador según la legislación aplicable.
    </p>

    <p>En particular, no hay reembolso en los siguientes casos:</p>
    <ul className="list-disc pl-5 space-y-1">
      <li>No asistir al evento.</li>
      <li>Llegar tarde.</li>
      <li>No cumplir con el código de vestimenta obligatorio.</li>
      <li>Ser menor de edad.</li>
      <li>Declarar una edad falsa.</li>
      <li>No presentar documento de identidad en la puerta.</li>
      <li>Un QR duplicado, revendido o adquirido fuera de canales oficiales.</li>
    </ul>

    <p>
      Si el evento es cancelado definitivamente, se devolverá el valor efectivamente pagado por la
      entrada. Gastos externos como transporte, hotel, vestuario o alimentación no son reembolsados por
      403, salvo que exista una obligación legal que lo exija.
    </p>

    <h2 className="font-marcellus text-base text-slate-100 font-bold pt-4">
      Cambio de fecha, horario o venue
    </h2>
    <p>
      Si cambia la fecha, el horario o el venue, 403 comunicará oportunamente las opciones aplicables al
      comprador, considerando la magnitud del cambio y la legislación obligatoria de la ciudad
      correspondiente.
    </p>
  </LegalLayout>
);
