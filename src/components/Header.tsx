import React, { useState } from 'react';
import { Volume2, VolumeX, ShieldAlert, LogOut, Sparkles, User, Globe, Info } from 'lucide-react';
import { UserAccount, ScreenView, EventIcon } from '../types';
import { sound } from '../utils/soundEngine';
import { EVENT_ICON_COMPONENTS } from '../utils/eventIcons';

interface HeaderProps {
  currentUser: UserAccount | null;
  currentScreen: ScreenView;
  onNavigate: (screen: ScreenView) => void;
  onLogout: () => void;
  onSwitchEvent: () => void;
  // Icono de la ciudad/evento actual — si viene, "Cambiar de ciudad" muestra
  // ese icono en vez del genérico Globe, como pequeño detalle de marca.
  currentEventIcon?: EventIcon;
}

export const Header: React.FC<HeaderProps> = ({
  currentUser,
  currentScreen,
  onNavigate,
  onLogout,
  onSwitchEvent,
  currentEventIcon,
}) => {
  const [isMuted, setIsMuted] = useState(sound.getMuted());
  const CityIcon = (currentEventIcon && EVENT_ICON_COMPONENTS[currentEventIcon]) || Globe;

  const handleToggleSound = () => {
    const unmuted = sound.toggleMute();
    setIsMuted(!unmuted);
    if (unmuted) {
      sound.playClick();
    }
  };

  // En la pantalla de inicio de un evento o en el selector de ciudades, sin
  // sesión iniciada, solo mostramos controles discretos en la esquina.
  if ((currentScreen === 'home' || currentScreen === 'select-event') && !currentUser) {
    return (
      <div className="absolute top-4 right-4 z-40 flex items-center gap-2">
        <button
          id="header-about-btn"
          onClick={() => {
            sound.playClick();
            onNavigate('about');
          }}
          onMouseEnter={() => sound.playHover()}
          title="Conócenos"
          className="flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-800 bg-black/40 text-slate-500 hover:text-slate-300 text-[10px] font-marcellus transition-all duration-300"
        >
          <Info className="w-3.5 h-3.5" />
          <span className="hidden sm:inline tracking-widest text-[9px]">CONÓCENOS</span>
        </button>
        {currentScreen === 'home' && (
          <>
            <span className="hidden sm:block w-px h-4 bg-gradient-to-b from-transparent via-[#a08d6f]/50 to-transparent" />
            <button
              id="header-switch-event-btn"
              onClick={() => {
                sound.playClick();
                onSwitchEvent();
              }}
              onMouseEnter={() => sound.playHover()}
              title="Cambiar de ciudad"
              className="flex items-center gap-1.5 px-3 py-1 rounded-full border border-[#a08d6f]/30 bg-black/40 text-[#a08d6f] hover:text-[#cbb894] hover:border-[#a08d6f]/60 text-[10px] font-marcellus transition-all duration-300"
            >
              <CityIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline tracking-widest text-[9px]">CIUDAD</span>
            </button>
          </>
        )}
        <button
          id="header-toggle-audio-btn"
          onClick={handleToggleSound}
          onMouseEnter={() => sound.playHover()}
          title={isMuted ? 'Activar atmósfera misteriosa (Sonido)' : 'Silenciar sonido'}
          className={`flex items-center gap-1.5 px-3 py-1 rounded-full border text-[10px] font-marcellus transition-all duration-300 ${
            !isMuted
              ? 'border-red-900/80 bg-red-950/40 text-red-300 shadow-[0_0_15px_rgba(160,141,111,0.25)]'
              : 'border-slate-800 bg-black/40 text-slate-500 hover:text-slate-300'
          }`}
        >
          {!isMuted ? (
            <>
              <div className="flex items-end gap-0.5 h-3.5 mr-0.5">
                <span className="w-0.5 bg-red-400 rounded-full animate-eq-1" />
                <span className="w-0.5 bg-red-400 rounded-full animate-eq-2" />
                <span className="w-0.5 bg-red-400 rounded-full animate-eq-3" />
              </div>
              <Volume2 className="w-3.5 h-3.5 text-red-400 animate-pulse" />
              <span className="hidden sm:inline tracking-widest text-[9px]">AUDIO ACTIVO</span>
            </>
          ) : (
            <>
              <VolumeX className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline tracking-widest text-[9px]">MUDO</span>
            </>
          )}
        </button>
      </div>
    );
  }

  return (
    <header className="relative z-30 w-full px-4 sm:px-6 py-4 flex items-center justify-between border-b border-red-950/40 bg-[#050203]/80 backdrop-blur-md">
      {/* Brand logo / home link */}
      <button
        id="header-brand-logo-btn"
        onClick={() => {
          sound.playClick();
          onNavigate('home');
        }}
        className="flex items-center gap-2 text-left group focus:outline-none cursor-pointer"
      >
        <span className="font-marcellus text-xl sm:text-2xl font-black tracking-[0.25em] text-slate-100 group-hover:text-red-400 transition-colors">
          403
        </span>
      </button>

      {/* Right controls */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Conócenos */}
        <button
          id="header-about-btn"
          onClick={() => {
            sound.playClick();
            onNavigate('about');
          }}
          onMouseEnter={() => sound.playHover()}
          title="Conócenos"
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-slate-800 bg-black/40 text-slate-500 hover:text-slate-300 text-[11px] font-marcellus transition-all"
        >
          <Info className="w-3.5 h-3.5" />
          <span className="hidden md:inline tracking-widest text-[10px]">CONÓCENOS</span>
        </button>

        {/* Separador dorado entre Conócenos y Cambiar de ciudad */}
        <span className="w-px h-4 bg-gradient-to-b from-transparent via-[#a08d6f]/50 to-transparent" />

        {/* Cambiar de ciudad */}
        <button
          id="header-switch-event-btn"
          onClick={() => {
            sound.playClick();
            onSwitchEvent();
          }}
          onMouseEnter={() => sound.playHover()}
          title="Cambiar de ciudad"
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#a08d6f]/30 bg-black/40 text-[#a08d6f] hover:text-[#cbb894] hover:border-[#a08d6f]/60 text-[11px] font-marcellus transition-all"
        >
          <CityIcon className="w-3.5 h-3.5" />
          <span className="hidden md:inline tracking-widest text-[10px]">CIUDAD</span>
        </button>

        {/* Sound toggle button */}
        <button
          id="header-toggle-audio-btn"
          onClick={handleToggleSound}
          onMouseEnter={() => sound.playHover()}
          title={isMuted ? 'Activar atmósfera misteriosa (Sonido)' : 'Silenciar sonido'}
          className={`flex items-center gap-2 px-3 py-1 rounded-full border text-[11px] font-marcellus transition-all duration-300 ${
            !isMuted
              ? 'border-red-600/50 bg-red-950/40 text-red-300 shadow-[0_0_12px_rgba(155,59,70,0.3)]'
              : 'border-slate-800 bg-black/40 text-slate-500 hover:text-slate-300'
          }`}
        >
          {!isMuted ? (
            <>
              <div className="flex items-end gap-0.5 h-3 mr-0.5">
                <span className="w-0.5 bg-red-400 rounded-full animate-eq-1" />
                <span className="w-0.5 bg-red-400 rounded-full animate-eq-2" />
                <span className="w-0.5 bg-red-400 rounded-full animate-eq-3" />
              </div>
              <Volume2 className="w-3.5 h-3.5 text-red-400 animate-pulse" />
              <span className="hidden md:inline tracking-widest text-[10px]">AUDIO</span>
            </>
          ) : (
            <>
              <VolumeX className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden md:inline tracking-widest text-[10px]">MUDO</span>
            </>
          )}
        </button>

        {/* Logged in state */}
        {currentUser ? (
          <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
            <div className="flex flex-col text-right">
              <span className="text-xs font-semibold text-slate-200 truncate max-w-[110px] sm:max-w-[150px]">
                {currentUser.fullName.split(' ')[0]}
              </span>
              <span className={`text-[9px] tracking-wider font-mono-code font-bold uppercase ${
                currentUser.role === 'promoter' ? 'text-slate-300' : currentUser.role === 'admin' ? 'text-red-400' : 'text-slate-400'
              }`}>
                {currentUser.role === 'promoter' ? '⚡ ARCONTE' : currentUser.role === 'admin' ? '🗝️ ADMIN' : 'INVITADO'}
              </span>
            </div>

            {/* Quick dashboard shortcut */}
            {currentScreen !== 'guest-dashboard' && currentScreen !== 'promoter-dashboard' && (
              <button
                id="header-portal-shortcut-btn"
                onClick={() => {
                  sound.playClick();
                  onNavigate(currentUser.role === 'promoter' ? 'promoter-dashboard' : 'guest-dashboard');
                }}
                className="px-2.5 py-1 bg-red-950/50 border border-slate-700 text-slate-200 text-xs rounded hover:border-slate-400 transition-all font-mono-code"
              >
                PORTAL
              </button>
            )}

            {/* Logout button */}
            <button
              id="header-logout-btn"
              onClick={() => {
                sound.playClick();
                onLogout();
              }}
              title="Cerrar sesión"
              className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-red-950/40 rounded transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          /* When on other views like request-access, allow quick jump back to home */
          <button
            onClick={() => {
              sound.playClick();
              onNavigate('home');
            }}
            className="px-3 py-1 rounded border border-slate-800 text-slate-400 hover:text-slate-200 text-[11px] font-marcellus tracking-widest"
          >
            INICIO
          </button>
        )}
      </div>
    </header>
  );
};
