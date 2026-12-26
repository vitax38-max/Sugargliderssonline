import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, Camera, Hand, Zap } from 'lucide-react';

interface TouchControlsProps {
  onMove: (x: number, z: number) => void;
  onJump: (held: boolean) => void;
  onSprint: (held: boolean) => void;
  onInteract: () => void;
  onToggleCamera?: () => void;
  activeActionHint?: boolean;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  onMove,
  onJump,
  onSprint,
  onInteract,
  onToggleCamera,
  activeActionHint = false,
}) => {
  const padRef = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [jumpActive, setJumpActive] = useState(false);
  const [sprintActive, setSprintActive] = useState(false);
  const [showTouch, setShowTouch] = useState(false);

  // Independent pointer IDs for rock-solid multi-touch (joystick + sprint + jump + interact + camera drag simultaneously)
  const stickIdRef = useRef<number | null>(null);
  const jumpIdRef = useRef<number | null>(null);
  const sprintIdRef = useRef<number | null>(null);

  useEffect(() => {
    const check = () => {
      const coarse = window.matchMedia('(pointer: coarse)').matches;
      const touchCapable = navigator.maxTouchPoints > 0;
      const narrow = window.innerWidth < 900;
      setShowTouch(coarse || touchCapable || narrow);
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  if (!showTouch) return null;

  const updateStick = (clientX: number, clientY: number) => {
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    onMove(dx / maxR, dy / maxR);
  };

  const resetStick = () => {
    stickIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  return (
    <div
      className="fixed inset-x-0 bottom-14 sm:bottom-16 z-20 flex items-end justify-between px-4 sm:px-6 pointer-events-none select-none"
      style={{ paddingLeft: 'max(1rem, env(safe-area-inset-left))', paddingRight: 'max(1rem, env(safe-area-inset-right))' }}
    >
      {/* Left Multi-touch Virtual Joystick */}
      <div
        ref={padRef}
        className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full pointer-events-auto touch-none flex items-center justify-center"
        style={{
          backgroundColor: 'rgba(22, 38, 28, 0.56)',
          border: '2px solid rgba(244, 193, 93, 0.42)',
        }}
        onPointerDown={(e) => {
          if (stickIdRef.current !== null) return;
          e.stopPropagation();
          stickIdRef.current = e.pointerId;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (stickIdRef.current === e.pointerId) {
            e.stopPropagation();
            updateStick(e.clientX, e.clientY);
          }
        }}
        onPointerUp={(e) => {
          if (stickIdRef.current === e.pointerId) resetStick();
        }}
        onPointerCancel={(e) => {
          if (stickIdRef.current === e.pointerId) resetStick();
        }}
        onLostPointerCapture={(e) => {
          if (stickIdRef.current === e.pointerId) resetStick();
        }}
      >
        <div
          className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#f4c15d]/88 shadow-md pointer-events-none"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
      </div>

      {/* Right Multi-touch Action Cluster */}
      <div className="flex flex-col gap-2 pointer-events-auto items-end touch-none">
        <div className="flex gap-2">
          {onToggleCamera && (
            <button
              type="button"
              aria-label="Cambiar cámara"
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleCamera();
              }}
              className="w-11 h-11 rounded-full flex items-center justify-center text-[#f6efe4] active:scale-95 transition"
              style={{ backgroundColor: 'rgba(28, 48, 36, 0.78)', border: '1px solid rgba(244,193,93,0.35)' }}
            >
              <Camera className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            aria-label="Correr"
            onPointerDown={(e) => {
              if (sprintIdRef.current !== null) return;
              e.stopPropagation();
              sprintIdRef.current = e.pointerId;
              e.currentTarget.setPointerCapture?.(e.pointerId);
              setSprintActive(true);
              onSprint(true);
            }}
            onPointerUp={(e) => {
              if (sprintIdRef.current === e.pointerId) {
                sprintIdRef.current = null;
                setSprintActive(false);
                onSprint(false);
              }
            }}
            onPointerCancel={(e) => {
              if (sprintIdRef.current === e.pointerId) {
                sprintIdRef.current = null;
                setSprintActive(false);
                onSprint(false);
              }
            }}
            onLostPointerCapture={(e) => {
              if (sprintIdRef.current === e.pointerId) {
                sprintIdRef.current = null;
                setSprintActive(false);
                onSprint(false);
              }
            }}
            className={`w-11 h-11 rounded-full flex items-center justify-center text-[#f6efe4] transition ${
              sprintActive ? 'scale-95 ring-2 ring-[#f4c15d]' : ''
            }`}
            style={{
              backgroundColor: sprintActive ? 'rgba(222, 162, 58, 0.88)' : 'rgba(34, 58, 42, 0.76)',
              border: '1px solid rgba(244,193,93,0.4)',
            }}
          >
            <Zap className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Interactuar, escalar o agarrar liana"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onInteract();
            }}
            className={`w-11 h-11 rounded-full flex items-center justify-center text-[#f6efe4] active:scale-95 transition ${
              activeActionHint ? 'ring-2 ring-[#f4c15d]' : ''
            }`}
            style={{
              backgroundColor: activeActionHint ? 'rgba(218, 130, 48, 0.94)' : 'rgba(182, 114, 52, 0.82)',
              border: '1px solid rgba(244,193,93,0.52)',
            }}
          >
            <Hand className="w-4 h-4" />
          </button>
        </div>
        <button
          type="button"
          aria-label="Saltar, planear o lanzarse de liana"
          onPointerDown={(e) => {
            if (jumpIdRef.current !== null) return;
            e.stopPropagation();
            jumpIdRef.current = e.pointerId;
            e.currentTarget.setPointerCapture?.(e.pointerId);
            setJumpActive(true);
            onJump(true);
          }}
          onPointerUp={(e) => {
            if (jumpIdRef.current === e.pointerId) {
              jumpIdRef.current = null;
              setJumpActive(false);
              onJump(false);
            }
          }}
          onPointerCancel={(e) => {
            if (jumpIdRef.current === e.pointerId) {
              jumpIdRef.current = null;
              setJumpActive(false);
              onJump(false);
            }
          }}
          onLostPointerCapture={(e) => {
            if (jumpIdRef.current === e.pointerId) {
              jumpIdRef.current = null;
              setJumpActive(false);
              onJump(false);
            }
          }}
          className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center text-white font-bold shadow-lg transition ${
            jumpActive ? 'scale-95 ring-2 ring-[#f4c15d]' : ''
          }`}
          style={{
            backgroundColor: jumpActive ? 'rgba(98, 178, 102, 0.95)' : 'rgba(79, 143, 84, 0.88)',
            border: '2px solid rgba(244,193,93,0.6)',
          }}
        >
          <ArrowUp className="w-6 h-6 sm:w-7 sm:h-7" />
        </button>
      </div>
    </div>
  );
};
