import { useStore } from '../store';
import { portraitUrl, itemIconUrl } from './portrait';
import { ITEMS } from '../../shared/catalog';
import { PLAYSTYLE } from './Broadcast';

/** Small card that follows the mouse over a survivor on the map: who they are, how they are, what they hold. */
export function HoverCard() {
  const hover = useStore((s) => s.hover);
  const a = useStore((s) => (s.hover ? s.agentMap.get(s.hover.id) : undefined));
  const f = useStore((s) => (s.hover ? s.frame?.agents.find((x) => x.id === s.hover!.id) : undefined));
  const selected = useStore((s) => s.selected);
  if (!hover || !a || !a.alive) return null;
  const gear = [f?.w, f?.ar, f?.hd].filter(Boolean) as string[];
  const ps = a.playstyle ? PLAYSTYLE[a.playstyle] : undefined;
  const bar = (icon: string, v: number) => (
    <><span aria-hidden>{icon}</span><div className="track"><div className="fill" style={{ width: `${v}%`, background: v < 25 ? 'var(--vital-low, var(--bad))' : v < 50 ? 'var(--vital-mid, var(--warn))' : 'var(--vital-ok, var(--good))' }} /></div></>
  );
  return (
    <div className="hovercard" style={{ left: hover.x + 16, top: hover.y + 12 }} aria-hidden>
      <div className="hc-top">
        <img className="portrait" src={portraitUrl(a.appearance, 32)} alt="" />
        <div style={{ minWidth: 0 }}>
          <b>{a.name}</b>{a.isLeader ? ' 👑' : ''} {ps && <span title={ps[1]}>{ps[0]}</span>}
          <div className="dim" style={{ fontSize: 11 }}>{a.groupName ?? 'independent'} · feels {a.emotion}</div>
        </div>
      </div>
      <div style={{ marginTop: 5 }}>{a.action}</div>
      <div className="mini">{bar('❤', a.health)}{bar('🍖', a.satiety)}{bar('💧', a.hydration)}{bar('⚡', a.energy)}</div>
      {gear.length > 0 && <div className="hc-gear">{gear.map((g) => <img key={g} src={itemIconUrl(g)} title={ITEMS[g]?.name} alt="" />)}<span className="dim" style={{ fontSize: 10.5, alignSelf: 'center', marginLeft: 3 }}>{gear.map((g) => ITEMS[g]?.name ?? g).join(' · ')}</span></div>}
      {selected !== a.id && <div className="dim" style={{ fontSize: 10.5, marginTop: 5 }}>Click for inventory, stats and history</div>}
    </div>
  );
}
