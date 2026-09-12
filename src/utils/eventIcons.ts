import React from 'react';
import { Crown, Skull, Flame, Moon, Sword, Shield, Eye, Star, Ghost, Bird, PawPrint, Waves } from 'lucide-react';
import { EventIcon } from '../types';

// Mismo mapa que usa King para el selector de ícono — un símbolo distinto
// por ciudad (estilo casas/blasones), elegido desde el panel admin.
export const EVENT_ICON_COMPONENTS: Record<EventIcon, React.ComponentType<{ className?: string }>> = {
  crown: Crown,
  skull: Skull,
  flame: Flame,
  moon: Moon,
  sword: Sword,
  shield: Shield,
  eye: Eye,
  star: Star,
  ghost: Ghost,
  bird: Bird,
  paw: PawPrint,
  waves: Waves,
};
