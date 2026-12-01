import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { WorldScene } from '../game/WorldScene';

let game: Phaser.Game | null = null;

/** Hosts the Phaser world renderer. The game instance survives view switches. */
export function PhaserView() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    if (!game) {
      game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: el,
        backgroundColor: '#0d1b2a',
        pixelArt: true,
        roundPixels: false,
        antialias: false,
        scale: { mode: Phaser.Scale.RESIZE, width: el.clientWidth || 800, height: el.clientHeight || 600 },
        scene: [WorldScene],
        input: { mouse: { preventDefaultWheel: true } },
        fps: { target: 60 },
        disableContextMenu: true,
      });
    } else {
      el.appendChild(game.canvas);
      game.scale.parent = el;
      game.scale.refresh();
    }
    const ro = new ResizeObserver(() => { if (el.clientWidth > 16 && el.clientHeight > 16) game?.scale.resize(el.clientWidth, el.clientHeight); });
    ro.observe(el);
    return () => { ro.disconnect(); };
  }, []);
  return <div ref={ref} style={{ position: 'absolute', inset: 0 }} />;
}
