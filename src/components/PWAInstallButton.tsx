import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`flex items-center justify-center gap-2 rounded-xl bg-[#2f5b3f] hover:bg-[#3b724f] border border-[#f4c15d]/40 text-[#f6efe4] font-semibold transition cursor-pointer ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-xs'
        } ${className}`}
        aria-label="Instalar Sugar Gliders Online como aplicación"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{compact ? 'Instalar' : 'Instalar app (Horizontal)'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 pointer-events-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Instalar Sugar Gliders Online"
        >
          <div className="hud-surface-warm max-w-sm w-full rounded-2xl p-5 text-[#f6efe4] relative">
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="absolute top-3 right-3 w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              aria-label="Cerrar guía de instalación"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2.5 mb-3">
              <div className="w-9 h-9 rounded-xl bg-[#4f8f54]/30 border border-[#f4c15d]/40 flex items-center justify-center">
                <Smartphone className="w-5 h-5 text-[#f4c15d]" />
              </div>
              <h3 className="font-display text-lg font-bold text-[#f4c15d]">
                Instalar Sugar Gliders
              </h3>
            </div>
            {isIOS ? (
              <p className="text-sm text-[#e5dbc8] leading-relaxed mb-4">
                1. Toca el botón <strong>Compartir</strong> en Safari.<br />
                2. Selecciona <strong>Añadir a pantalla de inicio</strong>.<br />
                3. Ábrelo desde tu pantalla y gira el teléfono en <strong>horizontal</strong>.
              </p>
            ) : (
              <p className="text-sm text-[#e5dbc8] leading-relaxed mb-4">
                1. Abre el menú del navegador (tres puntos) o el icono de instalación en la barra de direcciones.<br />
                2. Pulsa <strong>Instalar aplicación</strong> o <strong>Añadir a pantalla principal</strong>.<br />
                3. Al abrirse se ejecutará en pantalla completa y en modo <strong>horizontal</strong>.
              </p>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2 rounded-xl bg-[#4f8f54] hover:bg-[#5ca562] text-white text-sm font-bold cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};
