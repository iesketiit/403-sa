import React, { useState } from 'react';

interface MailLinkProps {
  email: string;
  className?: string;
}

// Enlace mailto: normal (funciona si el usuario tiene una app de correo
// configurada), PERO además copia el correo al portapapeles al hacer
// click — así, si no tiene ninguna app de correo predeterminada (muy común
// en Windows/Chrome sin configurar), al menos se lleva la dirección
// copiada en vez de que "no pase nada".
export const MailLink: React.FC<MailLinkProps> = ({ email, className }) => {
  const [copied, setCopied] = useState(false);

  return (
    <span className="inline-flex items-center gap-1">
      <a
        href={`mailto:${email}`}
        className={className}
        onClick={() => {
          navigator.clipboard?.writeText(email).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          });
        }}
      >
        {email}
      </a>
      {copied && <span className="text-[10px] text-emerald-400">(copiado)</span>}
    </span>
  );
};
