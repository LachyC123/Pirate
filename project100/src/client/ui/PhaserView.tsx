import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { WorldScene } from '../game/WorldScene';

let game: Phaser.Game | null = null;
let holder: HTMLDivElement | null = null;

/** Off-screen, fixed-size parking spot so the renderer never resizes to zero while another page is shown. */
function park(): HTMLDivElement {
  if (!holder) {
    holder = document.createElement('div');
    holder.style.cssText = 'position:fixed;left:-10000px;top:0;width:800px;height:600px;overflow:hidden;';
    document.body.appendChild(holder);
  }
  return holder;
}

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
        scale: { mode: Phaser.Scale.RESIZE, width: Math.max(320, el.clientWidth), height: Math.max(240, el.clientHeight) },
        scene: [WorldScene],
        input: { mouse: { preventDefaultWheel: true } },
        fps: { target: 60 },
        disableContextMenu: true,
      });
    } else {
      el.appendChild(game.canvas);
      game.scale.parent = el;
      game.scale.parentSize.setSize(el.clientWidth, el.clientHeight);
      game.scale.refresh();
      game.loop.wake();
    }
    const ro = new ResizeObserver(() => { if (el.clientWidth > 16 && el.clientHeight > 16) game?.scale.resize(el.clientWidth, el.clientHeight); });
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (!game) return;
      game.loop.sleep();
      const h = park();
      h.appendChild(game.canvas);
      game.scale.parent = h;
    };
  }, []);
  return <div ref={ref} style={{ position: 'absolute', inset: 0 }} />;
}
