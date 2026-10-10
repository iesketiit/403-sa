import React, { Suspense, lazy } from 'react';
import { EventConfig, ScreenView } from '../../types';
import { SponsorsStrip } from '../SponsorsStrip';

// Plantillas de la página pública (debajo del ritual) — se eligen solas
// según la categoría del evento. Carga diferida: solo se descargan cuando
// alguien rompe la máscara en una ciudad que tiene categoría. Se usa tanto
// en la home normal como en la home con video de fondo (HomeViewCollab).
const MainEventLanding = lazy(() => import('./MainEventLanding').then(m => ({ default: m.MainEventLanding })));
const SecretSessionLanding = lazy(() =>
  import('./SecretSessionLanding').then(m => ({ default: m.SecretSessionLanding }))
);

export const hasCityLanding = (eventConfig: EventConfig): boolean =>
  eventConfig.category === 'main_event' || eventConfig.category === 'secret_sessions';

export const CityLanding: React.FC<{ eventConfig: EventConfig; onNavigate: (screen: ScreenView) => void }> = ({
  eventConfig,
  onNavigate,
}) => {
  if (!hasCityLanding(eventConfig)) return null;
  return (
    <div id="city-landing" className="relative z-10">
      {/* Fundido entre el fondo vino del ritual y el negro de la plantilla —
          antes había un corte seco entre ambas partes. */}
      <div aria-hidden="true" className="pointer-events-none h-28 -mt-28 bg-gradient-to-b from-transparent via-black/40 to-black" />
      <Suspense fallback={null}>
        {eventConfig.category === 'main_event' ? (
          <MainEventLanding eventConfig={eventConfig} onNavigate={onNavigate} />
        ) : (
          <SecretSessionLanding eventConfig={eventConfig} onNavigate={onNavigate} />
        )}
      </Suspense>
      <SponsorsStrip citySlug={eventConfig.slug} />
    </div>
  );
};
